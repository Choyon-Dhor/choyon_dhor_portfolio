import crypto from 'node:crypto';
import { DurableObject } from 'cloudflare:workers';
import { MongoClient, ObjectId, type Db, type Document } from 'mongodb';
import { ZodError } from 'zod';
import { initialSiteSettings, pages as defaultPages, content as defaultContent } from '../../../api/_lib/starter-data.js';
import { extractTokenFromRequest, hashPassword, signToken, verifyPassword, verifyToken, type AuthPayload } from './auth';
import { processChatMessage, type WorkersAiBinding } from './chatbot/chat';
import {
  contactSchema,
  contentSchema,
  loginSchema,
  mediaAssetCreateSchema,
  mediaAssetUpdateSchema,
  pageSchema,
  siteSettingsSchema
} from './schemas';

export interface Env {
  MONGO_API: DurableObjectNamespace<MongoApiObject>;
  AI?: WorkersAiBinding;
  CHATBOT_MODEL?: string;
  CHATBOT_ENABLED?: string;
  MONGODB_URI?: string;
  JWT_SECRET?: string;
  CLIENT_URL?: string;
  COOKIE_SECURE?: string;
  NODE_ENV?: string;
  ADMIN_NAME?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
}

class HttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanSecret(val: string | undefined, keyName: string): string {
  let s = (val || '').trim();
  const prefix = `${keyName}=`;
  if (s.startsWith(prefix)) s = s.slice(prefix.length).trim();
  return s.replace(/^["']|["']$/g, '').trim();
}

function getJwtSecret(env: Env): string {
  const raw = cleanSecret(env.JWT_SECRET, 'JWT_SECRET');
  if (raw.length >= 32) return raw;
  if (raw.length > 0) return raw.padEnd(32, '_');
  if (env.NODE_ENV === 'production') {
    throw new HttpError(500, 'JWT_SECRET is not configured');
  }
  return 'development-only-secret-change-before-production-32-chars';
}

function parseAllowedOrigins(env: Env): string[] {
  const configured = (env.CLIENT_URL || '')
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const devOrigins = env.NODE_ENV === 'production'
    ? []
    : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];
  return Array.from(new Set([...configured, ...devOrigins]));
}

function resolveCorsOrigin(request: Request, env: Env): string | null {
  const origin = (request.headers.get('origin') || '').trim().replace(/\/+$/, '');
  if (!origin) return null;
  const allowed = parseAllowedOrigins(env);
  if (allowed.includes(origin)) return origin;
  return null;
}

function buildHeaders(request: Request, env: Env, extra: Record<string, string> = {}): Headers {
  const headers = new Headers({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    ...extra
  });
  const allowedOrigin = resolveCorsOrigin(request, env);
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cookie');
    headers.set('Vary', 'Origin');
  }
  return headers;
}

function jsonResponse(request: Request, env: Env, data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  const headers = buildHeaders(request, env, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  return new Response(JSON.stringify(data), { status, headers });
}

function emptyResponse(request: Request, env: Env, status = 204, extraHeaders: Record<string, string> = {}): Response {
  return new Response(null, { status, headers: buildHeaders(request, env, extraHeaders) });
}

function serializeDoc<T>(doc: T): T {
  if (!doc || typeof doc !== 'object') return doc;
  if (doc instanceof ObjectId) return doc.toString() as unknown as T;
  if (doc instanceof Date) return doc.toISOString() as unknown as T;
  if (Array.isArray(doc)) return doc.map(serializeDoc) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc as Record<string, unknown>)) {
    out[k] = serializeDoc(v);
  }
  return out as T;
}

function toObjectIdFilter(id: string): Document {
  if (ObjectId.isValid(id) && new ObjectId(id).toString() === id) {
    return { _id: new ObjectId(id) };
  }
  return { $or: [{ _id: id }, { slug: id }] };
}

function normalizeDates<T extends Record<string, unknown>>(data: T): T {
  const next: Record<string, unknown> = { ...data };
  for (const key of ['startDate', 'endDate', 'publishedAt']) {
    const val = next[key];
    if (val === '' || val === null || val === undefined) {
      delete next[key];
    } else if (typeof val === 'string') {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) next[key] = parsed;
    }
  }
  return next as T;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'Invalid JSON request body');
  }
}

function getContentPath(type: string, slug: string): string | null {
  switch (type) {
    case 'research': return `/research/${slug}`;
    case 'project': return `/projects/${slug}`;
    case 'publication': return `/publications/${slug}`;
    case 'experience': return `/leadership/${slug}`;
    case 'activity': return `/activities/${slug}`;
    case 'event': return `/events/${slug}`;
    case 'achievement': return `/awards/${slug}`;
    case 'skill': return `/skills/${slug}`;
    case 'education': return `/education/${slug}`;
    case 'blog': return `/blog/${slug}`;
    default: return null;
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export class MongoApiObject extends DurableObject<Env> {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private connecting: Promise<Db | null> | null = null;
  private seeded = false;
  private lastDbError: string | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  private async getDb(): Promise<Db | null> {
    const uri = (this.env.MONGODB_URI || '').trim().replace(/^["']|["']$/g, '');
    if (!uri || (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) || uri.includes('YOUR_DB_USER')) {
      this.lastDbError = !uri ? 'MONGODB_URI is empty' : 'MONGODB_URI does not start with mongodb:// or mongodb+srv://';
      return null;
    }

    if (this.db && this.client) {
      return this.db;
    }

    if (!this.connecting) {
      this.connecting = (async () => {
        try {
          const client = new MongoClient(uri, {
            maxPoolSize: 2,
            minPoolSize: 0,
            serverSelectionTimeoutMS: 4000,
            connectTimeoutMS: 4000,
            socketTimeoutMS: 15000,
            heartbeatFrequencyMS: 30000,
            minHeartbeatFrequencyMS: 5000,
            retryReads: false
          });
          await client.connect();
          this.client = client;
          this.db = client.db();
          this.lastDbError = null;
          if (!this.seeded) {
            await this.ensureInitialDataSafe(this.db);
            this.seeded = true;
          }
          return this.db;
        } catch (err) {
          const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
          // Redact any credentials if present in an error message
          this.lastDbError = raw.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@');
          console.error('[MongoApiObject] Connection error:', this.lastDbError);
          this.client = null;
          this.db = null;
          return null;
        } finally {
          this.connecting = null;
        }
      })();
    }

    return this.connecting;
  }

  private async ensureInitialDataSafe(db: Db): Promise<void> {
    // Non-destructive initialization: ONLY inserts if a collection is completely empty.
    // Never drops, deletes, or overwrites existing collections or documents.
    try {
      const usersCol = db.collection('users');
      const adminEmail = cleanSecret(this.env.ADMIN_EMAIL, 'ADMIN_EMAIL').toLowerCase();
      const adminPassword = cleanSecret(this.env.ADMIN_PASSWORD, 'ADMIN_PASSWORD');
      if ((await usersCol.countDocuments()) === 0 && adminEmail && adminPassword) {
        const passwordHash = await hashPassword(adminPassword);
        await usersCol.insertOne({
          name: this.env.ADMIN_NAME || 'Choyon Dhor',
          email: adminEmail,
          passwordHash,
          role: 'admin',
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }

      const settingsCol = db.collection('sitesettings');
      if ((await settingsCol.countDocuments()) === 0) {
        await settingsCol.insertOne({ ...initialSiteSettings, createdAt: new Date(), updatedAt: new Date() });
      } else {
        await settingsCol.updateOne(
          { key: 'primary', siteName: 'CHOYON//NEXUS' },
          { $set: { siteName: 'CHOYON DHOR', updatedAt: new Date() } }
        );
      }

      const pagesCol = db.collection('pages');
      if ((await pagesCol.countDocuments()) === 0 && Array.isArray(defaultPages) && defaultPages.length > 0) {
        const now = new Date();
        await pagesCol.insertMany(defaultPages.map((p: Record<string, unknown>) => {
          const { _id, ...rest } = p;
          return { visible: true, sections: [], ...rest, createdAt: now, updatedAt: now };
        }));
      }

      const contentCol = db.collection('contentitems');
      if ((await contentCol.countDocuments()) === 0 && Array.isArray(defaultContent) && defaultContent.length > 0) {
        const now = new Date();
        await contentCol.insertMany(defaultContent.map((c: Record<string, unknown>) => {
          const { _id, ...rest } = c;
          return { visible: true, ...normalizeDates(rest), createdAt: now, updatedAt: now };
        }));
      }
    } catch (err) {
      console.warn('[MongoApiObject] Safe initial data check skipped:', err);
    }
  }

  private requireAuth(request: Request): AuthPayload {
    const token = extractTokenFromRequest(request);
    if (!token) throw new HttpError(401, 'Authentication required');
    const payload = verifyToken(token, getJwtSecret(this.env));
    if (!payload) throw new HttpError(401, 'Session expired or invalid');
    return payload;
  }

  private async findMediaUsages(db: Db, url: string): Promise<string[]> {
    const usages: string[] = [];
    const settings = await db.collection('sitesettings').findOne({ key: 'primary' });
    if (settings) {
      if (settings.profileImage === url) usages.push('Site Settings: Primary portrait');
      if (settings.alternateProfileImage === url) usages.push('Site Settings: Alternate portrait');
      if (settings.transparentProfileImage === url) usages.push('Site Settings: Transparent portrait');
      if (Array.isArray(settings.aboutGallery) && settings.aboutGallery.some((m: Record<string, unknown>) => m?.url === url)) {
        usages.push('Site Settings: About gallery');
      }
    }
    const items = await db.collection('contentitems').find({
      $or: [{ coverImage: url }, { gallery: url }, { 'galleryItems.url': url }]
    }).project({ title: 1, type: 1 }).toArray();
    for (const item of items) {
      usages.push(`${String(item.type)}: ${String(item.title)}`);
    }
    return usages;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return emptyResponse(request, this.env, 204);
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    try {
      // Health check
      if (pathname === '/api/health' && method === 'GET') {
        const db = await this.getDb();
        let dbStatus = 'disconnected';
        if (db) {
          try {
            await db.command({ ping: 1 });
            dbStatus = 'connected';
          } catch {
            dbStatus = 'error';
          }
        }
        return jsonResponse(request, this.env, {
          status: 'ok',
          service: 'choyon-nexus-worker-api',
          database: dbStatus,
          ...(dbStatus !== 'connected' && this.lastDbError ? { databaseError: this.lastDbError } : {}),
          timestamp: new Date().toISOString()
        });
      }

      // SEO endpoints
      if (pathname === '/robots.txt' && method === 'GET') {
        const publicOrigin = parseAllowedOrigins(this.env)[0] || url.origin;
        return new Response(
          `User-agent: *\nAllow: /\nSitemap: ${publicOrigin}/sitemap.xml\n`,
          { status: 200, headers: buildHeaders(request, this.env, { 'Content-Type': 'text/plain; charset=utf-8' }) }
        );
      }

      if (pathname === '/sitemap.xml' && method === 'GET') {
        const db = await this.getDb();
        const publicOrigin = parseAllowedOrigins(this.env)[0] || url.origin;
        const pagesList = db
          ? await db.collection('pages').find({ visible: { $ne: false } }).sort({ order: 1, title: 1 }).toArray()
          : (defaultPages as Record<string, unknown>[]);
        const itemsList = db
          ? await db.collection('contentitems').find({ visible: { $ne: false } }).sort({ order: 1, updatedAt: -1 }).toArray()
          : (defaultContent as Record<string, unknown>[]);

        const routes: { path: string; updatedAt: string }[] = [{ path: '/', updatedAt: new Date().toISOString() }];
        for (const p of pagesList) {
          const slug = String(p.slug || '');
          routes.push({
            path: slug === 'home' ? '/' : `/${slug}`,
            updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : new Date().toISOString()
          });
        }
        for (const item of itemsList) {
          const section = getContentPath(String(item.type || ''), String(item.slug || ''));
          if (section) {
            routes.push({
              path: section,
              updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : new Date().toISOString()
            });
          }
        }
        const unique = Array.from(new Map(routes.map((r) => [r.path, r])).values());
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${unique
          .map((r) => `  <url>\n    <loc>${escapeXml(`${publicOrigin}${r.path}`)}</loc>\n    <lastmod>${r.updatedAt}</lastmod>\n  </url>`)
          .join('\n')}\n</urlset>`;
        return new Response(xml, {
          status: 200,
          headers: buildHeaders(request, this.env, { 'Content-Type': 'application/xml; charset=utf-8' })
        });
      }

      // Auth routes
      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = loginSchema.parse(await readJsonBody(request));
        const db = await this.getDb();
        if (!db) throw new HttpError(503, 'Database connection unavailable');

        const normalizedEmail = body.email.toLowerCase().trim();
        let user = await db.collection('users').findOne({ email: normalizedEmail });
        let passwordValid = Boolean(user && user.passwordHash && (await verifyPassword(body.password, String(user.passwordHash))));

        // Fallback to configured Worker admin secrets so rotating secrets always works cleanly
        if (!passwordValid) {
          const envEmail = cleanSecret(this.env.ADMIN_EMAIL, 'ADMIN_EMAIL').toLowerCase();
          const envPassword = cleanSecret(this.env.ADMIN_PASSWORD, 'ADMIN_PASSWORD');
          if (envEmail && envPassword && normalizedEmail === envEmail && body.password === envPassword) {
            const passwordHash = await hashPassword(envPassword);
            const now = new Date();
            const synced = await db.collection('users').findOneAndUpdate(
              { email: envEmail },
              {
                $set: {
                  name: this.env.ADMIN_NAME || 'Choyon Dhor',
                  email: envEmail,
                  passwordHash,
                  role: 'admin',
                  lastLoginAt: now,
                  updatedAt: now
                },
                $setOnInsert: { createdAt: now }
              },
              { upsert: true, returnDocument: 'after' }
            );
            user = synced;
            passwordValid = Boolean(user);
          }
        }

        if (!user || !passwordValid) {
          throw new HttpError(401, 'Invalid email or password');
        }

        await db.collection('users').updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date(), updatedAt: new Date() } });
        const token = signToken({ userId: user._id.toString(), role: 'admin' }, getJwtSecret(this.env));
        const isSecure = this.env.COOKIE_SECURE === 'true' || url.protocol === 'https:';
        const cookie = `nexus_token=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${7 * 24 * 60 * 60}; SameSite=${isSecure ? 'None; Secure' : 'Lax'}`;

        return jsonResponse(
          request,
          this.env,
          {
            user: { id: user._id.toString(), name: user.name, email: user.email, role: user.role },
            token
          },
          200,
          { 'Set-Cookie': cookie }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const isSecure = this.env.COOKIE_SECURE === 'true' || url.protocol === 'https:';
        const clearCookie = `nexus_token=; HttpOnly; Path=/; Max-Age=0; SameSite=${isSecure ? 'None; Secure' : 'Lax'}`;
        return emptyResponse(request, this.env, 204, { 'Set-Cookie': clearCookie });
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const auth = this.requireAuth(request);
        const db = await this.getDb();
        if (!db) throw new HttpError(503, 'Database connection unavailable');
        const user = await db.collection('users').findOne(toObjectIdFilter(auth.userId), { projection: { passwordHash: 0 } });
        if (!user) throw new HttpError(401, 'User no longer exists');
        return jsonResponse(request, this.env, {
          user: { id: user._id.toString(), name: user.name, email: user.email, role: user.role }
        });
      }

      // Public routes
      if (pathname === '/api/public/bootstrap' && method === 'GET') {
        const db = await this.getDb();
        if (db) {
          try {
            const [settings, pages, items] = await Promise.all([
              db.collection('sitesettings').findOne({ key: 'primary' }),
              db.collection('pages').find({ visible: { $ne: false } }).sort({ order: 1, title: 1 }).toArray(),
              db.collection('contentitems').find({ visible: { $ne: false } }).sort({ order: 1, startDate: -1, createdAt: -1 }).toArray()
            ]);
            if (settings && pages.length > 0) {
              return jsonResponse(request, this.env, serializeDoc({ settings, pages, items }));
            }
          } catch (err) {
            console.warn('[MongoApiObject] Bootstrap query failed, falling back to starter data:', err);
          }
        }
        return jsonResponse(request, this.env, {
          settings: initialSiteSettings,
          pages: defaultPages,
          items: defaultContent
        });
      }

      if (pathname === '/api/public/content' && method === 'GET') {
        const typeParam = url.searchParams.get('type');
        const featuredParam = url.searchParams.get('featured');
        const db = await this.getDb();
        if (db) {
          try {
            const filter: Document = { visible: { $ne: false } };
            if (typeParam) filter.type = typeParam;
            if (featuredParam === 'true') filter.featured = true;
            const items = await db.collection('contentitems').find(filter).sort({ order: 1, startDate: -1, createdAt: -1 }).toArray();
            return jsonResponse(request, this.env, { items: serializeDoc(items) });
          } catch (err) {
            console.warn('[MongoApiObject] Public content query failed, serving fallback:', err);
          }
        }
        let items = defaultContent as Record<string, unknown>[];
        if (typeParam) items = items.filter((item) => item.type === typeParam);
        if (featuredParam === 'true') items = items.filter((item) => Boolean(item.featured));
        return jsonResponse(request, this.env, { items });
      }

      const publicContentMatch = pathname.match(/^\/api\/public\/content\/([^/]+)\/([^/]+)$/);
      if (publicContentMatch && method === 'GET') {
        const [, itemType, itemSlug] = publicContentMatch;
        const db = await this.getDb();
        if (db) {
          try {
            const item = await db.collection('contentitems').findOne({ type: itemType, slug: itemSlug, visible: { $ne: false } });
            if (item) return jsonResponse(request, this.env, { item: serializeDoc(item) });
          } catch (err) {
            console.warn('[MongoApiObject] Public item query failed:', err);
          }
        }
        const fallback = (defaultContent as Record<string, unknown>[]).find((i) => i.type === itemType && i.slug === itemSlug);
        if (!fallback) throw new HttpError(404, 'Content not found');
        return jsonResponse(request, this.env, { item: fallback });
      }

      if (pathname === '/api/public/visit' && method === 'POST') {
        const db = await this.getDb();
        if (!db) return jsonResponse(request, this.env, { recorded: false }, 200);

        const body: Record<string, unknown> = await readJsonBody(request).catch(() => ({}));
        const pagePath = typeof body.path === 'string' ? body.path.slice(0, 120) : '/';
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        const ua = request.headers.get('user-agent') || 'unknown';
        const visitorHash = crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 32);
        const todayKey = new Date().toISOString().slice(0, 10);
        const now = new Date();

        await Promise.all([
          db.collection('siteanalytics').updateOne(
            { key: 'primary' },
            {
              $inc: { totalViews: 1, [`daily.${todayKey}`]: 1 },
              $set: { lastVisitAt: now, lastPath: pagePath },
              $setOnInsert: { key: 'primary', createdAt: now }
            },
            { upsert: true }
          ),
          db.collection('sitevisitors').updateOne(
            { visitorHash },
            {
              $set: { lastVisitAt: now, lastVisitDate: todayKey },
              $inc: { visits: 1 },
              $setOnInsert: { visitorHash, firstVisitAt: now, firstVisitDate: todayKey }
            },
            { upsert: true }
          )
        ]);

        return jsonResponse(request, this.env, { recorded: true }, 200);
      }

      if (pathname === '/api/public/contact' && method === 'POST') {
        const data = contactSchema.parse(await readJsonBody(request));
        const clientIp = request.headers.get('cf-connecting-ip') || 'unknown';
        const ipHash = crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 20);
        const db = await this.getDb();
        if (!db) throw new HttpError(503, 'Database connection unavailable');

        const now = new Date();
        const result = await db.collection('contactmessages').insertOne({
          ...data,
          status: 'new',
          ipHash,
          createdAt: now,
          updatedAt: now
        });
        return jsonResponse(request, this.env, { id: result.insertedId.toString(), message: 'Message received successfully.' }, 201);
      }

      // Admin routes (all require auth + live DB)
      if (pathname.startsWith('/api/admin')) {
        const auth = this.requireAuth(request);
        const db = await this.getDb();
        if (!db) throw new HttpError(503, 'Database connection unavailable');

        if (pathname === '/api/admin/dashboard' && method === 'GET') {
          const todayKey = new Date().toISOString().slice(0, 10);
          const [contentCounts, unreadMessages, totalPages, recentMessages, mediaCount, analyticsDoc, uniqueVisitors, todayVisitors] = await Promise.all([
            db.collection('contentitems').aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]).toArray(),
            db.collection('contactmessages').countDocuments({ status: 'new' }),
            db.collection('pages').countDocuments(),
            db.collection('contactmessages').find().sort({ createdAt: -1 }).limit(5).toArray(),
            db.collection('mediaassets').countDocuments(),
            db.collection('siteanalytics').findOne({ key: 'primary' }),
            db.collection('sitevisitors').countDocuments(),
            db.collection('sitevisitors').countDocuments({ lastVisitDate: todayKey })
          ]);
          const totalViews = typeof analyticsDoc?.totalViews === 'number' ? analyticsDoc.totalViews : 0;
          return jsonResponse(request, this.env, serializeDoc({
            contentCounts,
            unreadMessages,
            totalPages,
            recentMessages,
            mediaCount,
            analytics: {
              totalViews,
              uniqueVisitors,
              todayVisitors
            }
          }));
        }

        // Content CRUD
        if (pathname === '/api/admin/content' && method === 'GET') {
          const typeParam = url.searchParams.get('type');
          const filter = typeParam ? { type: typeParam } : {};
          const items = await db.collection('contentitems').find(filter).sort({ order: 1, updatedAt: -1 }).toArray();
          return jsonResponse(request, this.env, { items: serializeDoc(items) });
        }

        if (pathname === '/api/admin/content' && method === 'POST') {
          const data = contentSchema.parse(await readJsonBody(request));
          const now = new Date();
          const doc = { ...normalizeDates(data), createdAt: now, updatedAt: now };
          const result = await db.collection('contentitems').insertOne(doc);
          return jsonResponse(request, this.env, { item: serializeDoc({ _id: result.insertedId, ...doc }) }, 201);
        }

        const contentIdMatch = pathname.match(/^\/api\/admin\/content\/([^/]+)$/);
        if (contentIdMatch) {
          const id = decodeURIComponent(contentIdMatch[1]);
          if (method === 'PUT') {
            const data = contentSchema.parse(await readJsonBody(request));
            const updated = await db.collection('contentitems').findOneAndUpdate(
              toObjectIdFilter(id),
              { $set: { ...normalizeDates(data), updatedAt: new Date() } },
              { returnDocument: 'after' }
            );
            if (!updated) throw new HttpError(404, 'Content item not found');
            return jsonResponse(request, this.env, { item: serializeDoc(updated) });
          }
          if (method === 'DELETE') {
            const deleted = await db.collection('contentitems').findOneAndDelete(toObjectIdFilter(id));
            if (!deleted) throw new HttpError(404, 'Content item not found');
            return emptyResponse(request, this.env, 204);
          }
        }

        // Pages CRUD
        if (pathname === '/api/admin/pages' && method === 'GET') {
          const pages = await db.collection('pages').find().sort({ order: 1 }).toArray();
          return jsonResponse(request, this.env, { pages: serializeDoc(pages) });
        }

        if (pathname === '/api/admin/pages' && method === 'POST') {
          const data = pageSchema.parse(await readJsonBody(request));
          const now = new Date();
          const doc = { ...data, createdAt: now, updatedAt: now };
          const result = await db.collection('pages').insertOne(doc);
          return jsonResponse(request, this.env, { page: serializeDoc({ _id: result.insertedId, ...doc }) }, 201);
        }

        const pageIdMatch = pathname.match(/^\/api\/admin\/pages\/([^/]+)$/);
        if (pageIdMatch) {
          const id = decodeURIComponent(pageIdMatch[1]);
          if (method === 'PUT') {
            const data = pageSchema.parse(await readJsonBody(request));
            const updated = await db.collection('pages').findOneAndUpdate(
              toObjectIdFilter(id),
              { $set: { ...data, updatedAt: new Date() } },
              { returnDocument: 'after' }
            );
            if (!updated) throw new HttpError(404, 'Page not found');
            return jsonResponse(request, this.env, { page: serializeDoc(updated) });
          }
          if (method === 'DELETE') {
            const deleted = await db.collection('pages').findOneAndDelete(toObjectIdFilter(id));
            if (!deleted) throw new HttpError(404, 'Page not found');
            return emptyResponse(request, this.env, 204);
          }
        }

        // Settings
        if (pathname === '/api/admin/settings' && method === 'GET') {
          const settings = await db.collection('sitesettings').findOne({ key: 'primary' });
          return jsonResponse(request, this.env, { settings: serializeDoc(settings || initialSiteSettings) });
        }

        if (pathname === '/api/admin/settings' && method === 'PUT') {
          const data = siteSettingsSchema.parse(await readJsonBody(request));
          const updated = await db.collection('sitesettings').findOneAndUpdate(
            { key: 'primary' },
            { $set: { ...data, key: 'primary', updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
            { returnDocument: 'after', upsert: true }
          );
          return jsonResponse(request, this.env, { settings: serializeDoc(updated) });
        }

        // Messages
        if (pathname === '/api/admin/messages' && method === 'GET') {
          const statusParam = url.searchParams.get('status');
          const filter = statusParam ? { status: statusParam } : {};
          const messages = await db.collection('contactmessages').find(filter).sort({ createdAt: -1 }).toArray();
          return jsonResponse(request, this.env, { messages: serializeDoc(messages) });
        }

        const msgIdMatch = pathname.match(/^\/api\/admin\/messages\/([^/]+)$/);
        if (msgIdMatch) {
          const id = decodeURIComponent(msgIdMatch[1]);
          if (method === 'PATCH') {
            const body = await readJsonBody(request);
            const status = String(body.status || '');
            if (!['new', 'read', 'archived'].includes(status)) throw new HttpError(400, 'Invalid message status');
            const updated = await db.collection('contactmessages').findOneAndUpdate(
              toObjectIdFilter(id),
              { $set: { status, updatedAt: new Date() } },
              { returnDocument: 'after' }
            );
            if (!updated) throw new HttpError(404, 'Message not found');
            return jsonResponse(request, this.env, { message: serializeDoc(updated) });
          }
          if (method === 'DELETE') {
            const deleted = await db.collection('contactmessages').findOneAndDelete(toObjectIdFilter(id));
            if (!deleted) throw new HttpError(404, 'Message not found');
            return emptyResponse(request, this.env, 204);
          }
        }

        // Media (JSON Data-URL or external URL storage — no local disk needed in Workers)
        if (pathname === '/api/admin/media' && method === 'GET') {
          const filters: Document = {};
          const fileType = url.searchParams.get('fileType');
          const category = url.searchParams.get('category');
          const search = url.searchParams.get('search');
          if (fileType) filters.fileType = fileType;
          if (category) filters.category = category;
          if (search) {
            const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            filters.$or = [
              { originalName: regex },
              { filename: regex },
              { caption: regex },
              { altText: regex },
              { description: regex }
            ];
          }
          const assets = await db.collection('mediaassets').find(filters).sort({ createdAt: -1 }).toArray();
          const withUsage = await Promise.all(
            assets.map(async (asset) => ({
              ...serializeDoc(asset),
              usedBy: await this.findMediaUsages(db, String(asset.url || ''))
            }))
          );
          return jsonResponse(request, this.env, { assets: withUsage });
        }

        if (pathname === '/api/admin/media' && method === 'POST') {
          const data = mediaAssetCreateSchema.parse(await readJsonBody(request));
          const now = new Date();
          const uniqueName = `${Date.now()}-${data.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const doc = {
            ...data,
            filename: uniqueName,
            originalName: data.originalName || data.filename,
            thumbnailUrl: data.thumbnailUrl || data.url,
            uploadedBy: auth.userId,
            createdAt: now,
            updatedAt: now
          };
          const result = await db.collection('mediaassets').insertOne(doc);
          const created = serializeDoc({ _id: result.insertedId, ...doc });
          return jsonResponse(request, this.env, { asset: created, assets: [created] }, 201);
        }

        const mediaIdMatch = pathname.match(/^\/api\/admin\/media\/([^/]+)$/);
        if (mediaIdMatch) {
          const id = decodeURIComponent(mediaIdMatch[1]);
          if (method === 'PATCH' || method === 'PUT') {
            const data = mediaAssetUpdateSchema.parse(await readJsonBody(request));
            const updated = await db.collection('mediaassets').findOneAndUpdate(
              toObjectIdFilter(id),
              { $set: { ...data, updatedAt: new Date() } },
              { returnDocument: 'after' }
            );
            if (!updated) throw new HttpError(404, 'Media asset not found');
            return jsonResponse(request, this.env, { asset: serializeDoc(updated) });
          }
          if (method === 'DELETE') {
            const asset = await db.collection('mediaassets').findOne(toObjectIdFilter(id));
            if (!asset) throw new HttpError(404, 'Media asset not found');
            const usedBy = await this.findMediaUsages(db, String(asset.url || ''));
            if (usedBy.length) throw new HttpError(400, `Media is still in use by: ${usedBy.join(', ')}`);
            await db.collection('mediaassets').deleteOne({ _id: asset._id });
            return emptyResponse(request, this.env, 204);
          }
        }
      }

      throw new HttpError(404, `Route not found: ${method} ${pathname}`);
    } catch (error: unknown) {
      if (error instanceof HttpError) {
        return jsonResponse(request, this.env, { message: error.message }, error.statusCode);
      }
      if (error instanceof ZodError) {
        return jsonResponse(
          request,
          this.env,
          { message: 'Validation failed', issues: error.issues },
          400
        );
      }
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code?: number }).code === 11000) {
        return jsonResponse(request, this.env, { message: 'A record with that unique value already exists' }, 409);
      }
      console.error('[MongoApiObject] Unhandled error:', error);
      return jsonResponse(request, this.env, { message: 'Internal server error' }, 500);
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return emptyResponse(request, env, 204);
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    // Handle Personal AI Portfolio Assistant directly in the Worker (no DB or Durable Object overhead)
    if (pathname === '/api/chat') {
      if (request.method.toUpperCase() !== 'POST') {
        return jsonResponse(request, env, { success: false, answer: 'Method not allowed. Use POST /api/chat.', sources: [] }, 405);
      }

      const contentLength = Number(request.headers.get('content-length') || '0');
      if (contentLength > 16_384) {
        return jsonResponse(request, env, { success: false, answer: 'Request payload is too large.', sources: [] }, 413);
      }

      let rawBody: unknown;
      try {
        const text = await request.text();
        if (text.length > 16_384) {
          return jsonResponse(request, env, { success: false, answer: 'Request payload is too large.', sources: [] }, 413);
        }
        rawBody = text.trim() ? JSON.parse(text) : {};
      } catch {
        return jsonResponse(request, env, { success: false, answer: 'Invalid JSON request body.', sources: [] }, 400);
      }

      const clientIp = request.headers.get('cf-connecting-ip') || 'unknown';
      const result = await processChatMessage(rawBody, env, clientIp);
      const extraHeaders: Record<string, string> = { 'Cache-Control': 'no-store' };
      if (result.retryAfterSec) {
        extraHeaders['Retry-After'] = String(result.retryAfterSec);
      }
      return jsonResponse(request, env, result.body, result.status, extraHeaders);
    }

    const id = env.MONGO_API.idFromName('primary-atlas-pool');
    const stub = env.MONGO_API.get(id);
    return stub.fetch(request);
  }
} satisfies ExportedHandler<Env>;

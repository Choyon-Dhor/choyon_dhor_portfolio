import { z } from 'zod';

export const contentTypes = [
  'research',
  'project',
  'publication',
  'experience',
  'activity',
  'event',
  'achievement',
  'skill',
  'education',
  'blog',
  'timeline'
] as const;

const optionalDate = z.union([z.string().datetime(), z.string().date(), z.literal(''), z.null()]).optional();
const safeUrl = z.union([
  z.string().url(),
  z.string().startsWith('/'),
  z.string().startsWith('data:'),
  z.literal('')
]);

const mediaReferenceSchema = z.object({
  assetId: z.string().optional(),
  url: safeUrl.optional().default(''),
  thumbnailUrl: safeUrl.optional().default(''),
  altText: z.string().max(300).optional().default(''),
  caption: z.string().max(400).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  category: z.string().max(120).optional().default(''),
  credit: z.string().max(180).optional().default(''),
  date: z.string().max(80).optional().default(''),
  location: z.string().max(180).optional().default(''),
  focalX: z.coerce.number().min(0).max(100).optional().default(50),
  focalY: z.coerce.number().min(0).max(100).optional().default(50),
  featured: z.boolean().optional().default(false),
  order: z.coerce.number().int().min(-10000).max(10000).optional().default(0)
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8)
});

export const contentSchema = z.object({
  type: z.enum(contentTypes),
  title: z.string().min(2).max(180),
  shortTitle: z.string().max(120).optional().default(''),
  slug: z.string().min(2).max(180).regex(/^[a-z0-9-]+$/),
  eyebrow: z.string().max(120).optional().default(''),
  summary: z.string().max(2000).optional().default(''),
  content: z.string().max(50000).optional().default(''),
  category: z.string().max(120).optional().default('General'),
  status: z.string().max(120).optional().default('Published'),
  organization: z.string().max(180).optional().default(''),
  location: z.string().max(180).optional().default(''),
  startDate: optionalDate,
  endDate: optionalDate,
  publishedAt: optionalDate,
  featured: z.boolean().optional().default(false),
  visible: z.boolean().optional().default(true),
  order: z.coerce.number().int().min(-10000).max(10000).optional().default(0),
  tags: z.array(z.string().max(80)).optional().default([]),
  technologies: z.array(z.string().max(80)).optional().default([]),
  metrics: z.array(z.object({ label: z.string().max(80), value: z.string().max(120) })).optional().default([]),
  links: z.array(z.object({ label: z.string().max(80), url: safeUrl })).optional().default([]),
  coverImage: safeUrl.optional().default(''),
  coverImageAlt: z.string().max(300).optional().default(''),
  coverImageCaption: z.string().max(400).optional().default(''),
  gallery: z.array(safeUrl).optional().default([]),
  galleryItems: z.array(mediaReferenceSchema).optional().default([]),
  relatedContentIds: z.array(z.string()).optional().default([]),
  seoTitle: z.string().max(180).optional().default(''),
  seoDescription: z.string().max(320).optional().default(''),
  metadata: z.record(z.string(), z.unknown()).optional().default({})
});

export const pageSchema = z.object({
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/),
  title: z.string().min(2).max(180),
  eyebrow: z.string().max(120).optional().default(''),
  subtitle: z.string().max(300).optional().default(''),
  intro: z.string().max(2000).optional().default(''),
  seoTitle: z.string().max(180).optional().default(''),
  seoDescription: z.string().max(320).optional().default(''),
  visible: z.boolean().optional().default(true),
  order: z.coerce.number().int().optional().default(0),
  sections: z.array(z.unknown()).optional().default([])
});

export const siteSettingsSchema = z.object({
  siteName: z.string().min(2).max(100),
  tagline: z.string().max(180),
  heroTitle: z.string().min(2).max(120),
  heroSubtitle: z.string().max(180),
  heroSecondaryTitle: z.string().max(180).optional().default(''),
  heroDescription: z.string().max(2200),
  currentFocus: z.string().max(220).optional().default(''),
  availabilityStatus: z.string().max(220).optional().default(''),
  location: z.string().max(180),
  email: z.string().email(),
  availability: z.string().max(180),
  profileImage: safeUrl,
  profileImageAlt: z.string().max(300).optional().default(''),
  profileImageCaption: z.string().max(400).optional().default(''),
  profileImageFocalX: z.coerce.number().min(0).max(100).optional().default(50),
  profileImageFocalY: z.coerce.number().min(0).max(100).optional().default(50),
  alternateProfileImage: safeUrl.optional().default(''),
  alternateProfileImageAlt: z.string().max(300).optional().default(''),
  transparentProfileImage: safeUrl.optional().default(''),
  transparentProfileImageAlt: z.string().max(300).optional().default(''),
  resumeUrl: safeUrl,
  heroPrimaryCtaLabel: z.string().max(120).optional().default('View Projects'),
  heroPrimaryCtaUrl: z.string().max(200).optional().default('/projects'),
  heroSecondaryCtaLabel: z.string().max(120).optional().default('Contact Me'),
  heroSecondaryCtaUrl: z.string().max(200).optional().default('/contact'),
  heroOrbitLabels: z.array(z.string().max(80)).optional().default([]),
  stats: z.array(z.record(z.string(), z.unknown())),
  socials: z.array(z.record(z.string(), z.unknown())),
  terminalGreeting: z.string().max(500),
  aboutTitle: z.string().max(180).optional().default(''),
  aboutStory: z.string().max(6000).optional().default(''),
  academicBackground: z.string().max(3000).optional().default(''),
  researchMotivation: z.string().max(3000).optional().default(''),
  developmentInterests: z.string().max(3000).optional().default(''),
  leadershipPhilosophy: z.string().max(3000).optional().default(''),
  communityVision: z.string().max(3000).optional().default(''),
  personalGoals: z.string().max(3000).optional().default(''),
  aboutGallery: z.array(mediaReferenceSchema).optional().default([]),
  aboutMilestones: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  contactReasons: z.array(z.string().max(120)).optional().default([]),
  liveStatus: z.record(z.string(), z.unknown()).optional().default({}),
  gameConfig: z.record(z.string(), z.unknown()).optional(),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryAccent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  footerText: z.string().max(500),
  seoTitle: z.string().max(180),
  seoDescription: z.string().max(320)
});

export const contactSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  organization: z.string().max(160).optional().default(''),
  inquiryType: z.string().min(2).max(120).optional().default('General Message'),
  subject: z.string().min(3).max(180),
  message: z.string().min(10).max(5000),
  website: z.string().max(0).optional()
});

export const mediaAssetCreateSchema = z.object({
  filename: z.string().min(1).max(240),
  originalName: z.string().max(240).optional().default(''),
  url: safeUrl,
  thumbnailUrl: safeUrl.optional().default(''),
  mimeType: z.string().max(120).optional().default('image/jpeg'),
  fileType: z.enum(['image', 'video', 'gif', 'pdf', 'presentation', 'external']).optional().default('image'),
  fileSize: z.coerce.number().min(0).optional().default(0),
  altText: z.string().max(300).optional().default(''),
  caption: z.string().max(400).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  category: z.string().max(120).optional().default('Uploads'),
  credit: z.string().max(180).optional().default(''),
  date: z.string().max(80).optional().default(''),
  location: z.string().max(180).optional().default(''),
  focalX: z.coerce.number().min(0).max(100).optional().default(50),
  focalY: z.coerce.number().min(0).max(100).optional().default(50),
  externalUrl: safeUrl.optional().default('')
});

export const mediaAssetUpdateSchema = z.object({
  altText: z.string().max(300).optional(),
  caption: z.string().max(400).optional(),
  description: z.string().max(2000).optional(),
  category: z.string().max(120).optional(),
  credit: z.string().max(180).optional(),
  date: z.string().max(80).optional(),
  location: z.string().max(180).optional(),
  focalX: z.coerce.number().min(0).max(100).optional(),
  focalY: z.coerce.number().min(0).max(100).optional()
});

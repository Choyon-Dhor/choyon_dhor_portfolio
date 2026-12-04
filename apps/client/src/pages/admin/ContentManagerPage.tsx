import { Edit3, FolderPlus, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api, mediaUrl } from '../../lib/api';
import { readFileAsDataUrl } from '../../lib/fileHelper';
import type { ContentItem, ContentType } from '../../types';
import { AdminHeader } from './AdminDashboardPage';

const types: ContentType[] = ['research', 'project', 'publication', 'experience', 'activity', 'event', 'achievement', 'skill', 'education', 'blog', 'timeline'];
const statusPresets = ['Functional / Live', 'Deployed / Live', 'Production / Live', 'In Development', 'Completed', 'Ongoing Research', 'Conference Presented', 'Planning', 'Idea', 'Active', 'Published'];
const blank: Omit<ContentItem, '_id'> = {
  type: 'project',
  title: '',
  shortTitle: '',
  slug: '',
  eyebrow: '',
  summary: '',
  content: '',
  category: 'General',
  status: 'Functional / Live',
  organization: '',
  location: '',
  featured: false,
  visible: true,
  order: 0,
  tags: [],
  technologies: [],
  metrics: [],
  links: [],
  coverImage: '',
  coverImageAlt: '',
  coverImageCaption: '',
  gallery: [],
  galleryItems: [],
  relatedContentIds: [],
  seoTitle: '',
  seoDescription: '',
  metadata: {}
};

const blankProject: Omit<ContentItem, '_id'> = {
  ...blank,
  type: 'project',
  eyebrow: 'FEATURED PROJECT',
  category: 'Full-Stack Web Application',
  status: 'Functional / Live',
  featured: true,
  visible: true
};

export function ContentManagerPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | ContentType>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<ContentItem> | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['admin-content'],
    queryFn: async () => (await api.get<{ items: ContentItem[] }>('/admin/content')).data.items
  });

  const save = useMutation({
    mutationFn: async (item: Partial<ContentItem>) => {
      return item._id
        ? (await api.put(`/admin/content/${item._id}`, item)).data
        : (await api.post('/admin/content', item)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-content'] });
      queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
      setEditing(null);
      toast.success('Record saved successfully!');
    },
    onError: (error) => toast.error(error.message)
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (!id || id === 'undefined') return;
      return api.delete(`/admin/content/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-content'] });
      queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
      toast.success('Content deleted.');
    },
    onError: (error) => toast.error(error.message)
  });

  const items = useMemo(
    () =>
      (data || []).filter(
        (item) =>
          (filter === 'all' || item.type === filter) &&
          `${item.title} ${item.shortTitle || ''} ${item.category} ${item.organization}`.toLowerCase().includes(search.toLowerCase())
      ),
    [data, filter, search]
  );

  return (
    <div className="admin-page">
      <AdminHeader
        eyebrow="CONTENT ENGINE"
        title="Portfolio content"
        description="Add or edit projects, research, skills, leadership, and other portfolio items using simple forms."
        action={
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="button primary" onClick={() => setEditing({ ...blankProject })}>
              <FolderPlus size={17} /> Add project
            </button>
            <button className="button" onClick={() => setEditing({ ...blank })}>
              <Plus size={17} /> New record
            </button>
          </div>
        }
      />

      <div className="admin-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input placeholder="Search content..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <select value={filter} onChange={(event) => setFilter(event.target.value as 'all' | ContentType)}>
          <option value="all">All types</option>
          {types.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </div>

      <section className="admin-panel table-panel">
        <div className="admin-table">
          <div className="table-head">
            <span>Title</span>
            <span>Type</span>
            <span>Status</span>
            <span>Visibility</span>
            <span>Actions</span>
          </div>
          {isLoading ? (
            <p className="table-empty">Loading records...</p>
          ) : (
            items.map((item) => (
              <div className="table-row" key={item._id || item.slug}>
                <div>
                  <strong>{item.title}</strong>
                  <small>
                    {item.category}
                    {item.organization ? ` - ${item.organization}` : ''}
                  </small>
                </div>
                <span className="type-badge">{item.type}</span>
                <span>{item.status}</span>
                <span>
                  {item.visible ? 'Visible' : 'Hidden'}
                  {item.featured ? ' - Featured' : ''}
                </span>
                <div className="row-actions">
                  <button onClick={() => setEditing(item)} aria-label={`Edit ${item.title}`}>
                    <Edit3 size={16} />
                  </button>
                  <button
                    className="danger"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => {
                      const id = item._id || item.slug;
                      if (id && confirm(`Delete "${item.title}"?`)) remove.mutate(id);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
          {!isLoading && !items.length && <p className="table-empty">No matching records.</p>}
        </div>
      </section>

      {editing && (
        <ContentEditor
          value={editing}
          allItems={data || []}
          onClose={() => setEditing(null)}
          onSave={(value) => save.mutate(value)}
          saving={save.isPending}
        />
      )}
    </div>
  );
}

function findLinkUrl(links: { label: string; url: string }[] | undefined, keyword: string): string {
  const found = (links || []).find((l) => l.label.toLowerCase().includes(keyword));
  return found?.url || '';
}

function ContentEditor({
  value,
  allItems,
  onClose,
  onSave,
  saving
}: {
  value: Partial<ContentItem>;
  allItems: ContentItem[];
  onClose: () => void;
  onSave: (value: Partial<ContentItem>) => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<Partial<ContentItem>>(value);
  const [relationSearch, setRelationSearch] = useState('');
  const [techInput, setTechInput] = useState((value.technologies || []).join(', '));
  const [tagsInput, setTagsInput] = useState((value.tags || []).join(', '));
  const [githubUrl, setGithubUrl] = useState(() => {
    const meta = (value.metadata || {}) as Record<string, unknown>;
    return (typeof meta.githubUrl === 'string' && meta.githubUrl) || findLinkUrl(value.links, 'github');
  });
  const [demoUrl, setDemoUrl] = useState(() => {
    const meta = (value.metadata || {}) as Record<string, unknown>;
    return (typeof meta.demoUrl === 'string' && meta.demoUrl) || findLinkUrl(value.links, 'live') || findLinkUrl(value.links, 'demo');
  });
  const [extraLinks, setExtraLinks] = useState<{ label: string; url: string }[]>(() => {
    if (value.type !== 'project') return value.links || [];
    return (value.links || []).filter((l) => {
      const lower = l.label.toLowerCase();
      return !lower.includes('github') && !lower.includes('live') && !lower.includes('demo');
    });
  });
  const [metadataRaw, setMetadataRaw] = useState(() => JSON.stringify(value.metadata || {}, null, 2));

  const field = (name: keyof ContentItem, next: unknown) => setForm((current) => ({ ...current, [name]: next }));
  const autoSlug = (title: string) => title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const isProject = (form.type || 'project') === 'project';
  const metrics = form.metrics || [];
  const gallery = form.gallery || [];
  const selectedRelations = form.relatedContentIds || [];

  const relationOptions = useMemo(
    () =>
      allItems
        .filter((item) => item._id !== form._id)
        .filter((item) => `${item.title} ${item.type} ${item.category || ''} ${item.organization || ''}`.toLowerCase().includes(relationSearch.toLowerCase()))
        .sort((left, right) => left.title.localeCompare(right.title)),
    [allItems, form._id, relationSearch]
  );

  const toggleRelation = (id: string) => {
    field('relatedContentIds', selectedRelations.includes(id) ? selectedRelations.filter((entry) => entry !== id) : [...selectedRelations, id]);
  };

  const updateMetric = (index: number, key: 'label' | 'value', val: string) => {
    const next = metrics.map((m, i) => (i === index ? { ...m, [key]: val } : m));
    field('metrics', next);
  };

  const addMetric = () => field('metrics', [...metrics, { label: '', value: '' }]);
  const removeMetric = (index: number) => field('metrics', metrics.filter((_, i) => i !== index));

  const updateExtraLink = (index: number, key: 'label' | 'url', val: string) => {
    setExtraLinks((prev) => prev.map((l, i) => (i === index ? { ...l, [key]: val } : l)));
  };

  const addExtraLink = () => setExtraLinks((prev) => [...prev, { label: '', url: '' }]);
  const removeExtraLink = (index: number) => setExtraLinks((prev) => prev.filter((_, i) => i !== index));

  const addGalleryUrl = (url = '') => field('gallery', [...gallery, url]);
  const updateGalleryUrl = (index: number, url: string) => field('gallery', gallery.map((g, i) => (i === index ? url : g)));
  const removeGalleryUrl = (index: number) => field('gallery', gallery.filter((_, i) => i !== index));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();

    let parsedMeta: Record<string, unknown> = {};
    try {
      parsedMeta = metadataRaw.trim() ? JSON.parse(metadataRaw) : {};
    } catch {
      toast.error('Advanced Metadata JSON is invalid.');
      return;
    }

    const cleanLinks: { label: string; url: string }[] = [];
    if (isProject) {
      if (demoUrl.trim()) cleanLinks.push({ label: 'Live Demo', url: demoUrl.trim() });
      if (githubUrl.trim()) cleanLinks.push({ label: 'GitHub Repository', url: githubUrl.trim() });
      if (demoUrl.trim()) parsedMeta.demoUrl = demoUrl.trim();
      if (githubUrl.trim()) parsedMeta.githubUrl = githubUrl.trim();
    }
    for (const l of extraLinks) {
      if (l.label.trim() && l.url.trim()) {
        cleanLinks.push({ label: l.label.trim(), url: l.url.trim() });
      }
    }

    const cleanMetrics = metrics
      .map((m) => ({ label: m.label.trim(), value: m.value.trim() }))
      .filter((m) => m.label && m.value);

    const cleanGallery = gallery.map((u) => u.trim()).filter(Boolean);
    const cleanTechnologies = techInput.split(',').map((x) => x.trim()).filter(Boolean);
    const cleanTags = tagsInput.split(',').map((x) => x.trim()).filter(Boolean);

    onSave({
      ...form,
      slug: (form.slug || autoSlug(form.title || '')).trim(),
      technologies: cleanTechnologies,
      tags: cleanTags,
      links: cleanLinks,
      metrics: cleanMetrics,
      gallery: cleanGallery,
      metadata: parsedMeta
    });
  };

  return (
    <div className="admin-modal">
      <form className="editor-panel" onSubmit={submit}>
        <div className="editor-header">
          <div>
            <span>{isProject ? 'PROJECT EDITOR' : 'CONTENT EDITOR'}</span>
            <h2>{form._id ? `Edit ${isProject ? 'project' : 'record'}` : `Create ${isProject ? 'project' : 'record'}`}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close editor">
            <X />
          </button>
        </div>

        <div className="editor-body form-grid">
          <label>
            Content type
            <select value={form.type || 'project'} onChange={(e) => field('type', e.target.value)}>
              {types.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </label>
          <label>
            Status
            <input list="status-options" value={form.status || ''} onChange={(e) => field('status', e.target.value)} placeholder="e.g. Functional / Live" />
          </label>

          <label className="full">
            Title *
            <input
              required
              placeholder={isProject ? 'e.g. Smart Power Load Forecaster' : 'Record title'}
              value={form.title || ''}
              onChange={(e) => {
                field('title', e.target.value);
                if (!form._id) field('slug', autoSlug(e.target.value));
              }}
            />
          </label>

          <label>
            URL Slug *
            <input required pattern="[a-z0-9-]+" value={form.slug || ''} onChange={(e) => field('slug', e.target.value)} placeholder="auto-generated-slug" />
          </label>
          <label>
            Category
            <input value={form.category || ''} onChange={(e) => field('category', e.target.value)} placeholder={isProject ? 'e.g. AI/ML, Full-Stack Web, Systems' : 'General'} />
          </label>

          <label className="full">
            Short Summary (shown on homepage &amp; cards)
            <textarea
              rows={3}
              placeholder="1–2 sentences explaining what you built and the problem it solves."
              value={form.summary || ''}
              onChange={(e) => field('summary', e.target.value)}
            />
          </label>

          <label className="full">
            Full Description (Markdown supported)
            <textarea
              rows={6}
              placeholder="Explain architecture, your contribution, key features, and results..."
              value={form.content || ''}
              onChange={(e) => field('content', e.target.value)}
            />
          </label>

          <label className="full">
            Technologies Used (comma separated)
            <input
              placeholder="e.g. Python, PyTorch, React, Node.js, MongoDB"
              value={techInput}
              onChange={(e) => setTechInput(e.target.value)}
            />
          </label>

          {isProject && (
            <>
              <label>
                GitHub Repository URL
                <input
                  type="url"
                  placeholder="https://github.com/Choyon-Dhor/..."
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                />
              </label>
              <label>
                Live Demo URL
                <input
                  type="url"
                  placeholder="https://your-demo.vercel.app"
                  value={demoUrl}
                  onChange={(e) => setDemoUrl(e.target.value)}
                />
              </label>
            </>
          )}

          {/* Cover image with preview & direct upload */}
          <div className="full admin-builder-box">
            <div className="admin-builder-box__header">
              <strong>Cover Image</strong>
              <label className="button" style={{ cursor: 'pointer', minHeight: 34, padding: '0 12px', fontSize: 12 }}>
                <Upload size={14} /> Upload image
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const url = await readFileAsDataUrl(f);
                      field('coverImage', url);
                      toast.success('Cover image ready! Click Save record to apply.');
                    }
                  }}
                />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              {form.coverImage && (
                <img
                  src={mediaUrl(form.coverImage)}
                  alt="Cover preview"
                  style={{ width: 84, height: 54, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)', flexShrink: 0 }}
                />
              )}
              <input
                value={form.coverImage || ''}
                onChange={(e) => field('coverImage', e.target.value)}
                placeholder="/projects/my-project.png or https://... or click Upload image"
              />
            </div>
          </div>

          {/* Simple Key Highlights / Metrics Builder (No JSON!) */}
          <div className="full admin-builder-box">
            <div className="admin-builder-box__header">
              <div>
                <strong>Key Metrics / Highlights</strong>
                <small>Optional badges shown on the card (e.g. Accuracy: 99.06%, Role: Team Lead)</small>
              </div>
              <button type="button" className="button" style={{ minHeight: 34, padding: '0 12px', fontSize: 12 }} onClick={addMetric}>
                <Plus size={14} /> Add metric
              </button>
            </div>
            {metrics.length > 0 && (
              <div className="admin-builder-rows">
                {metrics.map((metric, idx) => (
                  <div className="admin-builder-row" key={idx}>
                    <input
                      placeholder="Label (e.g. Accuracy)"
                      value={metric.label}
                      onChange={(e) => updateMetric(idx, 'label', e.target.value)}
                    />
                    <input
                      placeholder="Value (e.g. 99.06%)"
                      value={metric.value}
                      onChange={(e) => updateMetric(idx, 'value', e.target.value)}
                    />
                    <button type="button" className="icon-button danger" onClick={() => removeMetric(idx)} aria-label="Remove metric">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Simple Extra Links Builder (No JSON!) */}
          <div className="full admin-builder-box">
            <div className="admin-builder-box__header">
              <div>
                <strong>{isProject ? 'Additional Links (Optional)' : 'Links'}</strong>
                <small>Add documentation, slides, paper, or external links</small>
              </div>
              <button type="button" className="button" style={{ minHeight: 34, padding: '0 12px', fontSize: 12 }} onClick={addExtraLink}>
                <Plus size={14} /> Add link
              </button>
            </div>
            {extraLinks.length > 0 && (
              <div className="admin-builder-rows">
                {extraLinks.map((lnk, idx) => (
                  <div className="admin-builder-row" key={idx}>
                    <input
                      placeholder="Button label (e.g. Documentation)"
                      value={lnk.label}
                      onChange={(e) => updateExtraLink(idx, 'label', e.target.value)}
                    />
                    <input
                      placeholder="https://..."
                      value={lnk.url}
                      onChange={(e) => updateExtraLink(idx, 'url', e.target.value)}
                    />
                    <button type="button" className="icon-button danger" onClick={() => removeExtraLink(idx)} aria-label="Remove link">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Simple Gallery Images Builder (No JSON!) */}
          <div className="full admin-builder-box">
            <div className="admin-builder-box__header">
              <div>
                <strong>Screenshots / Gallery (Optional)</strong>
                <small>Upload extra screenshots or paste image URLs</small>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <label className="button" style={{ cursor: 'pointer', minHeight: 34, padding: '0 12px', fontSize: 12 }}>
                  <Upload size={14} /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const url = await readFileAsDataUrl(f);
                        addGalleryUrl(url);
                        toast.success('Screenshot added!');
                      }
                    }}
                  />
                </label>
                <button type="button" className="button" style={{ minHeight: 34, padding: '0 12px', fontSize: 12 }} onClick={() => addGalleryUrl('')}>
                  <Plus size={14} /> Add URL
                </button>
              </div>
            </div>
            {gallery.length > 0 && (
              <div className="admin-builder-rows">
                {gallery.map((imgUrl, idx) => (
                  <div className="admin-builder-row admin-builder-row--single" key={idx}>
                    {imgUrl && (
                      <img
                        src={mediaUrl(imgUrl)}
                        alt=""
                        style={{ width: 48, height: 34, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--line)' }}
                      />
                    )}
                    <input
                      placeholder="https://... or /projects/..."
                      value={imgUrl}
                      onChange={(e) => updateGalleryUrl(idx, e.target.value)}
                    />
                    <button type="button" className="icon-button danger" onClick={() => removeGalleryUrl(idx)} aria-label="Remove image">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label>
            Sort order (lower shows first)
            <input type="number" value={form.order || 0} onChange={(e) => field('order', Number(e.target.value))} />
          </label>
          <label>
            Tags (comma separated)
            <input placeholder="e.g. AI, Web App, Open Source" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} />
          </label>

          <label className="check-label">
            <input type="checkbox" checked={form.visible ?? true} onChange={(e) => field('visible', e.target.checked)} />
            Visible on portfolio
          </label>
          <label className="check-label">
            <input type="checkbox" checked={form.featured ?? false} onChange={(e) => field('featured', e.target.checked)} />
            Featured on Homepage
          </label>

          {/* Optional / Advanced settings collapsed by default so the form stays effortless */}
          <details className="full admin-advanced-details">
            <summary>Optional &amp; Advanced Details (Dates, Organization, SEO, Related Records)</summary>
            <div className="form-grid" style={{ marginTop: 14 }}>
              <label>
                Short title
                <input value={form.shortTitle || ''} onChange={(e) => field('shortTitle', e.target.value)} />
              </label>
              <label>
                Eyebrow badge
                <input value={form.eyebrow || ''} onChange={(e) => field('eyebrow', e.target.value)} placeholder="e.g. FULL-STACK APP" />
              </label>
              <label>
                Organization
                <input value={form.organization || ''} onChange={(e) => field('organization', e.target.value)} />
              </label>
              <label>
                Location
                <input value={form.location || ''} onChange={(e) => field('location', e.target.value)} />
              </label>
              <label>
                Start date
                <input type="date" value={form.startDate?.slice(0, 10) || ''} onChange={(e) => field('startDate', e.target.value)} />
              </label>
              <label>
                End date
                <input type="date" value={form.endDate?.slice(0, 10) || ''} onChange={(e) => field('endDate', e.target.value)} />
              </label>
              <label>
                Cover image alt text
                <input value={form.coverImageAlt || ''} onChange={(e) => field('coverImageAlt', e.target.value)} />
              </label>
              <label>
                Cover image caption
                <input value={form.coverImageCaption || ''} onChange={(e) => field('coverImageCaption', e.target.value)} />
              </label>
              <label className="full">
                SEO title
                <input value={form.seoTitle || ''} onChange={(e) => field('seoTitle', e.target.value)} />
              </label>
              <label className="full">
                SEO description
                <textarea rows={2} value={form.seoDescription || ''} onChange={(e) => field('seoDescription', e.target.value)} />
              </label>
              <div className="full relation-picker">
                <div className="relation-picker__header">
                  <strong>Related records</strong>
                  <span>Optionally link related research, skills, or activities.</span>
                </div>
                <div className="relation-picker__search search-box">
                  <Search size={16} />
                  <input placeholder="Search related content..." value={relationSearch} onChange={(event) => setRelationSearch(event.target.value)} />
                </div>
                <div className="relation-picker__list">
                  {relationOptions.map((item) => (
                    <label className="relation-option" key={item._id}>
                      <input type="checkbox" checked={selectedRelations.includes(item._id)} onChange={() => toggleRelation(item._id)} />
                      <div>
                        <strong>{item.title}</strong>
                        <small>
                          {item.type} • {item.category || 'General'}
                          {item.organization ? ` • ${item.organization}` : ''}
                        </small>
                      </div>
                    </label>
                  ))}
                  {!relationOptions.length && <p className="relation-empty">No related content matches the current search.</p>}
                </div>
              </div>
              <label className="full">
                Extra Metadata JSON (optional)
                <textarea rows={4} value={metadataRaw} onChange={(e) => setMetadataRaw(e.target.value)} />
              </label>
            </div>
          </details>

          <datalist id="status-options">
            {statusPresets.map((status) => (
              <option key={status} value={status} />
            ))}
          </datalist>
        </div>

        <div className="editor-footer">
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={saving}>
            {saving ? 'Saving...' : form._id ? 'Update record' : 'Save record'}
          </button>
        </div>
      </form>
    </div>
  );
}

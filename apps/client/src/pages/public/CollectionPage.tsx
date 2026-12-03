import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ContentCard } from '../../components/ContentCard';
import { GlassCard } from '../../components/GlassCard';
import { PageHeader } from '../../components/PageHeader';
import { useSite } from '../../context/SiteContext';
import type { ContentType } from '../../types';

export function CollectionPage({ type, pageSlug, detailBase, title }: { type: ContentType; pageSlug: string; detailBase?: string; title: string }) {
  const { byType, page } = useSite();
  const items = byType(type);
  const categories = useMemo(() => ['All', ...Array.from(new Set(items.map((item) => item.category || 'General')))], [items]);
  const [category, setCategory] = useState('All');
  const filtered = category === 'All' ? items : items.filter((item) => (item.category || 'General') === category);
  const conferencePresentation = type === 'publication' ? byType('activity').find((item) => item.category === 'Conference') : undefined;
  const activeResearch = type === 'publication' ? byType('research').find((item) => item.featured) : undefined;

  return <>
    <PageHeader page={page(pageSlug)} fallbackTitle={title} />
    {categories.length > 1 && (
      <section className="container collection-controls">
        {categories.map((item) => <button className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}
      </section>
    )}
    <section className="container section first-section">
      {filtered.length > 0 ? (
        <div className="card-grid three">{filtered.map((item, index) => <ContentCard key={item._id} item={item} index={index} detailBase={detailBase} />)}</div>
      ) : type === 'publication' ? (
        <div className="card-grid two">
          <GlassCard className="about-section-card">
            <span className="eyebrow">CONFERENCE RESEARCH PRESENTATION</span>
            <h2>{conferencePresentation?.title || 'Research Conference Presentation'}</h2>
            <p>{conferencePresentation?.summary || 'Presented ongoing undergraduate research on context-aware short-term load forecasting for the Bangladesh power grid in a conference setting.'}</p>
            <div className="detail-meta-ribbon">
              <span><strong>Type</strong>Conference Presentation (Not a Published Paper)</span>
              <span><strong>Status</strong>Completed</span>
            </div>
            {activeResearch && (
              <div className="hero-actions" style={{ marginTop: 20 }}>
                <Link className="button primary" to={`/research/${activeResearch.slug}`}>View Research Project <ArrowRight size={16} /></Link>
              </div>
            )}
          </GlassCard>
          <GlassCard className="about-section-card">
            <span className="eyebrow">PUBLICATION STATUS</span>
            <h2>No Published Journal Papers Yet</h2>
            <p>I do not currently have published academic papers. My active academic work focuses on completing my undergraduate thesis on short-term load forecasting for the Bangladesh power grid and preparing for future graduate research.</p>
            <div className="hero-actions" style={{ marginTop: 20 }}>
              <Link className="button" to="/research">Explore Research Hub <ArrowRight size={16} /></Link>
            </div>
          </GlassCard>
        </div>
      ) : (
        <GlassCard className="about-section-card">
          <p>No entries available in this section yet.</p>
        </GlassCard>
      )}
    </section>
  </>;
}

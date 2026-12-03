import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ContentCard } from '../../components/ContentCard';
import { GlassCard } from '../../components/GlassCard';
import { PageHeader } from '../../components/PageHeader';
import { useSite } from '../../context/SiteContext';

const ideaStatuses = new Set(['Idea', 'Planning', 'Literature Review']);

export function ResearchHubPage() {
  const { byType, page } = useSite();
  const research = byType('research');
  const featured = research.find((item) => item.featured) ?? research[0];
  const secondary = research.filter((item) => item._id !== featured?._id && !ideaStatuses.has(item.status || '')).slice(0, 4);
  const ideas = research.filter((item) => item._id !== featured?._id && ideaStatuses.has(item.status || '')).slice(0, 4);
  const publications = byType('publication').slice(0, 3);
  const conferencePresentation = byType('activity').find((item) => item.category === 'Conference');

  return <>
    <PageHeader page={page('research')} fallbackTitle="Research & Academic Work" />
    {featured && <section className="container section first-section research-hub-layout">
      <GlassCard className="research-feature-card">
        <span className="eyebrow">UNDERGRADUATE THESIS / ONGOING RESEARCH</span>
        <h2>{featured.title}</h2>
        <p>{featured.summary}</p>
        <div className="detail-meta-ribbon">
          <span><strong>Status</strong>{featured.status || 'Ongoing Research'}</span>
          <span><strong>Category</strong>{featured.category || 'Research'}</span>
          <span><strong>Publications</strong>No published papers yet</span>
        </div>
        {!!featured.technologies?.length && <div className="tag-list">{featured.technologies.map((technology) => <span key={technology}>{technology}</span>)}</div>}
        <div className="hero-actions" style={{ marginTop: 20 }}>
          <Link className="button primary" to={`/research/${featured.slug}`}>Open Research Detail <ArrowRight size={16} /></Link>
          <Link className="button ghost" to="/publications">Research &amp; Presentations</Link>
        </div>
      </GlassCard>
      <GlassCard className="pipeline-card">
        <span className="eyebrow">RESEARCH SCOPE</span>
        <div className="pipeline-flow">
          {research.map((item, index) => <div key={item._id} className="pipeline-step"><span>{String(index + 1).padStart(2, '0')}</span><b>{item.shortTitle || item.title} <small style={{ color: 'var(--muted)', fontWeight: 500 }}>({item.status})</small></b></div>)}
        </div>
      </GlassCard>
    </section>}
    {conferencePresentation && <section className="container section">
      <div className="section-heading"><div><span className="eyebrow">CONFERENCE EXPERIENCE</span><h2>Research presentation</h2></div><Link to="/publications">Research &amp; Presentations <ArrowRight size={16} /></Link></div>
      <ContentCard item={conferencePresentation} detailBase="/activities" />
    </section>}
    {!!secondary.length && <section className="container section">
      <div className="section-heading"><div><span className="eyebrow">CURRENT AND COMPLETED</span><h2>Research modules</h2></div></div>
      <div className="card-grid two">{secondary.map((item, index) => <ContentCard key={item._id} item={item} index={index} detailBase="/research" />)}</div>
    </section>}
    {!!ideas.length && <section className="container section">
      <div className="section-heading"><div><span className="eyebrow">FUTURE DIRECTIONS</span><h2>Planned research ideas</h2></div></div>
      <div className="card-grid two">{ideas.map((item, index) => <ContentCard key={item._id} item={item} index={index} detailBase="/research" />)}</div>
    </section>}
    {!!publications.length && <section className="container section">
      <div className="section-heading"><div><span className="eyebrow">PRESENTATIONS</span><h2>Research &amp; Presentations</h2></div><Link to="/publications">View all <ArrowRight size={16} /></Link></div>
      <div className="card-grid three">{publications.map((item, index) => <ContentCard key={item._id} item={item} index={index} detailBase="/publications" />)}</div>
    </section>}
  </>;
}

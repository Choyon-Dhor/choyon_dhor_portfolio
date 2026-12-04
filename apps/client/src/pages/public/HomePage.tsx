import { ArrowRight, Award, Code2, Cpu, Download, ExternalLink, FlaskConical, Gamepad2, GraduationCap, MapPin, TerminalSquare, Users } from 'lucide-react';
import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ContentCard } from '../../components/ContentCard';
import { GlassCard } from '../../components/GlassCard';
import { useExperience } from '../../context/ExperienceContext';
import { useSite } from '../../context/SiteContext';
import { mediaUrl } from '../../lib/api';

function readInitials(name: string) {
  return name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

function parseMetricValue(value: string) {
  const match = value.trim().match(/^(\d+(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const numeric = match[1];
  return {
    amount: Number(numeric),
    decimals: (numeric.split('.')[1] || '').length,
    suffix: match[2] || ''
  };
}

function formatMetricValue(amount: number, decimals: number, suffix: string) {
  return `${amount.toFixed(decimals)}${suffix}`;
}

function AnimatedMetric({ label, value, play, animate, delayMs = 0 }: { label: string; value: string; play: boolean; animate: boolean; delayMs?: number }) {
  const parsed = useMemo(() => parseMetricValue(value), [value]);
  const [display, setDisplay] = useState(() => (!parsed || !animate ? value : formatMetricValue(0, parsed.decimals, parsed.suffix)));
  const [complete, setComplete] = useState(() => !parsed || !animate);
  const animatedRef = useRef(false);

  useEffect(() => {
    if (!parsed || !animate) {
      setDisplay(value);
      setComplete(true);
      return;
    }

    if (!play || animatedRef.current) return;
    animatedRef.current = true;
    setComplete(false);

    let frame = 0;
    let timeout = 0;
    const duration = 900;
    const startAnimation = () => {
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(formatMetricValue(parsed.amount * eased, parsed.decimals, parsed.suffix));
        if (progress < 1) {
          frame = window.requestAnimationFrame(tick);
          return;
        }
        setDisplay(value);
        setComplete(true);
      };

      frame = window.requestAnimationFrame(tick);
    };

    timeout = window.setTimeout(startAnimation, delayMs);
    return () => {
      window.clearTimeout(timeout);
      window.cancelAnimationFrame(frame);
    };
  }, [animate, delayMs, parsed, play, value]);

  return <div className={complete ? 'is-complete' : ''}><strong>{display}</strong><span>{label}</span></div>;
}

const focusAreas = [
  {
    icon: Cpu,
    eyebrow: 'AI / ML ENGINEERING',
    title: 'Machine Learning & Deep Learning',
    description: 'Building practical supervised learning, computer vision, and time-series forecasting models using Python, scikit-learn, PyTorch, CNN, Random Forest, SVM, KNN, and XGBoost.'
  },
  {
    icon: Code2,
    eyebrow: 'SOFTWARE & FULL-STACK',
    title: 'Web Applications & Systems',
    description: 'Developing responsive full-stack web apps and REST APIs with React, Node.js, MongoDB, and SQL, alongside systems projects like compilers and virtual machines in C and Python.'
  },
  {
    icon: FlaskConical,
    eyebrow: 'APPLIED RESEARCH',
    title: 'Forecasting & Academic Growth',
    description: 'Exploring context-aware short-term electricity load forecasting for the Bangladesh power grid, with growing interest in explainable ML and international graduate studies.'
  }
];

export function HomePage() {
  const { settings, byType } = useSite();
  const { openTerminal, lowPerformance, motionIntensity, reducedMotion } = useExperience();
  const [identityActivated, setIdentityActivated] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const identityStageRef = useRef<HTMLDivElement>(null);

  const research = byType('research');
  const featuredResearch = research.find((item) => item.featured) ?? research[0];
  const plannedResearch = research.filter((item) => item._id !== featuredResearch?._id).slice(0, 2);
  const featuredProjects = byType('project').filter((item) => item.featured).slice(0, 4);
  const skills = byType('skill');
  const handsOnSkills = skills.filter((item) => item.category !== 'Currently Learning');
  const learningSkills = skills.filter((item) => item.category === 'Currently Learning');
  const education = byType('education');
  const achievements = byType('achievement').slice(0, 3);
  const leadership = byType('experience').slice(0, 2);
  const activities = byType('activity').filter((item) => item.category !== 'Conference').slice(0, 2);
  const conferenceActivity = byType('activity').find((item) => item.category === 'Conference');

  const stats = useMemo(
    () => settings.stats.map((entry) => ({ label: String(entry.label || ''), value: String(entry.value || '') })).filter((entry) => entry.label && entry.value),
    [settings.stats]
  );
  const socials = useMemo(
    () => settings.socials.map((entry) => ({ label: String(entry.label || ''), url: String(entry.url || '') })).filter((entry) => entry.label && entry.url),
    [settings.socials]
  );

  const identityStats = stats.slice(0, 4);
  const motionEnabled = !reducedMotion && motionIntensity !== 'off';
  const showAmbientNodes = motionIntensity === 'full' && !reducedMotion && !lowPerformance;
  const hasResumeAsset = Boolean(settings.resumeUrl && settings.resumeUrl.trim());
  const portraitSrc = settings.profileImage ? mediaUrl(settings.profileImage) : '';

  useEffect(() => {
    setPortraitFailed(false);
  }, [portraitSrc]);

  useEffect(() => {
    const node = identityStageRef.current;
    if (!node || identityActivated || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setIdentityActivated(true);
        observer.disconnect();
      }
    }, { threshold: 0.25 });

    observer.observe(node);
    return () => observer.disconnect();
  }, [identityActivated]);

  useEffect(() => {
    const node = identityStageRef.current;
    if (!node || !motionEnabled || lowPerformance || typeof window === 'undefined') return;
    if (!window.matchMedia('(pointer: fine)').matches || !window.matchMedia('(hover: hover)').matches) return;

    let frame = 0;

    const applyValues = (clientX: number, clientY: number) => {
      const bounds = node.getBoundingClientRect();
      const x = (clientX - bounds.left) / bounds.width;
      const y = (clientY - bounds.top) / bounds.height;
      const tiltY = (x - 0.5) * 3.5;
      const tiltX = (0.5 - y) * 3.5;

      node.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
      node.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
      node.style.setProperty('--pointer-x', `${(x * 100).toFixed(2)}%`);
      node.style.setProperty('--pointer-y', `${(y * 100).toFixed(2)}%`);
    };

    const onPointerMove = (event: PointerEvent) => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => applyValues(event.clientX, event.clientY));
    };

    const reset = () => {
      node.style.setProperty('--tilt-x', '0deg');
      node.style.setProperty('--tilt-y', '0deg');
      node.style.setProperty('--pointer-x', '50%');
      node.style.setProperty('--pointer-y', '50%');
    };

    reset();
    node.addEventListener('pointermove', onPointerMove);
    node.addEventListener('pointerleave', reset);
    return () => {
      window.cancelAnimationFrame(frame);
      node.removeEventListener('pointermove', onPointerMove);
      node.removeEventListener('pointerleave', reset);
      reset();
    };
  }, [lowPerformance, motionEnabled]);

  return <>
    {/* A. HERO */}
    <section className="hero hero--lab hero--refined container">
      <div className="hero-ambient" aria-hidden="true">
        <span className="hero-ambient__glow hero-ambient__glow--violet" />
        <span className="hero-ambient__glow hero-ambient__glow--cyan" />
        <span className="hero-ambient__grid-fade" />
        {showAmbientNodes && <>
          <span className="hero-ambient__point hero-ambient__point--one" />
          <span className="hero-ambient__point hero-ambient__point--two" />
          <span className="hero-ambient__point hero-ambient__point--three" />
          <span className="hero-ambient__point hero-ambient__point--four" />
        </>}
      </div>

      <div className="hero-copy">
        <motion.p className="hero-eyebrow" initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          {settings.tagline || 'COMPUTER SCIENCE & ENGINEERING'}
        </motion.p>
        <motion.h1 initial={reducedMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>
          {settings.heroTitle}
          <em>{settings.heroSubtitle || 'AI/ML & Software Developer'}</em>
        </motion.h1>
        {settings.heroSecondaryTitle && (
          <motion.p className="hero-keywords" initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
            {settings.heroSecondaryTitle}
          </motion.p>
        )}
        <motion.p className="hero-description" initial={reducedMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
          {settings.heroDescription}
        </motion.p>
        <div className="hero-focus-panel hero-focus-panel--compact">
          <strong>Current Focus</strong>
          <p>{settings.currentFocus || settings.availabilityStatus}</p>
        </div>
        <motion.div className="hero-actions" initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.22 }}>
          <Link className="button primary" to={settings.heroPrimaryCtaUrl || '/projects'}>
            {settings.heroPrimaryCtaLabel || 'View Projects'} <ArrowRight size={17} />
          </Link>
          {hasResumeAsset ? (
            <a
              className="button"
              href={settings.resumeUrl}
              target={settings.resumeUrl.startsWith('data:') ? undefined : '_blank'}
              rel={settings.resumeUrl.startsWith('data:') ? undefined : 'noreferrer'}
              download={settings.resumeUrl.startsWith('data:') ? 'Choyon_Dhor_CV.pdf' : undefined}
            >
              <Download size={17} /> Download CV
            </a>
          ) : (
            <Link className="button" to="/contact">
              <Download size={17} /> Request CV
            </Link>
          )}
          <Link className="button ghost" to={settings.heroSecondaryCtaUrl || '/contact'}>
            {settings.heroSecondaryCtaLabel || 'Contact Me'}
          </Link>
        </motion.div>
        <div className="hero-meta hero-meta--expanded">
          <span><MapPin size={15} /> {settings.location}</span>
          <span><i /> {settings.availabilityStatus || settings.availability}</span>
        </div>
      </div>

      <motion.div
        ref={identityStageRef}
        className={`identity-orbit identity-orbit--advanced identity-orbit--portrait${identityActivated ? ' is-activated' : ''}`}
        initial={reducedMotion ? false : { opacity: 0, scale: 0.94 }}
        animate={reducedMotion ? {} : { opacity: 1, scale: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.65, delay: reducedMotion ? 0 : 0.08 }}
      >
        <div className="identity-halo" aria-hidden="true" />
        <div className="identity-energy-pulse" aria-hidden="true" />
        <div className="identity-orbit-ring identity-orbit-ring--outer" aria-hidden="true" />
        <div className="identity-orbit-ring identity-orbit-ring--middle" aria-hidden="true" />
        <div className="identity-core-frame identity-core-frame--portrait">
          <div className="identity-core-highlight" aria-hidden="true" />
          <div className="identity-portrait identity-portrait--prominent">
            {portraitSrc && !portraitFailed ? (
              <img
                src={portraitSrc}
                alt={settings.profileImageAlt || `${settings.heroTitle} portrait`}
                style={{ objectPosition: `${settings.profileImageFocalX ?? 50}% ${settings.profileImageFocalY ?? 18}%` }}
                onError={() => setPortraitFailed(true)}
              />
            ) : (
              <span>{readInitials(settings.heroTitle || 'CD')}</span>
            )}
          </div>
          <div className="identity-portrait-caption">
            <strong>{settings.heroTitle}</strong>
            <span>{settings.heroSubtitle || 'AI/ML & Software Developer'}</span>
          </div>
        </div>
        {!!identityStats.length && (
          <div className="identity-status-grid identity-status-grid--inline">
            {identityStats.map((stat, index) => (
              <AnimatedMetric key={stat.label} label={stat.label} value={stat.value} play={identityActivated} animate={motionEnabled} delayMs={index * 110} />
            ))}
          </div>
        )}
      </motion.div>
    </section>

    {/* B. PROFESSIONAL FOCUS */}
    <section className="section container">
      <div className="section-heading">
        <div>
          <span className="eyebrow">PROFESSIONAL FOCUS</span>
          <h2>Core engineering &amp; research areas</h2>
        </div>
        <Link to="/about">About me <ArrowRight size={16} /></Link>
      </div>
      <div className="card-grid three">
        {focusAreas.map((area) => {
          const Icon = area.icon;
          return (
            <GlassCard key={area.title} className="focus-area-card">
              <div className="focus-area-card__icon"><Icon size={20} /></div>
              <span className="eyebrow">{area.eyebrow}</span>
              <h3>{area.title}</h3>
              <p>{area.description}</p>
            </GlassCard>
          );
        })}
      </div>
    </section>

    {/* C. SELECTED PROJECTS */}
    <section className="section container">
      <div className="section-heading">
        <div>
          <span className="eyebrow">SELECTED PROJECTS</span>
          <h2>Practical builds &amp; engineering work</h2>
        </div>
        <Link to="/projects">All projects <ArrowRight size={16} /></Link>
      </div>
      <div className="card-grid two">
        {featuredProjects.map((item, index) => (
          <ContentCard key={item._id} item={item} index={index} detailBase="/projects" />
        ))}
      </div>
    </section>

    {/* D. TECHNICAL SKILLS */}
    {!!handsOnSkills.length && (
      <section className="section container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">TECHNICAL SKILLS</span>
            <h2>Hands-on stack &amp; tools</h2>
          </div>
          <Link to="/skills">Full skills breakdown <ArrowRight size={16} /></Link>
        </div>
        <div className="skills-category-grid">
          {handsOnSkills.map((group) => (
            <GlassCard key={group._id} className="skill-group-card">
              <span className="eyebrow">{group.eyebrow || group.category}</span>
              <h3>{group.title}</h3>
              <div className="tag-list">
                {(group.technologies || []).map((tech) => <span key={tech}>{tech}</span>)}
              </div>
            </GlassCard>
          ))}
        </div>
        {!!learningSkills.length && (
          <GlassCard className="skill-learning-strip">
            <div>
              <span className="eyebrow">CURRENTLY LEARNING</span>
              <p>{learningSkills[0].summary}</p>
            </div>
            <div className="tag-list">
              {(learningSkills[0].technologies || []).map((tech) => <span key={tech}>{tech}</span>)}
            </div>
          </GlassCard>
        )}
      </section>
    )}

    {/* E. RESEARCH & ACADEMIC WORK */}
    <section className="section container">
      <div className="section-heading">
        <div>
          <span className="eyebrow">RESEARCH &amp; ACADEMIC WORK</span>
          <h2>Applied research &amp; conference presentation</h2>
        </div>
        <Link to="/research">Research overview <ArrowRight size={16} /></Link>
      </div>
      <div className="research-lab-grid">
        <GlassCard className="research-lab-card">
          <span className="eyebrow">UNDERGRADUATE THESIS · ONGOING RESEARCH</span>
          <h3>{featuredResearch?.title || 'Short-Term Load Forecasting for the Bangladesh Power Grid'}</h3>
          <p>{featuredResearch?.summary}</p>
          <div className="detail-meta-ribbon">
            <span><strong>Status</strong>Ongoing Undergraduate Research</span>
            <span><strong>Academic Output</strong>1 Conference Research Presentation</span>
            <span><strong>Publications</strong>No published papers yet</span>
          </div>
          {!!featuredResearch?.technologies?.length && (
            <div className="tag-list">
              {featuredResearch.technologies.map((tech) => <span key={tech}>{tech}</span>)}
            </div>
          )}
          <div className="hero-actions" style={{ marginTop: 20 }}>
            {featuredResearch && (
              <Link className="button primary" to={`/research/${featuredResearch.slug}`}>
                View Research Details <ArrowRight size={16} />
              </Link>
            )}
            <Link className="button ghost" to="/publications">
              Research &amp; Presentations
            </Link>
          </div>
        </GlassCard>

        <div className="research-side-stack">
          {conferenceActivity && (
            <GlassCard className="about-section-card">
              <span className="eyebrow">CONFERENCE PRESENTATION</span>
              <h3>{conferenceActivity.title}</h3>
              <p>{conferenceActivity.summary}</p>
            </GlassCard>
          )}
          {!!plannedResearch.length && (
            <GlassCard className="about-section-card">
              <span className="eyebrow">PLANNED FUTURE DIRECTIONS</span>
              <div className="planned-research-list">
                {plannedResearch.map((item) => (
                  <div key={item._id} className="planned-research-item">
                    <strong>{item.title}</strong>
                    <p>{item.summary}</p>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}
        </div>
      </div>
    </section>

    {/* F. EDUCATION & ACHIEVEMENTS */}
    <section className="section container">
      <div className="section-heading">
        <div>
          <span className="eyebrow">EDUCATION &amp; ACHIEVEMENTS</span>
          <h2>Academic background &amp; merit recognition</h2>
        </div>
        <Link to="/awards">View credentials <ArrowRight size={16} /></Link>
      </div>
      <div className="split-section--balanced">
        {education.map((item) => (
          <GlassCard key={item._id} className="about-section-card education-card">
            <div className="focus-area-card__icon"><GraduationCap size={20} /></div>
            <span className="eyebrow">{item.status || 'IN PROGRESS'}</span>
            <h3>{item.title}</h3>
            {item.organization && <p className="organization">{item.organization}</p>}
            <p>{item.summary}</p>
            {!!item.metrics?.length && (
              <div className="mini-metrics">
                {item.metrics.map((metric) => (
                  <div key={metric.label}><strong>{metric.value}</strong><small>{metric.label}</small></div>
                ))}
              </div>
            )}
          </GlassCard>
        ))}
        <div className="achievements-stack">
          {achievements.map((item) => (
            <GlassCard key={item._id} className="achievement-row-card">
              <Award size={18} />
              <div>
                <span className="eyebrow">{item.eyebrow || item.category}</span>
                <h3>{item.title}</h3>
                <p>{item.summary}</p>
              </div>
            </GlassCard>
          ))}
        </div>
      </div>
    </section>

    {/* G. EXPERIENCE & LEADERSHIP */}
    <section className="section container">
      <div className="section-heading">
        <div>
          <span className="eyebrow">EXPERIENCE &amp; LEADERSHIP</span>
          <h2>University involvement &amp; volunteering</h2>
        </div>
        <Link to="/leadership">All leadership &amp; activities <ArrowRight size={16} /></Link>
      </div>
      <div className="card-grid two">
        {leadership.map((item, index) => (
          <ContentCard key={item._id} item={item} index={index} detailBase="/leadership" />
        ))}
        {activities.map((item) => (
          <GlassCard key={item._id} className="about-section-card leadership-compact-card">
            <div className="card-topline">
              <span><Users size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />{item.eyebrow || item.category}</span>
              <span className="status-dot">{item.status}</span>
            </div>
            <h3>{item.title}</h3>
            {item.organization && <p className="organization">{item.organization}</p>}
            <p>{item.summary}</p>
          </GlassCard>
        ))}
      </div>
    </section>

    {/* H. CONTACT */}
    <section className="section container">
      <GlassCard className="contact-preview-card contact-preview-card--home">
        <div className="contact-preview-card__copy">
          <span className="eyebrow">CONTACT</span>
          <h2>Open to early-career engineering &amp; research opportunities</h2>
          <p>{settings.currentFocus || settings.availability}</p>
          <div className="hero-actions">
            <Link className="button primary" to="/contact">Contact Me <ArrowRight size={16} /></Link>
            {hasResumeAsset && (
              <a className="button" href={settings.resumeUrl} target="_blank" rel="noreferrer">
                <Download size={16} /> Download CV
              </a>
            )}
          </div>
        </div>
        <div className="contact-preview-card__links">
          <div className="contact-links">
            {socials.slice(0, 5).map((entry) => (
              <a key={entry.label} href={entry.url} target="_blank" rel="noreferrer">
                {entry.label} <ExternalLink size={15} />
              </a>
            ))}
          </div>
          <div className="interactive-extras">
            <span>Interactive extras:</span>
            <button type="button" className="text-link-button" onClick={openTerminal}><TerminalSquare size={14} /> Terminal</button>
            <Link className="text-link-button" to="/game"><Gamepad2 size={14} /> Data Highway</Link>
          </div>
        </div>
      </GlassCard>
    </section>
  </>;
}

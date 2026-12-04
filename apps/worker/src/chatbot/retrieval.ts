import profileData from './knowledge/profile.json';
import educationData from './knowledge/education.json';
import skillsData from './knowledge/skills.json';
import projectsData from './knowledge/projects.json';
import experienceData from './knowledge/experience.json';
import achievementsData from './knowledge/achievements.json';
import interestsData from './knowledge/interests.json';
import contactData from './knowledge/contact.json';
import type { ChatHistoryItem } from './validation';

export interface KnowledgeSource {
  id: string;
  title: string;
  type: string;
}

export interface KnowledgeEntry extends KnowledgeSource {
  keywords: string[];
  text: string;
  titleLower: string;
}

export interface RetrievalResult {
  entries: KnowledgeEntry[];
  sources: KnowledgeSource[];
  topScore: number;
  sufficient: boolean;
}

export const RELEVANCE_THRESHOLD = 3.5;
export const MAX_RETRIEVED_ENTRIES = 3;

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am',
  'i', 'me', 'my', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'it', 'its', 'they', 'them', 'their',
  'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how', 'does', 'do', 'did', 'can', 'could', 'would', 'should', 'will',
  'to', 'of', 'in', 'on', 'at', 'for', 'from', 'with', 'about', 'by', 'as', 'into', 'or', 'and', 'but', 'if', 'so', 'that', 'this', 'these', 'those',
  'tell', 'give', 'show', 'know', 'have', 'has', 'had', 'please', 'any', 'some', 'more', 'all'
]);

const SYNONYMS: Record<string, string[]> = {
  uni: ['university', 'education', 'degree'],
  college: ['university', 'education'],
  school: ['university', 'education'],
  study: ['education', 'university', 'degree', 'cse'],
  studying: ['education', 'university', 'degree', 'cse'],
  gpa: ['cgpa', 'education', 'achievements'],
  grade: ['cgpa', 'education'],
  grades: ['cgpa', 'education'],
  tech: ['technologies', 'skills', 'stack'],
  stack: ['skills', 'technologies'],
  tools: ['skills', 'technologies'],
  lang: ['languages', 'programming', 'skills'],
  language: ['languages', 'programming', 'skills'],
  languages: ['programming', 'skills'],
  coding: ['programming', 'skills', 'projects'],
  ai: ['ml', 'machine learning', 'deep learning', 'cnn', 'pytorch', 'research'],
  ml: ['ai', 'machine learning', 'deep learning', 'xgboost', 'scikit-learn'],
  job: ['experience', 'career', 'interests', 'opportunities'],
  jobs: ['experience', 'career', 'interests', 'opportunities'],
  work: ['experience', 'projects', 'career'],
  working: ['current', 'projects', 'interests', 'research'],
  intern: ['internship', 'career', 'interests', 'opportunities'],
  internship: ['experience', 'career', 'interests', 'opportunities'],
  hire: ['contact', 'interests', 'opportunities'],
  hiring: ['contact', 'interests', 'opportunities'],
  mail: ['email', 'contact'],
  reach: ['contact', 'email'],
  resume: ['cv', 'contact', 'profile'],
  cv: ['resume', 'contact', 'profile'],
  repo: ['github', 'projects'],
  repos: ['github', 'projects'],
  paper: ['publication', 'research', 'conference'],
  papers: ['publication', 'research', 'conference'],
  published: ['publication', 'research', 'conference'],
  award: ['awards', 'achievements', 'scholarship'],
  awards: ['achievements', 'scholarship'],
  game: ['rooftop rebels', 'opengl', 'freeglut', 'c++'],
  parkour: ['rooftop rebels', 'game'],
  mnist: ['handwritten', 'digit', 'recognition', 'cnn']
};

const FOLLOW_UP_SIGNALS = /\b(it|its|that|this|those|they|them|the\s+project|objective|goal|technologies|tech|stack|used|link|links|github|demo|accuracy|details|more)\b/i;

function buildKnowledgeBase(): KnowledgeEntry[] {
  const entries: KnowledgeEntry[] = [];

  entries.push({
    id: 'profile',
    title: profileData.title,
    type: 'profile',
    titleLower: profileData.title.toLowerCase(),
    keywords: profileData.keywords,
    text: `${profileData.summary}\n${profileData.facts.map((f) => `- ${f}`).join('\n')}`
  });

  entries.push({
    id: 'education',
    title: educationData.title,
    type: 'education',
    titleLower: educationData.title.toLowerCase(),
    keywords: educationData.keywords,
    text: `${educationData.summary}\n${educationData.facts.map((f) => `- ${f}`).join('\n')}`
  });

  entries.push({
    id: 'skills',
    title: skillsData.title,
    type: 'skills',
    titleLower: skillsData.title.toLowerCase(),
    keywords: skillsData.keywords,
    text: `${skillsData.summary}\n${skillsData.groups.map((g) => `- ${g.name}: ${g.items.join(', ')}`).join('\n')}`
  });

  // High-level projects overview entry for broad "tell me about his projects" queries
  entries.push({
    id: 'projects-overview',
    title: 'Portfolio Projects Overview',
    type: 'projects',
    titleLower: 'portfolio projects overview',
    keywords: ['projects', 'project', 'built', 'portfolio', 'builds', 'ai/ml projects', 'working on', 'currently'],
    text: `Choyon Dhor's curated projects include:\n${projectsData.items
      .map((p) => `- ${p.title} (${p.category}, ${p.status}): ${p.summary} Technologies: ${p.technologies.join(', ')}.`)
      .join('\n')}`
  });

  // Individual project entries for targeted retrieval
  for (const project of projectsData.items) {
    const linksText = project.links.length
      ? `\nLinks:\n${project.links.map((l) => `- ${l.label}: ${l.url}`).join('\n')}`
      : '';
    entries.push({
      id: `project-${project.id}`,
      title: project.title,
      type: 'project',
      titleLower: project.title.toLowerCase(),
      keywords: [...project.keywords, ...project.technologies.map((t) => t.toLowerCase()), project.category.toLowerCase()],
      text: `Project: ${project.title}\nCategory: ${project.category}\nStatus: ${project.status}\nSummary: ${project.summary}\nTechnologies: ${project.technologies.join(', ')}\nDetails:\n${project.details.map((d) => `- ${d}`).join('\n')}${linksText}`
    });
  }

  entries.push({
    id: 'experience',
    title: experienceData.title,
    type: 'experience',
    titleLower: experienceData.title.toLowerCase(),
    keywords: experienceData.keywords,
    text: `${experienceData.summary}\n${experienceData.roles
      .map((r) => `- ${r.title} at ${r.organization} (${r.period}, ${r.status}): ${r.summary}`)
      .join('\n')}`
  });

  entries.push({
    id: 'achievements',
    title: achievementsData.title,
    type: 'achievements',
    titleLower: achievementsData.title.toLowerCase(),
    keywords: achievementsData.keywords,
    text: `${achievementsData.summary}\n${achievementsData.facts.map((f) => `- ${f}`).join('\n')}`
  });

  entries.push({
    id: 'interests',
    title: interestsData.title,
    type: 'interests',
    titleLower: interestsData.title.toLowerCase(),
    keywords: interestsData.keywords,
    text: `${interestsData.summary}\n${interestsData.facts.map((f) => `- ${f}`).join('\n')}`
  });

  entries.push({
    id: 'contact',
    title: contactData.title,
    type: 'contact',
    titleLower: contactData.title.toLowerCase(),
    keywords: contactData.keywords,
    text: `${contactData.summary}\n${contactData.facts.map((f) => `- ${f}`).join('\n')}`
  });

  return entries;
}

const KNOWLEDGE_BASE: KnowledgeEntry[] = buildKnowledgeBase();

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/c\+\+/g, 'cplusplus')
    .replace(/[^a-z0-9\s./-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  const normalized = normalizeText(text);
  const rawTokens = normalized.split(' ').filter((token) => token.length > 1 && !STOP_WORDS.has(token));
  const expanded = new Set<string>(rawTokens);
  for (const token of rawTokens) {
    const mapped = token === 'cplusplus' ? ['c++', 'cpp'] : SYNONYMS[token];
    if (mapped) {
      for (const syn of mapped) expanded.add(syn);
    }
  }
  return Array.from(expanded);
}

function buildEffectiveQuery(message: string, history: ChatHistoryItem[]): string {
  const trimmed = message.trim();
  const lastUserMessage = [...history].reverse().find((h) => h.role === 'user')?.content;

  // Use ONLY the last user message (never assistant responses) to resolve pronoun follow-ups like "What tech did it use?"
  if (lastUserMessage && FOLLOW_UP_SIGNALS.test(trimmed) && trimmed.split(/\s+/).length <= 12) {
    return `${trimmed} ${lastUserMessage}`;
  }
  return trimmed;
}

function scoreEntry(entry: KnowledgeEntry, rawQueryLower: string, tokens: string[]): number {
  let score = 0;
  const normalizedTitle = normalizeText(entry.title);

  // Direct project/section title match
  if (entry.type === 'project' && rawQueryLower.includes(entry.titleLower)) {
    score += 14;
  } else if (normalizedTitle.length >= 4 && rawQueryLower.includes(normalizedTitle)) {
    score += 8;
  }

  // Category match
  if (rawQueryLower.includes(entry.type)) {
    score += 4;
  }

  // Keyword matching (exact phrase, exact token, partial)
  for (const kw of entry.keywords) {
    const kwNorm = normalizeText(kw);
    if (!kwNorm) continue;
    if (kwNorm.includes(' ') && rawQueryLower.includes(kwNorm)) {
      score += 6;
    } else if (tokens.includes(kwNorm) || (kw === 'c++' && tokens.includes('c++'))) {
      score += 3;
    } else if (kwNorm.length >= 4 && tokens.some((t) => t.length >= 4 && (kwNorm.startsWith(t) || t.startsWith(kwNorm)))) {
      score += 1.5;
    }
  }

  // Special boost for "who is choyon" / "about choyon"
  if (entry.id === 'profile' && /\b(who\s+is|about|introduce|background)\b/i.test(rawQueryLower)) {
    score += 5;
  }

  // Special boost for "projects" overview when visitor asks broadly about projects or AI/ML projects
  if (entry.id === 'projects-overview' && /\b(projects?|built|working\s+on)\b/i.test(rawQueryLower)) {
    score += 4;
  }

  return score;
}

export function retrieveKnowledge(
  message: string,
  history: ChatHistoryItem[] = [],
  threshold = RELEVANCE_THRESHOLD,
  maxEntries = MAX_RETRIEVED_ENTRIES
): RetrievalResult {
  const effectiveQuery = buildEffectiveQuery(message, history);
  const rawQueryLower = normalizeText(effectiveQuery);
  const tokens = tokenize(effectiveQuery);

  if (tokens.length === 0 && !/\b(choyon|who)\b/i.test(message)) {
    return { entries: [], sources: [], topScore: 0, sufficient: false };
  }

  const scored = KNOWLEDGE_BASE.map((entry) => ({
    entry,
    score: scoreEntry(entry, rawQueryLower, tokens)
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const topScore = scored[0]?.score ?? 0;
  if (topScore < threshold) {
    return { entries: [], sources: [], topScore, sufficient: false };
  }

  const selected = scored
    .filter((item) => item.score >= Math.max(threshold * 0.6, topScore * 0.35))
    .slice(0, maxEntries)
    .map((item) => item.entry);

  return {
    entries: selected,
    sources: selected.map(({ id, title, type }) => ({ id, title, type })),
    topScore,
    sufficient: selected.length > 0
  };
}

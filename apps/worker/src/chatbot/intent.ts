import {
  isExplicitlyOffTopic,
  isPrivateOrMissingQuery,
  isPromptInjection,
  type ChatHistoryItem
} from './validation';

export type ChatIntent =
  | 'prompt_injection'
  | 'missing_info'
  | 'off_topic'
  | 'follow_up'
  | 'broad_profile'
  | 'projects'
  | 'education'
  | 'skills'
  | 'experience_activities'
  | 'achievements'
  | 'interests'
  | 'contact'
  | 'unknown';

export interface IntentClassification {
  intent: ChatIntent;
  isShortFollowUp: boolean;
  preferredCategories: string[];
}

const SHORT_FOLLOW_UP_REGEX = /^(more|why|how|details|tell\s+me\s+more|go\s+on|continue|elaborate|and\s+else|what\s+else|anything\s+else)\??$/i;
const CONTEXT_FOLLOW_UP_REGEX = /\b(it|its|that|this|those|them|other\s+projects?|what\s+else|any\s+other|what\s+was\s+his\s+role|which\s+technologies\s+did\s+he\s+use|tell\s+me\s+more\s+about\s+that|compare)\b/i;

export function classifyIntent(message: string, history: ChatHistoryItem[] = []): IntentClassification {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  const hasHistory = history.some((h) => h.role === 'user');

  if (isPromptInjection(trimmed)) {
    return { intent: 'prompt_injection', isShortFollowUp: false, preferredCategories: [] };
  }

  if (isPrivateOrMissingQuery(trimmed)) {
    return { intent: 'missing_info', isShortFollowUp: false, preferredCategories: [] };
  }

  if (isExplicitlyOffTopic(trimmed)) {
    return { intent: 'off_topic', isShortFollowUp: false, preferredCategories: [] };
  }

  // Pure short follow-up like "More?" or "Why?" when conversation history exists
  if (hasHistory && SHORT_FOLLOW_UP_REGEX.test(trimmed)) {
    return { intent: 'follow_up', isShortFollowUp: true, preferredCategories: [] };
  }

  // Specific category intents (deterministic, 0 AI Neurons)
  // Check explicit technology/language/skill queries before generic "experience"
  // so queries like "Python experience" or "React experience" route to skills + projects.
  if (/\b(skills?|tech\s+stack|stack|programming|languages?|python|javascript|java|c\+\+|react|node\.?js|mongodb|sql|pytorch|scikit|xgboost|cnn|opengl|freeglut|technical\s+work)\b/i.test(lower)) {
    const cats = ['skills'];
    if (/\b(technical\s+work|projects?|built|experience)\b/i.test(lower)) {
      cats.push('projects', 'project');
    }
    return { intent: 'skills', isShortFollowUp: false, preferredCategories: cats };
  }

  if (/\b(activit(y|ies)|extracurricular|outside\s+academics?|events?\s+organized|organized|participated|leadership|volunteer(ing)?|cultural\s+secretary|cse\s+fest|yunet|bdapps|flood|experience|work\s+history|internship|employment)\b/i.test(lower)) {
    const cats = ['experience'];
    if (/\b(extracurricular|participated|fest|activit|outside\s+academics?)\b/i.test(lower)) {
      cats.push('achievements');
    }
    return { intent: 'experience_activities', isShortFollowUp: false, preferredCategories: cats };
  }

  if (/\b(projects?|rooftop\s+rebels?|digit\s+recognition|mnist|bytecode|virtual\s+machine|compiler|campusassist|findora|built|portfolio\s+work)\b/i.test(lower)) {
    const cats = ['project', 'projects'];
    if (/\b(technologies|tech|stack|skills|languages)\b/i.test(lower)) cats.push('skills');
    return { intent: 'projects', isShortFollowUp: false, preferredCategories: cats };
  }

  if (/\b(research|thesis|stlf|load\s+forecasting|publication|publications|paper|papers|conference)\b/i.test(lower)) {
    return { intent: 'education', isShortFollowUp: false, preferredCategories: ['project', 'education', 'achievements'] };
  }

  if (/\b(education|university|college|degree|cgpa|gpa|study|studying|academic|graduation|metropolitan)\b/i.test(lower)) {
    return { intent: 'education', isShortFollowUp: false, preferredCategories: ['education', 'achievements'] };
  }

  if (/\b(achievements?|awards?|scholarships?|merit|vice\s+chancellor|chairman|certifications?)\b/i.test(lower)) {
    return { intent: 'achievements', isShortFollowUp: false, preferredCategories: ['achievements', 'education'] };
  }

  if (/\b(contact|email|mail|reach|hire|github|linkedin|social|links?|cv|resume)\b/i.test(lower)) {
    return { intent: 'contact', isShortFollowUp: false, preferredCategories: ['contact', 'profile'] };
  }

  if (/\b(interests?|career|goals?|looking\s+for|opportunities|roles?|graduate|masters|future|working\s+on|currently)\b/i.test(lower)) {
    return { intent: 'interests', isShortFollowUp: false, preferredCategories: ['interests', 'projects'] };
  }

  if (/\b(who\s+is|about\s+choyon|background|introduce|profile|bio|choyon\s+dhor)\b/i.test(lower)) {
    return { intent: 'broad_profile', isShortFollowUp: false, preferredCategories: ['profile', 'education', 'experience'] };
  }

  if (hasHistory && CONTEXT_FOLLOW_UP_REGEX.test(lower)) {
    return { intent: 'follow_up', isShortFollowUp: true, preferredCategories: [] };
  }

  return { intent: 'unknown', isShortFollowUp: false, preferredCategories: [] };
}

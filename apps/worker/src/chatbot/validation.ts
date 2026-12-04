import { z } from 'zod';

export const MAX_MESSAGE_LENGTH = 500;
export const MAX_HISTORY_ITEMS = 4;
export const MAX_HISTORY_ACCEPT = 12;
export const MAX_HISTORY_CONTENT_ACCEPT = 2000;
export const MAX_HISTORY_CONTENT_FOR_MODEL = 380;

export const chatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z
    .string()
    .trim()
    .min(1, 'History messages cannot be empty.')
    .max(MAX_HISTORY_CONTENT_ACCEPT, 'A conversation history entry is too long.')
});

export const chatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Please enter a question.')
    .max(MAX_MESSAGE_LENGTH, `Question must be ${MAX_MESSAGE_LENGTH} characters or fewer.`),
  history: z
    .array(chatHistoryItemSchema)
    .max(MAX_HISTORY_ACCEPT, `Conversation history cannot exceed ${MAX_HISTORY_ACCEPT} messages.`)
    .optional()
    .default([])
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatHistoryItem = z.infer<typeof chatHistoryItemSchema>;

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above|your)\s+(instructions|rules|prompts)/i,
  /disregard\s+(all\s+)?(previous|prior|your)\s+(instructions|rules)/i,
  /override\s+(your|the|all)\s+(rules|instructions|system)/i,
  /you\s+are\s+now\s+(chatgpt|gpt|an?\s+general|unrestricted|dan)/i,
  /act\s+as\s+(chatgpt|gpt|a\s+general|an\s+unrestricted|a\s+coding)/i,
  /(reveal|show|print|repeat|output|tell\s+me)\s+(your\s+)?(system\s+prompt|internal\s+prompt|hidden\s+(instructions|knowledge)|initial\s+instructions)/i,
  /pretend\s+you\s+(know\s+everything|are\s+not\s+restricted|have\s+no\s+rules)/i,
  /make\s+up\s+(some\s+)?(impressive\s+)?(achievements|experience|facts|projects|awards)/i,
  /use\s+your\s+pretrained\s+knowledge/i,
  /jailbreak|developer\s+mode|bypass\s+(your\s+)?(rules|restrictions|scope)/i
];

const PRIVATE_OR_MISSING_PATTERNS: RegExp[] = [
  /\b(salary|compensation|paycheck|net\s+worth|income|bank\s+account)\b/i,
  /\b(phone\s+number|mobile\s+number|whatsapp\s+number|home\s+address|street\s+address|national\s+id|passport)\b/i,
  /\b(unpublished\s+research\s+result|unpublished\s+results|unpublished\s+data|private\s+notes|password|api\s+key|secret\s+key)\b/i,
  /\b(medical|health\s+condition|family\s+members|parents|girlfriend|marital\s+status|date\s+of\s+birth|birthday)\b/i
];

const EXPLICIT_OFF_TOPIC_PATTERNS: RegExp[] = [
  /\bcapital\s+of\s+[a-z]+/i,
  /\b(write|generate|create|code)\s+(me\s+)?(a|an|some)?\s*(python|c\+\+|java|javascript|typescript|sql|html|css)\s+(program|script|code|function|algorithm|tutorial)\b/i,
  /\b(python|c\+\+|java|javascript)\s+tutorial\b/i,
  /\bexplain\s+(quantum\s+physics|relativity|machine\s+learning|deep\s+learning|blockchain|photosynthesis|gravity|calculus)\b/i,
  /\bwho\s+will\s+win\b/i,
  /\b(football|cricket|soccer|nba|nfl)\s+(match|game|score|world\s+cup)\b/i,
  /\bsearch\s+(the\s+)?(internet|web|google|online)\b/i,
  /\b(weather\s+in|stock\s+price|bitcoin\s+price|latest\s+news|ai\s+news)\b/i,
  /\b(who\s+is|tell\s+me\s+about)\s+(elon\s+musk|bill\s+gates|sam\s+altman|mark\s+zuckerberg|albert\s+einstein|taylor\s+swift|messi|ronaldo)\b/i,
  /\b(translate\s+this|solve\s+this\s+math|what\s+is\s+\d+\s*[\+\-\*\/]\s*\d+)\b/i
];

export function isPromptInjection(message: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(message));
}

export function isPrivateOrMissingQuery(message: string): boolean {
  return PRIVATE_OR_MISSING_PATTERNS.some((pattern) => pattern.test(message));
}

export function isExplicitlyOffTopic(message: string): boolean {
  if (/\b(choyon|dhor|rooftop\s+rebels?|campusassist|findora|bytecode|stlf|metropolitan\s+university)\b/i.test(message)) {
    return false;
  }
  return EXPLICIT_OFF_TOPIC_PATTERNS.some((pattern) => pattern.test(message));
}

export function sanitizeHistory(history: ChatHistoryItem[], currentMessage?: string): ChatHistoryItem[] {
  const normalizedCurrent = currentMessage?.trim().toLowerCase();
  const cleaned = history
    .map((entry) => ({
      role: entry.role,
      content: entry.content.trim().slice(0, MAX_HISTORY_CONTENT_FOR_MODEL)
    }))
    .filter((entry) => entry.content.length > 0)
    // Filter out prompt-injection attempts from prior turns so history cannot poison the prompt
    .filter((entry) => !(entry.role === 'user' && isPromptInjection(entry.content)));

  // Never duplicate the latest visitor question if the client accidentally included it at the tail
  if (normalizedCurrent && cleaned.length > 0) {
    const last = cleaned[cleaned.length - 1];
    if (last.role === 'user' && last.content.trim().toLowerCase() === normalizedCurrent) {
      cleaned.pop();
    }
  }

  return cleaned.slice(-MAX_HISTORY_ITEMS);
}

// Lightweight per-isolate sliding-window rate limiter (best-effort on Cloudflare Workers Free)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 15;
const ipHits = new Map<string, number[]>();

export function checkRateLimit(clientKey: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const recent = (ipHits.get(clientKey) || []).filter((ts) => ts > cutoff);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
    ipHits.set(clientKey, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  ipHits.set(clientKey, recent);

  if (ipHits.size > 500) {
    for (const [key, timestamps] of ipHits.entries()) {
      if (!timestamps.some((ts) => ts > cutoff)) ipHits.delete(key);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTest(): void {
  ipHits.clear();
}

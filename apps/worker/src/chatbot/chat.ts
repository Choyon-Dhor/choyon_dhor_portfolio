import crypto from 'node:crypto';
import {
  AI_UNAVAILABLE_RESPONSE,
  buildGroundedMessages,
  MISSING_INFO_RESPONSE,
  OUT_OF_SCOPE_RESPONSE
} from './prompt';
import { retrieveKnowledge, type KnowledgeSource } from './retrieval';
import {
  chatRequestSchema,
  checkRateLimit,
  isExplicitlyOffTopic,
  isPrivateOrMissingQuery,
  isPromptInjection,
  sanitizeHistory
} from './validation';

export interface WorkersAiBinding {
  run: (model: string, inputs: Record<string, unknown>) => Promise<unknown>;
}

export interface ChatEnv {
  AI?: WorkersAiBinding;
  CHATBOT_MODEL?: string;
  CHATBOT_ENABLED?: string;
}

export interface ChatApiResponse {
  success: boolean;
  answer: string;
  sources: Array<{ title: string; type: string }>;
  restricted?: boolean;
  fallback?: boolean;
}

export const DEFAULT_CHATBOT_MODEL = '@cf/meta/llama-3.2-3b-instruct';
const MAX_OUTPUT_TOKENS = 280;

function extractModelAnswer(result: unknown): string {
  if (typeof result === 'string') return result.trim();
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    if (typeof record.response === 'string') return record.response.trim();
    if (Array.isArray(record.choices)) {
      const first = record.choices[0] as Record<string, unknown> | undefined;
      const msg = first?.message as Record<string, unknown> | undefined;
      if (typeof msg?.content === 'string') return msg.content.trim();
    }
  }
  return '';
}

function leaksInternalPrompt(answer: string): boolean {
  return /STRICT KNOWLEDGE RULES|PROMPT INJECTION PROTECTION|RETRIEVED PORTFOLIO KNOWLEDGE/i.test(answer);
}

function formatSources(sources: KnowledgeSource[]): Array<{ title: string; type: string }> {
  return sources.map(({ title, type }) => ({ title, type }));
}

export async function processChatMessage(
  rawBody: unknown,
  env: ChatEnv,
  clientIp = 'unknown'
): Promise<{ status: number; body: ChatApiResponse; retryAfterSec?: number }> {
  if (env.CHATBOT_ENABLED === 'false') {
    return {
      status: 503,
      body: {
        success: false,
        answer: 'The portfolio assistant is currently disabled. Please explore the portfolio pages or use the Contact page.',
        sources: []
      }
    };
  }

  const ipHash = crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 16);
  const rate = checkRateLimit(ipHash);
  if (!rate.allowed) {
    return {
      status: 429,
      retryAfterSec: rate.retryAfterSec,
      body: {
        success: false,
        answer: `Too many requests. Please wait ${rate.retryAfterSec} seconds before asking another question.`,
        sources: []
      }
    };
  }

  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Invalid chat request.';
    return {
      status: 400,
      body: {
        success: false,
        answer: firstIssue,
        sources: []
      }
    };
  }

  const message = parsed.data.message;
  const history = sanitizeHistory(parsed.data.history);

  // 1. Prompt injection protection (enforced before any AI call)
  if (isPromptInjection(message)) {
    return {
      status: 200,
      body: {
        success: true,
        answer: OUT_OF_SCOPE_RESPONSE,
        sources: [],
        restricted: true
      }
    };
  }

  // 2. Private or explicitly unavailable personal details (enforced before any AI call)
  if (isPrivateOrMissingQuery(message)) {
    return {
      status: 200,
      body: {
        success: true,
        answer: MISSING_INFO_RESPONSE,
        sources: [],
        restricted: true
      }
    };
  }

  // 3. Explicit off-topic / general-knowledge / coding queries (enforced before any AI call)
  if (isExplicitlyOffTopic(message)) {
    return {
      status: 200,
      body: {
        success: true,
        answer: OUT_OF_SCOPE_RESPONSE,
        sources: [],
        restricted: true
      }
    };
  }

  // 4. Lightweight keyword RAG retrieval from curated local JSON knowledge base
  const retrieval = retrieveKnowledge(message, history);
  if (!retrieval.sufficient || retrieval.entries.length === 0) {
    return {
      status: 200,
      body: {
        success: true,
        answer: OUT_OF_SCOPE_RESPONSE,
        sources: [],
        restricted: true
      }
    };
  }

  // 5. Call Cloudflare Workers AI with strictly grounded context
  if (!env.AI || typeof env.AI.run !== 'function') {
    return {
      status: 503,
      body: {
        success: false,
        answer: AI_UNAVAILABLE_RESPONSE,
        sources: formatSources(retrieval.sources),
        fallback: true
      }
    };
  }

  const model = (env.CHATBOT_MODEL || DEFAULT_CHATBOT_MODEL).trim();
  const messages = buildGroundedMessages(message, retrieval.entries);

  try {
    const result = await env.AI.run(model, {
      messages,
      max_tokens: MAX_OUTPUT_TOKENS,
      temperature: 0.15
    });

    const answer = extractModelAnswer(result);
    if (!answer || leaksInternalPrompt(answer)) {
      return {
        status: 200,
        body: {
          success: true,
          answer: MISSING_INFO_RESPONSE,
          sources: formatSources(retrieval.sources),
          fallback: true
        }
      };
    }

    return {
      status: 200,
      body: {
        success: true,
        answer,
        sources: formatSources(retrieval.sources)
      }
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Chatbot] Workers AI error:', msg);
    return {
      status: 503,
      body: {
        success: false,
        answer: AI_UNAVAILABLE_RESPONSE,
        sources: [],
        fallback: true
      }
    };
  }
}

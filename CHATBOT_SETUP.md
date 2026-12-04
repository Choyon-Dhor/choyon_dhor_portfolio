# Personal AI Portfolio Assistant — Setup & Maintenance Guide

This document explains how Choyon Dhor's **Personal AI Portfolio Assistant** works, how to maintain its curated JSON knowledge base, how to test it locally, and how to deploy or disable it without affecting the rest of the portfolio.

---

## 1. Architecture Overview

```
Visitor Browser (Cloudflare Pages: choyon-dhor-portfolio.pages.dev)
  │
  └── ChatbotWidget (apps/client/src/components/chatbot/)
        │  POST /api/chat  { message, history }
        ▼
Cloudflare Worker (apps/worker/src/index.ts — handled BEFORE MongoApiObject)
  ├── 1. Payload size check (<= 16 KB) & Zod validation (<= 500 chars, <= 12 history turns accepted, last 4 trimmed for LLM)
  ├── 2. Per-isolate sliding-window rate limiter (15 req / 60 s per hashed IP)
  ├── 3. Deterministic Intent Classifier (apps/worker/src/chatbot/intent.ts — 0 AI Neurons)
  │        └── Blocks prompt injections, private/missing-info queries, and explicit off-topic requests
  ├── 4. Per-isolate Single-Turn TTL Cache (5 min, max 50 entries — 0 AI Neurons on repeated clicks)
  ├── 5. Context-Aware Multi-Entry Keyword RAG Retrieval (apps/worker/src/chatbot/retrieval.ts)
  │        └── Searches 8 local JSON files in apps/worker/src/chatbot/knowledge/
  │        └── Resolves follow-ups & synonyms; threshold gate (score < 3.5 -> fixed fallback, 0 AI Neurons)
  └── 6. Cloudflare Workers AI (env.AI.run(model, { messages, max_tokens: 280, temperature: 0.15 }))
           └── Strict System Prompt + compact recent history (<= 4 turns) + top 1–3 retrieved knowledge entries
```

- **Zero external paid APIs** (no OpenAI, Gemini, Anthropic, or vector DBs).
- **Zero database queries** on `/api/chat` (MongoDB Atlas and `MongoApiObject` remain completely untouched; visitor chats are not stored in MongoDB).

---

## 2. Knowledge Base Structure

All facts live in 8 easy-to-edit JSON files inside `apps/worker/src/chatbot/knowledge/`:

| File | Purpose |
|---|---|
| `profile.json` | Name, role positioning, location, portfolio & social links |
| `education.json` | Degree, university, CGPA, expected graduation, undergraduate thesis overview |
| `skills.json` | Grouped hands-on stack separated from currently-learning technologies |
| `projects.json` | Individual project entries (ROOFTOP REBELS, Digit Recognition CNN, Bytecode VM, Compiler, CampusAssist, STLF Research, Findora) |
| `experience.json` | University leadership, campus coordination, and volunteering |
| `achievements.json` | Verified academic recognition, scholarships, conference presentation |
| `interests.json` | Target early-career roles, technical interests, graduate study horizon |
| `contact.json` | Public email, GitHub, LinkedIn, portfolio contact URL |

---

## 3. How to Add a New Project

1. Open `apps/worker/src/chatbot/knowledge/projects.json`.
2. Add a new object inside `"items"`:
   ```json
   {
     "id": "my-new-project",
     "title": "My New Project",
     "category": "AI / ML",
     "status": "Live",
     "keywords": ["my new project", "keyword1", "keyword2"],
     "summary": "1–2 sentence factual summary of what you built.",
     "technologies": ["Python", "React"],
     "details": [
       "Objective: ...",
       "Key feature: ..."
     ],
     "links": [
       { "label": "GitHub Repository", "url": "https://github.com/Choyon-Dhor/..." }
     ]
   }
   ```
3. Run `npm run test -w apps/worker`, then redeploy the Worker (`npm run deploy:worker`).

---

## 4. How to Update Skills

1. Open `apps/worker/src/chatbot/knowledge/skills.json`.
2. Update the `"groups"` array (keep verified hands-on skills separate from `"Currently Learning & Exploring"`), and add any new technology keywords to `"keywords"`.
3. Redeploy the Worker (`npm run deploy:worker`).

---

## 5. How to Update Academic Information

1. Open `apps/worker/src/chatbot/knowledge/education.json` (and `achievements.json` if adding a verified scholarship/award).
2. Update degree status, CGPA, or graduation year only once officially confirmed.
3. Redeploy the Worker (`npm run deploy:worker`).

---

## 6. How to Change the AI Model

The model is configurable via `apps/worker/wrangler.jsonc` without rewriting code:

```jsonc
"vars": {
  "CHATBOT_MODEL": "@cf/meta/llama-3.2-3b-instruct"
}
```

- **Current default**: `@cf/meta/llama-3.2-3b-instruct` (lightweight instruction-following model; ~4,625 Neurons / 1M input tokens, ~30,475 Neurons / 1M output tokens).
- To switch models (e.g., to `@cf/meta/llama-3.1-8b-instruct-fast`), update `CHATBOT_MODEL` in `apps/worker/wrangler.jsonc` and run `npm run deploy:worker`.

---

## 7. Cloudflare Workers AI Binding Configuration

In `apps/worker/wrangler.jsonc`:
```jsonc
{
  "ai": {
    "binding": "AI"
  }
}
```
No API key or secret is required—Cloudflare binds `env.AI` automatically when you deploy the Worker.

---

## 8. Running Locally

1. Start the Worker (note: Workers AI runs remotely on Cloudflare even during local dev, so ensure you are logged in with `npx wrangler login`):
   ```powershell
   npm run dev:worker
   ```
2. Start the React frontend (`apps/client/.env` pointing `VITE_API_URL=http://localhost:8787/api`):
   ```powershell
   npm run dev -w apps/client
   ```
3. Click the floating **Ask AI** button in the bottom-right corner to test live responses.

---

## 9. Testing the Chatbot

Run the automated test suite (covers personal Q&A, project & follow-up RAG retrieval, private/missing info blocking, off-topic rejection, prompt injection defense, validation, rate limiting, and quota-exhaustion fallback):

```powershell
npm run test -w apps/worker
npm run typecheck
```

---

## 10. Deploying the Updated Worker

```powershell
npm run deploy:worker
```

---

## 11. Deploying the Updated Frontend (Cloudflare Pages)

```powershell
$env:VITE_API_URL = "https://choyon-nexus-api.choyondhorshuvo.workers.dev/api"
npm run build -w apps/client
npx wrangler pages deploy apps/client/dist --project-name choyon-dhor-portfolio --branch main
```

---

## 12. Monitoring AI Usage & Free-Tier Limits

- **Cloudflare Workers AI Free Allocation**: **10,000 Neurons/day** (resets daily at `00:00 UTC`, no credit card required). On the Free plan, exceeding 10,000 Neurons returns an error instead of billing, and the chatbot displays a friendly temporary-unavailability message.
- **Monitor usage**: Cloudflare Dashboard → **AI → Workers AI → Usage** (and **Workers & Pages → choyon-nexus-api → Logs**).
- **Rate Limiting Note**: The Worker includes a lightweight per-isolate sliding-window throttle (15 requests / 60 seconds per hashed IP). Because Workers run across multiple edge isolates without a global KV/DO counter, this throttle is best-effort per isolate rather than globally strict—avoiding extra Durable Object/KV cost while still stopping single-client bursts.

---

## 13. Troubleshooting

- **Assistant returns "temporarily busy"**: Daily 10,000 free Neurons may be exhausted (resets 00:00 UTC) or `ai` binding is missing in `wrangler.jsonc`. Check `npx wrangler tail` inside `apps/worker`.
- **CORS error in browser**: Verify `CLIENT_URL` in `apps/worker/wrangler.jsonc` matches your exact `.pages.dev` origin.
- **Chatbot doesn't know about a new project**: Add it to `apps/worker/src/chatbot/knowledge/projects.json` with clear `"keywords"` and redeploy the Worker.

---

## 14. How to Disable the Chatbot Safely

You can disable the chatbot without touching any other portfolio feature:
- **Backend kill-switch**: Set `"CHATBOT_ENABLED": "false"` in `apps/worker/wrangler.jsonc` and run `npm run deploy:worker`.
- **Frontend kill-switch**: Set `VITE_CHATBOT_ENABLED=false` in Cloudflare Pages environment variables and redeploy Pages (hides the floating button completely).

---

## 15. Facts Included & Items Requiring Your Confirmation

### Verified Facts Currently Included
- Name, location (Sylhet, Bangladesh), final-year B.Sc. CSE at Metropolitan University, CGPA 3.99/4.00, expected graduation **December 2026**.
- Verified hands-on skills and currently-learning topics from your portfolio.
- Featured projects: **ROOFTOP REBELS** (2.5D cyberpunk rooftop parkour game with Anik Dey using C++, OpenGL, FreeGLUT, full gameplay controls, live demo `https://rooftop-rebel-web.vercel.app/`, GitHub `https://github.com/Choyon-Dhor/Rooftop-Rebel`), Handwritten Digit Recognition CNN (99.06% MNIST, PyTorch, Gradio, Hugging Face Space), Custom Bytecode Virtual Machine, Compiler Construction Engine (Flex/Bison/C, Team Lead), CampusAssist, Context-Aware STLF Undergraduate Research (**1 published conference paper**, details to be added soon), Findora.
- Leadership & volunteering: Cultural Secretary (MU CSE Society, MU CSE Fest 2025, 70+ volunteers, 3,000+ participants), Campus Coordinator (YUNet), bdapps Campus Ambassador, Flood Response Volunteering.

### Items Marked to Be Added Later
1. **Published Conference Paper Details**: Currently notes 1 published conference paper without inventing title/venue/DOI; add full details once published on the portfolio page.
2. **Certifications**: Notes that certifications will be added later; add specific verified titles to `achievements.json` when ready.

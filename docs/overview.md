# Amberox · full feature and reference notes

The short version is in the [README](../README.md). This page keeps the detail: every feature, screenshots, tests per suite, Lighthouse scores, the API and all environment variables.

## Features

Each feature started as a **"How might we…?"** question. The answer is how it is shown on screen.

| How might we… | Feature | Where |
| --- | --- | --- |
| …make starting feel like talking, not filling a form? | **Chat concierge** (Groq, about 1 s per reply) understands "next Friday", "50k", "1.5 lakh" and "9am to 6pm". The **brief card fills itself**, changed fields flash, a ring counts the 4 required fields, and quick-reply chips suggest the next answer. The form stays editable. | `ConversationPanel.tsx`, `BriefCard.tsx`, `useConcierge.ts`, `server/src/agents/concierge.ts` |
| …let anyone try it instantly, even with no AI quota left? | **Watch a recorded run** replays a real, unedited live run with its original timing (0 AI calls) and is clearly labelled. A rate-limit error offers the same button. | `server/src/lib/recordedRun.ts`, `GET /api/plan/example`, `ErrorState.tsx` |
| …show the agents arguing without a wall of logs? | **Agent messages in the chat**: one colour per agent, a ✕ Rejected or ✓ Approved stamp, typing dots while an agent works, and a live trio status strip. | `AgentMessages.tsx`, `AgentTrio.tsx`, `TrioLoop.tsx` |
| …see the plan's structure **grow over time**? | **Task graph** (React Flow) rebuilt from the event stream: brief → Mastermind → steps (with real dependencies) → review → fixes → final plan. The final node waits from the start so the graph is always connected. Long chains snake across rows, and a **replay scrubber** (1×/2×/4×) re-grows it. | `GraphStage.tsx`, `TaskGraph.tsx`, `client/src/lib/graph.ts`, `GraphReplay.tsx` |
| …let people trust a plan an AI made? | **5 check chips** and a **Verified ✓** badge that appears only when every code check passes, plus count-up stats (issues caught, fixed, time taken). | `PlanView.tsx`, `VerifiedBadge.tsx`, `CountUp.tsx` |
| …make overspending impossible to miss? | **Budget meter** (allocated vs total), an SVG **donut**, a table with % and **per-guest cost**, and a code safety net that never ships an overspent plan. | `BudgetTab.tsx`, `BudgetMeter.tsx`, `DonutChart.tsx`, `orchestrator.ts → fitBudget` |
| …make clashing timings visible at a glance? | **Day timeline** with blocks sized by duration, plus a table view. | `ScheduleTab.tsx` |
| …make forgotten items unlikely? | **Tickable checklist** grouped by due window, with a progress bar. Ticks are saved locally. | `ChecklistTab.tsx` |
| …show the value of the critic? | **Audit trail**: what was caught, by a code validator or the AI review, and how it was fixed, plus risks and mitigations. | `AuditTrail.tsx`, `RisksPanel.tsx` |
| …make it work on a phone? | One screen on desktop (no page scroll). On mobile, a **Chat / Live / Plan** tab bar switches automatically as the run progresses, and the brief opens as a bottom sheet. | `App.tsx`, `MobileChrome.tsx` |
| …take the plan anywhere? | **Copy**, **Print / PDF**, **.ics** download (RFC 5545), **Save** to "My plans" on this device, and optional **Email me this plan** (n8n). | `PlanView.tsx`, `lib/ics.ts`, `lib/plans.ts` (localStorage), `server/src/routes/email.ts` |

### Screenshots

| Chat fills the brief | Agents at work: rejection → fix, graph growing |
| --- | --- |
| ![Chat conversation on the left; the brief card on the right filled with College tech fest, 8 Jan 2027, 200 guests, ₹50,000, Chennai, 09:00–18:00](screenshots/1-chat-brief.jpg) | ![Live stage: Devil's Advocate rejected the checklist, a red send-back edge leads to a Fix checklist node while Workhorse revises it](screenshots/2-agents-live.jpg) |
| **Verified plan** | **Task graph (snake layout)** |
| ![Verified plan with five passing check chips, stats and the schedule timeline](screenshots/3-verified-plan.jpg) | ![Completed task graph across rows: brief, Mastermind, three steps, review, fix, final plan](screenshots/6-graph.jpg) |
| **Budget** | **Audit trail** |
| ![Budget meter, donut chart and per-guest table](screenshots/4-budget.jpg) | ![Audit trail listing the issues caught by validators and how each was fixed](screenshots/5-audit-trail.jpg) |

<p align="center"><img src="screenshots/7-mobile.jpg" alt="Three phone screens: the chat, the live task graph and the verified plan, with the Chat / Live / Plan tab bar" width="720" /></p>

## Testing

**69 automated tests** (33 server, 36 client) run on every push in [CI](../.github/workflows/ci.yml): lint → typecheck → test → build for both apps.

| Suite | What it proves |
| --- | --- |
| `server/tests/validators.test.ts` (5) | Exact rupee gap when over budget, zero or negative lines, overlapping / out-of-window / unsorted slots, per-guest sanity (a warning when unavoidable), graph cycles, unknown refs and parallel levels, checklist essentials and past due dates |
| `server/tests/input.test.ts` (3) | Empty body, negative budget, guest range, past date, length limits, bad times, unknown fields, **prompt-injection text stays inside the data block** |
| `server/tests/agents.test.ts` (5) | JSON parsing (fenced), **retry exactly once** then a friendly error, **Gemini → Groq fallback on 429** plus one visible wait, revision loop **fixes and verifies**, **stops after 2 rounds** and then the **budget safety net** fits the plan |
| `server/tests/api.test.ts` (2) | `/health`, **400** field errors, CORS allow/deny, helmet header, graceful email 503, **recorded example uses 0 AI calls**, concierge drops invalid fields and strips fake tags, **429 rate limit** |
| `client/src/lib/graph.test.ts` | The graph grows from events and **stays connected at every replay position** (including 2 revision rounds, self-dependencies, unknown ids and cycles) |
| `client/src/lib/sse.test.ts`, `ics.test.ts` | SSE frame parser (split chunks, heartbeats) and the `.ics` format |
| `server/tests/quality.test.ts` | Readiness score and its deductions, all four stress scenarios, the stress-test API (validation, 0 AI calls when nothing fails), the run receipt |
| `server/tests/rulePlanner.test.ts` | The no-AI fallback passes all 5 checks for every event kind, including outdoor events |
| `client/src/lib/form.test.ts` | Form validation mirrors the server schema (every field rule), the round trip to the API input, what the concierge is allowed to see |
| `client/src/lib/features.test.ts` | Run sheet now / next and "running late" shifts, WhatsApp lists per person, what-if diffs |
| `client/src/a11y.test.tsx` | axe-core WCAG 2.1 AA on the landing screen, brief errors and **every plan tab** (incl. Stress test and Day-of), with a negative control |
| `scripts/benchmark.mjs` (manual) | Single AI vs trio on 6 real briefs, graded by the same code checks: [benchmark.md](benchmark.md) |

Manual and live checks are logged in [PROMPTS.md §4–5](../PROMPTS.md#4-iteration-log): prompt injection, Tamil input, a ₹1,000 budget for 200 guests, 5,000 guests, nonsense input, an event in 2 days, 6 parallel runs, a Groq-only run, and chat injection. Puppeteer confirmed no page scroll at 1440×900, 390×844 and 360×740, with 0 console errors.

## Efficiency

| Lighthouse (production build) | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
| Desktop | **100** | **100** | **100** | **100** |
| Mobile (simulated 4G, 4× CPU) | **99** | **100** | **100** | **100** |

- **Right-sized models**: Flash to think, Flash-Lite to draft, Groq for chat. Low thinking level, and a JSON schema in every request so retries are rare: `server/src/lib/llm.ts`.
- **No wasted calls**:
  - Independent steps run in parallel.
  - The AI risk review runs once; later rounds are checked by code only.
  - A client disconnect aborts the run.
  - Identical requests within 15 minutes replay from cache: `server/src/agents/orchestrator.ts`, `server/src/lib/cache.ts`.
- **0-quota demo**: the recorded real run is served from a 14 KB fixture.
- **Small, fast client**: the main JS is about 98 kB gzip; React Flow is lazy-loaded; charts are hand-written SVG; decorative glows animate only `transform` (no blur filters), so mobile blocking time is 20 ms.

## Tech stack

<p>
  <img alt="React" src="https://img.shields.io/badge/React_19-20232a?style=for-the-badge&logo=react&logoColor=61dafb" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite_8-646cff?style=for-the-badge&logo=vite&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS_4-0f172a?style=for-the-badge&logo=tailwindcss&logoColor=38bdf8" />
  <img alt="React Flow" src="https://img.shields.io/badge/React_Flow-ff0072?style=for-the-badge&logo=react&logoColor=white" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js_22-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
  <img alt="Express" src="https://img.shields.io/badge/Express_5-000000?style=for-the-badge&logo=express&logoColor=white" />
  <img alt="Zod" src="https://img.shields.io/badge/Zod_4-3e67b1?style=for-the-badge&logo=zod&logoColor=white" />
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google_Gemini-8e75b2?style=for-the-badge&logo=googlegemini&logoColor=white" />
  <img alt="Groq" src="https://img.shields.io/badge/Groq_gpt--oss-f55036?style=for-the-badge" />
  <img alt="Google Cloud Run" src="https://img.shields.io/badge/Cloud_Run_ready-4285f4?style=for-the-badge&logo=googlecloud&logoColor=white" />
  <img alt="Vitest" src="https://img.shields.io/badge/Vitest-6e9f18?style=for-the-badge&logo=vitest&logoColor=white" />
  <img alt="ESLint" src="https://img.shields.io/badge/ESLint-4b32c3?style=for-the-badge&logo=eslint&logoColor=white" />
  <img alt="Prettier" src="https://img.shields.io/badge/Prettier-1a2b34?style=for-the-badge&logo=prettier&logoColor=f7b93e" />
  <img alt="GitHub Actions" src="https://img.shields.io/badge/GitHub_Actions-2088ff?style=for-the-badge&logo=githubactions&logoColor=white" />
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" />
  <img alt="n8n" src="https://img.shields.io/badge/n8n_(optional)-ea4b71?style=for-the-badge&logo=n8n&logoColor=white" />
</p>

Server runtime dependencies: `express`, `@google/genai`, `zod`, `helmet`, `cors`, `express-rate-limit`. Groq is called with plain `fetch`, so it adds no SDK.

## API

| Method & path | Purpose | Limits |
| --- | --- | --- |
| `GET /health` (also `/api/health`) | Liveness for uptime checks | global 300 / 15 min |
| `GET /api/config` | `{ emailEnabled, chatEnabled, model, exampleInput }` | global |
| `POST /api/intake` | Concierge turn: `{ messages, brief }` → `{ reply, brief, missing, ready, suggestions, changed }` | 40 / 10 min, 24 KB |
| `POST /api/plan` | Validated brief → **Server-Sent Events** stream of the agent run | 12 / 10 min, 8 KB |
| `GET /api/plan/example` | Replays the recorded real run (0 AI calls) | 60 / 10 min |
| `POST /api/email-plan` | Optional: forwards the plan to n8n (Gmail + Calendar) | 5 / 15 min |

## Environment variables

| Variable | Where | Required | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | server | ✅ | Gemini API key (server-side only) |
| `FRONTEND_URL` | server | – | Extra allowed CORS origin(s) for local dev; production is same-origin so CORS is not needed |
| `GROQ_API_KEY` | server | – | Enables the fast Groq concierge and the last-resort fallback (without it, chat uses Gemini) |
| `GROQ_MODELS` | server | – | Default `openai/gpt-oss-120b,openai/gpt-oss-20b` (first = concierge) |
| `GEMINI_MODEL` / `GEMINI_WORKER_MODEL` | server | – | Defaults `gemini-3.5-flash` / `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODELS` | server | – | Chain tried on 429 (default `gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.1-flash-lite`) |
| `N8N_WEBHOOK_URL`, `N8N_SECRET` | server | – | Optional "Email me this plan" (hidden in the UI when not set) |
| `PORT` | server | – | Local dev only (default 8080) |
| `VITE_API_URL` | client | – | Only for local dev (`http://localhost:8080`); in production the API is same-origin |

Templates: `server/.env.example`, `client/.env.example`.

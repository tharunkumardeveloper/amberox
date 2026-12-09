# Amberox: Implementation Notes

## 1. Problem statement

> "The Agent Trio (AI Event Planner). Organising an event, whether it's a college fest, workshop
> or birthday party, means deciding the schedule, splitting a limited budget and keeping track of
> many small tasks. Doing this by hand takes time, and problems like overspending, clashing
> timings or forgotten items often show up too late. A single AI can draft a plan quickly, but it
> may not catch its own mistakes. Your challenge is to build and deploy an AI Event Planner web app
> where the user enters the event type, date, budget and number of guests, and three AI agents
> work as a team to create a schedule, budget split and checklist:
> - Mastermind: breaks the task into steps and assigns them
> - Workhorse: completes each step
> - Devil's Advocate: checks for mistakes and risks, and sends work back to be fixed
>
> The goal is a plan that is practical, checked and ready to use."

**In three lines**

- **User:** students, clubs and families organising a fest, workshop or party on a fixed budget.
- **Pain:** planning by hand is slow, and overspending, clashing timings and forgotten tasks are
  discovered too late; a single AI draft cannot be trusted to catch its own mistakes.
- **Goal:** three cooperating agents produce a schedule, budget split and checklist that
  deterministic code has verified, and the user can watch them work.

## 2. Approach and key design decisions

| Decision | Why |
| --- | --- |
| **Deterministic validators decide "Verified", not the model.** | An LLM grading its own work is the exact weakness the brief calls out. Budget sums, overlaps, time windows, per-guest ranges, essential tasks and graph cycles are checked in TypeScript, so the badge means something. |
| **Mastermind outputs a real dependency graph** (`id`, `dependsOn`, `output`). | The graph is validated (Kahn's algorithm), drives execution order (independent steps run in parallel) and is what the UI draws. |
| **Devil's Advocate = code first, AI second.** | Round 0: 5 validators + one Gemini review for soft risks (weather backup, buffers, vendor confirmation). Later rounds re-check with code only, so fixes are verified without extra calls. |
| **Bounded loop (max 2 revision rounds).** | Prevents runaway cost; unresolved issues stay visible in the audit trail and the badge is withheld. |
| **Server-Sent Events over a POST stream.** | One request, live updates, streams natively from a Vercel Function (Node runtime) with a heartbeat; no WebSocket infrastructure. |
| **Graph = pure function of the event log.** | `buildGraph(events, upTo)` on the client means the graph grows live and can be **replayed** step by step with a scrubber, with no extra server state. |
| **Per-role models + fallback chain.** | Flash for reasoning (Mastermind, Devil's Advocate), Flash-Lite for item filling (Workhorse). Each model has its own free-tier quota (5 req/min), so this is faster and survives 429s. |
| **Schema twice.** | JSON Schema in the Gemini request (`responseJsonSchema`), zod validation after; one retry with the exact error; then a friendly message. |
| **No database for the graph.** | The graph lives in memory during a run and is stored inside the saved plan (localStorage) when the user saves. |
| **No sign-in at all.** | Saved plans live on the device (localStorage). Firebase was dropped because its setup required billing; this also means no personal data is stored server-side. |
| **Chat-first intake, but the model only proposes.** | People describe events in sentences ("next Friday, 200 people, 50k"). A Groq concierge (~1 s per reply) extracts fields; the server re-validates every field with the same zod schema as the form (`sanitizeBrief`), so the chat can never put an invalid or injected value into the brief. The brief card stays editable. |
| **Groq as the last link of the model chain.** | Gemini Flash → Flash-Lite → 3.1 Flash-Lite → Groq gpt-oss-120b → gpt-oss-20b. Every switch is announced on the timeline; if all are rate-limited the trio waits once (the provider's own retry delay) and says so. |
| **Recorded real run for demos.** | "Watch a recorded run" replays an unedited live run (`server/src/fixtures/example-run.json`) with its original pacing. Judges always see the full loop, at 0 AI quota. |
| **Code safety net for the budget.** | If Workhorse is still over budget after 2 rounds (seen with small models), code trims reserve lines, then scales proportionally, and logs it in the audit trail. A plan never ships overspent. |
| **One screen on desktop, tab bar on mobile.** | No page scroll at 1440×900: chat on the left, a stage on the right that switches idle → live → plan. On phones a Chat / Live / Plan tab bar switches automatically as the run progresses. |

## 3. Tech stack and why

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React 19 + Vite 8 + TypeScript + Tailwind CSS 4 | Fast builds, small bundles, typed components, utility CSS with a CSS-first theme. Deploys on Vercel as a static SPA. |
| Graph | `@xyflow/react` (React Flow) | Accessible, zoomable node graph with custom nodes; lazy-loaded. |
| Charts | Hand-written SVG | A donut and bars do not justify a chart library; keeps the bundle small. |
| Backend | Node 22 + Express 5 + TypeScript, run as a Vercel Function | Small, well-known, easy SSE; the same app runs locally (`index.ts`) and on Vercel (`vercel.ts`). |
| AI | Gemini (`@google/genai`), `gemini-3.5-flash` + `gemini-3.5-flash-lite` | Google service required by the brief; `gemini-2.5-flash` is closed to new keys, so the current Flash is used (configurable). |
| Chat + fallback | Groq `openai/gpt-oss-120b` / `20b` (OpenAI-compatible API via `fetch`, `json_schema` output) | ~1 s replies make the concierge feel like a chat; separate quota backs up Gemini. No SDK needed. |
| Validation | zod 4 | One schema for runtime validation, TypeScript types and the JSON Schema sent to Gemini. |
| Saved plans | Browser localStorage | Free, instant, private to the device, no account needed. |
| Security | helmet, cors, express-rate-limit | Standard, minimal hardening. |
| Testing | Vitest + supertest | Fast, TypeScript-native. |
| Optional | n8n (Gmail + Google Calendar) | "Email me this plan" without putting agent logic in n8n. |

## 4. Folder structure

```
amberox/
├─ .github/workflows/ci.yml      # lint + typecheck + tests + build (server and client)
├─ assets/logo.png               # compressed logo (README)
├─ client/                       # React SPA → Vercel (Root Directory = client)
│  ├─ public/                    # favicon + emblem
│  ├─ src/
│  │  ├─ components/             # ConversationPanel, BriefCard, AgentMessages, LiveStage, GraphStage,
│  │  │                          # TaskGraph, GraphReplay, AgentTrio, TrioLoop, MobileChrome, PlanView,
│  │  │                          # ScheduleTab, BudgetTab, ChecklistTab, AuditTrail, RisksPanel…
│  │  ├─ hooks/                  # usePlanRun (SSE run state), useConcierge (chat), useReplay,
│  │  │                          # useMediaQuery, useCountUp, useAuth, usePrefersReducedMotion
│  │  ├─ lib/                    # api, sse parser, graph builder, brief, ics, planText, plans
│  │  └─ types.ts                # mirror of the server contract
│  └─ vercel.json                # SPA rewrite + security headers
├─ api/index.js                 # Vercel Function: re-exports the compiled Express app
├─ server/                       # Express API (local: index.ts · Vercel: vercel.ts)
│  ├─ src/
│  │  ├─ agents/                 # mastermind, workhorse, devilsAdvocate, orchestrator (the loop), concierge
│  │  ├─ prompts/                # one system prompt per agent + user-turn builders
│  │  ├─ validators/             # graph, budget, schedule, perGuest, checklist (+ index)
│  │  ├─ schemas/                # zod: event input, intake (chat), agent outputs
│  │  ├─ routes/                 # plan (SSE + recorded example), intake (chat), email (n8n)
│  │  ├─ fixtures/               # example-run.json: a recorded real run (14 KB)
│  │  ├─ lib/                    # llm (Gemini + Groq + fallback), agentJson (parse + retry), sse,
│  │  │                          # cache, recordedRun, time, format
│  │  ├─ app.ts / config.ts / index.ts / types.ts
│  └─ tests/                     # 15 Vitest tests
├─ n8n/send-plan.json            # optional workflow export
├─ vercel.json · .vercelignore · package.json (root build)
├─ Dockerfile · cloudbuild.yaml · .dockerignore   # Google Cloud Run (one container: client + API)
└─ README.md · implementation.md · PROMPTS.md · SECURITY.md
```

## 5. Feature-by-feature notes

1. **Chat concierge + brief card** (`ConversationPanel.tsx`, `brief/BriefCard.tsx`, `useConcierge.ts`,
   `server/src/agents/concierge.ts`): the user describes the event in their own words; each turn
   goes to `POST /api/intake`, Groq returns a reply, proposed field updates and up to 3 quick-reply
   chips; the server keeps only fields that pass the event schema and reports what is missing. The
   brief card shows event type (≤ 80), date (≥ today), budget (INR > 0), guests (1–5000) and
   optional city, times and notes (≤ 300); fields changed by the chat flash, a ring counts the 4
   required fields, and every field stays directly editable. "Watch a recorded run" replays a
   real run of a college tech fest (200 guests, ₹50,000) with 0 AI calls.
2. **Agent trio** (`server/src/agents/*`): see section 6.
3. **Live agent stream** (`AgentMessages`, `TrioBar`, `LiveStage`, `GraphStage`, `TaskGraph`,
   `GraphReplay`): SSE events appear as agent messages in the chat (`role="log"`,
   `aria-live="polite"`) with ✕ Rejected / ✓ Approved stamps and typing dots; the trio bar, pinned above the stage on every screen, shows
   each agent's state and latest action; the React Flow graph grows as Mastermind's steps, Workhorse's drafts, Devil's
   Advocate's reviews and the fixes arrive. A "Final plan" node waits from the first event, so the
   graph is connected at every moment (tested at every replay position); long chains snake across
   rows so wrap edges drop straight down. After the run the scrubber replays the growth.
4. **Final plan** (`plan/PlanView` + tabs): Schedule (day timeline + table), Budget (meter, SVG donut,
   table with per-guest cost), Checklist (grouped by due window, tickable, persisted locally),
   Stress test, Day-of, Audit trail (caught → fixed, by validator or AI review), Graph. "Verified ✓" only when all 5
   deterministic checks pass. Actions: copy, print / save PDF (print stylesheet), download
   `.ics`, save, email (if configured).
5. **Save plans** (`client/src/lib/plans.ts`): "My plans" on this device (localStorage, newest
   first, capped at 20), a native `<dialog>` to reopen or delete. No account needed.
6. **Optional email** (`server/src/routes/email.ts`, `n8n/send-plan.json`): the server forwards a
   zod-stripped plan to an n8n webhook with a secret header; n8n sends it via Gmail and adds the
   event to Google Calendar. Returns a friendly 503/502 if n8n is missing or down.

7. **Readiness score + run receipt** (`validators/readiness.ts`, `agents/finalize.ts`): 100 minus
   fixed weights: failed check 20, unresolved issue 8, warning 3, open high risk 6, open medium
   risk 2, event in under 3 days 5. Risks the trio already fixed do not count. 85+ is "Ready to
   use", 60+ "Nearly ready". The receipt counts AI calls and tokens (from each model's usage
   metadata), time, issues caught and revision rounds.
8. **Safety + contingency checks** (`validators/checklist.ts`, `validators/budget.ts`): 100+
   guests need first aid and crowd management; an outdoor brief (lawn, beach, garden, open-air…)
   needs a rain backup; the budget must keep a reserve of at least 5% (error) and ideally 8%
   (warning), counting contingency lines plus unallocated money. The budget safety net never
   trims the reserve below 5%.
9. **Stress test** (`validators/stress.ts`, `agents/stressTest.ts`, `POST /api/stress-test`):
   four shocks checked in code: biggest non-reserve vendor rebooked at +20%, +20% guests' food,
   rain (outdoor without a rain task), first session 45 min late vs the end time. One AI call
   (fast tier) writes fixes only for the shocks that fail; template fixes if the model is down.
   Rate limit 20 / 10 min, 64 kB body, same plan schema as email.
10. **What-if re-plan** (`plan/WhatIfPanel.tsx`, `lib/planDiff.ts`): budget −30…+30% and guests
    −30…+50% re-run the whole trio; `ReplanDiff` shows added / removed / changed lines.
11. **Event-day run sheet** (`plan/RunSheetTab.tsx`, `lib/runSheet.ts`): on the event day a live
    clock drives now / next; before it a slider rehearses the day. "Running 15 min late" shifts
    the remaining slots and re-checks the end time in code.
12. **Assign + WhatsApp** (`ChecklistTab.tsx`, `lib/whatsapp.ts`): give each task an owner, then
    open a `wa.me` link per person with their task list (nothing is sent by the server).
13. **Layout**: desktop keeps the trio bar pinned at the top; once the plan is ready the chat
    folds to a rail and the plan uses two columns (summary + actions left, tabs right, tab bar
    above the fold at 1366×768). Phones get the trio bar, three views and a brief sheet.

## 6. Agent loop and data flow

```
Browser ──POST /api/plan (zod-validated)──► Express
                                            │ cache hit? → replay stored events (SSE)
                                            ▼
  ┌──────────── Mastermind (Flash) ─────────────┐
  │ steps[] with dependsOn + output, constraints │  ← zod + graph validator (retry once)
  └──────────────────────┬──────────────────────┘
                         ▼  topological levels (parallel inside a level)
  ┌──────────── Workhorse (Flash-Lite) ─────────┐
  │ schedule[] / budget[] / checklist[] per step │  ← zod, deterministic merge
  └──────────────────────┬──────────────────────┘
                         ▼
  ┌──────────── Devil's Advocate ───────────────┐
  │ 1. validators: graph, budget, schedule,      │
  │    perGuest, checklist (code)                │
  │ 2. round 0 only: Gemini soft-risk review     │
  │ failing sections → precise feedback          │
  └───────┬─────────────────────────────┬───────┘
          │ pass, or round = 2          │ fail (round < 2)
          ▼                             ▼
   PlanResult + audit           Workhorse revises each failing
   verified = all checks pass   section (parallel) → back to review
```

**Concierge (before the run):** `POST /api/intake {messages ≤ 16, brief}` → zod → Groq
(`tier: 'chat'`, falls back to Gemini) → `{reply, updates, suggestions}` → `sanitizeBrief`
(field-by-field zod) → `{reply, brief, missing, ready, suggestions, changed}`.

**Model chain:** every call names a tier (`reasoning`, `fast`, `chat`); the client tries that
tier's model, then the fallback chain, on 429/unavailable, then waits once. `GET
/api/plan/example` replays the recorded fixture through the same SSE format, so the UI cannot tell
the difference except for the `recorded: true` flag it labels.

Every step emits a typed `StreamEvent` (`server/src/types.ts`): `run_started`,
`agent_thinking`, `graph_created`, `step_started`, `step_completed`, `review_completed`,
`revision_started`, `revision_completed`, `run_completed` / `run_failed`. The client keeps the
ordered list; the timeline, agent statuses and graph are all derived from it.

## 7. Validators (`server/src/validators/`)

| Check | Rules | Severity |
| --- | --- | --- |
| `graph.ts` | unique ids, no self/unknown references, no cycles (Kahn), returns order + parallel levels | error |
| `budget.ts` | ≥ 1 line, every amount > 0, sum ≤ total with the **exact gap** in the message; duplicate categories and < 50 % used are warnings | error / warning |
| `schedule.ts` | ≥ 1 slot, end > start (same day), inside the event window (user's or 06:00–23:59), chronological, no overlaps | error |
| `perGuest.ts` | food ₹40–₹3,000 per guest, venue ≤ ₹2,500 per guest; if the whole budget per guest is too small, a warning with advice instead of an impossible demand | error / warning |
| `checklist.ts` | covers venue, food, invitations/registration + type-specific essentials (speakers & AV for workshops; permissions & volunteers for fests; decorations for parties); no task due before today | error |

## 8. Edge cases handled

Empty / negative / past / too long / unknown fields (zod, 400 with field errors) · prompt
injection (delimiters stripped, data block, DATA rule, schema, code validators) · tiny budget
(warning, not an impossible loop) · huge guest counts · non-English input · nonsense event type
(assumption stated) · event in 1–2 days (no task due in the past) · invalid model JSON (retry
once, friendly error) · Gemini 429 (fallback model, visible wait) · client disconnect (run
aborted, no wasted calls) · identical request (15-minute cache replay) · n8n down (graceful
error) · localStorage full or corrupted (ignored, app still works) · all Gemini models
rate-limited (Groq fallback, then one visible wait; quota errors offer the recorded run) · budget
still over after 2 rounds (code safety net) · chat sets a past date or 99,999 guests (field
dropped, user told) · chat injection (refused, brief unchanged). Details and results:
`PROMPTS.md` §4–5.

## 9. Run locally

Prerequisites: Node ≥ 20.19 (22 LTS recommended), a Gemini API key from Google AI Studio.

```bash
# 1. API
cd server
cp .env.example .env        # set GEMINI_API_KEY (+ optional GROQ_API_KEY)
npm install
npm run dev                 # http://localhost:8080  (GET /health)
npm test                    # 15 tests (client: 13 more)
npm run lint

# 2. Web app (new terminal)
cd client
cp .env.example .env        # VITE_API_URL=http://localhost:8080
npm install
npm run dev                 # http://localhost:5173
```

## 10. Deploy on Vercel

Live at **https://amberox.vercel.app**: one Vercel project serves the SPA and the API on the same
origin.

- `vercel.json`: `installCommand` installs `server/` and `client/`; `buildCommand` (root
  `package.json`) compiles the server with `tsc` and builds the client with Vite; output
  `client/dist`; `/api/*` and `/health` rewrite to the function; everything else falls back to
  `index.html`; security headers; `api/index.js` gets `maxDuration: 300`.
- `api/index.js` re-exports `server/dist/vercel.js`, which builds the Express app once per
  instance (Fluid Compute reuses it across requests). SSE streams on the Node runtime without
  buffering (verified on production: events arrive progressively).
- `.vercelignore` excludes `.env*`, `node_modules`, `dist` and scratch files from CLI uploads.

Steps:

1. `npx vercel login`, then `npx vercel link --project amberox` (or import the repo in the
   dashboard with Root Directory = repo root).
2. Environment (Production): `GEMINI_API_KEY`, `GROQ_API_KEY` (recommended), optional
   `N8N_WEBHOOK_URL`, `N8N_SECRET`.
3. `npx vercel deploy --prod`, then open `/health` → `{"status":"ok"}` and `/api/config`.
4. Optional: connect the GitHub repo in Vercel so every push to `main` deploys.
5. Recommended: in Google Cloud console restrict the Gemini key to the Generative Language API.

Note: rate limits and the replay cache are in-memory, so they apply per function instance. That is
fine for a demo; a shared store (e.g. Redis) would make them global.

**Google Cloud Run (config included, not the live deploy)**

The `Dockerfile` builds both apps and runs one container where Express serves the API and, via
`STATIC_DIR`, the built client with an SPA fallback (tested in `server/tests/api.test.ts`).

1. One-time: `gcloud artifacts repositories create amberox --repository-format=docker --location=asia-south1`
   and store `GEMINI_API_KEY` / `GROQ_API_KEY` in Secret Manager.
2. `gcloud builds submit --config cloudbuild.yaml` builds, pushes and deploys the service
   (port 8080, 300 s timeout, secrets mounted with `--set-secrets`).

**n8n (optional)**: import `n8n/send-plan.json`, create a *Header Auth* credential named
`X-Amberox-Secret` with your secret, connect Gmail and Google Calendar OAuth credentials,
activate, and set `N8N_WEBHOOK_URL` (production webhook URL) and `N8N_SECRET` in Vercel.

## 11. Assumptions

- Currency is INR and times are local to the event (IST used for "today").
- An event happens on a single day; multi-day events are planned as their main day.
- Default event window is 06:00–23:59 when no start/end time is given.
- Per-guest plausibility ranges (food ₹40–₹3,000, venue ≤ ₹2,500) are sensible defaults for India.
- The free Gemini tier (5 requests/min per model) is enough for a demo; a run uses about 5–7 calls,
  the concierge uses Groq (1 call per message), and the recorded run uses none.
- The concierge replies in English even when the user writes in another language.

## 12. Future improvements

- Multi-day events and vendor quotes from real marketplaces.
- Let the user edit a section and ask Devil's Advocate to re-check only that part.
- Share links for saved plans (read-only), team checklists with assignees.
- Streaming partial items token-by-token; persistent cache (e.g. Redis) across instances.
- Localised output (Hindi, Tamil…) in addition to understanding non-English input.

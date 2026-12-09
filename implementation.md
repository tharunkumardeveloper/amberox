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
| **Server-Sent Events over a POST stream.** | One request, live updates, works through Render's proxy with a heartbeat; no WebSocket infrastructure. |
| **Graph = pure function of the event log.** | `buildGraph(events, upTo)` on the client means the graph grows live and can be **replayed** step by step with a scrubber, with no extra server state. |
| **Per-role models + fallback chain.** | Flash for reasoning (Mastermind, Devil's Advocate), Flash-Lite for item filling (Workhorse). Each model has its own free-tier quota (5 req/min), so this is faster and survives 429s. |
| **Schema twice.** | JSON Schema in the Gemini request (`responseJsonSchema`), zod validation after; one retry with the exact error; then a friendly message. |
| **No database for the graph.** | The graph lives in memory during a run and is stored inside the Firestore plan document when the user saves. |
| **App works fully without sign-in.** | Firebase is lazy-loaded only when the user clicks Sign in / Save / My plans. |

## 3. Tech stack and why

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React 19 + Vite 8 + TypeScript + Tailwind CSS 4 | Fast builds, small bundles, typed components, utility CSS with a CSS-first theme. Deploys on Vercel as a static SPA. |
| Graph | `@xyflow/react` (React Flow) | Accessible, zoomable node graph with custom nodes; lazy-loaded. |
| Charts | Hand-written SVG | A donut and bars do not justify a chart library; keeps the bundle small. |
| Backend | Node 22 + Express 5 + TypeScript | Small, well-known, easy SSE; deploys on Render free tier. |
| AI | Gemini (`@google/genai`), `gemini-3.5-flash` + `gemini-3.5-flash-lite` | Google service required by the brief; `gemini-2.5-flash` is closed to new keys, so the current Flash is used (configurable). |
| Validation | zod 4 | One schema for runtime validation, TypeScript types and the JSON Schema sent to Gemini. |
| Auth + storage | Firebase Authentication (Google) + Cloud Firestore | Free, no backend code for saving, security enforced by rules. |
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
│  │  ├─ components/             # UI (EventForm, AgentTrio, AgentTimeline, TaskGraph, GraphReplay,
│  │  │                          #     PlanView, ScheduleTab, BudgetTab, ChecklistTab, AuditTrail…)
│  │  ├─ hooks/                  # usePlanRun (SSE run state), useReplay, useAuth, usePrefersReducedMotion
│  │  ├─ lib/                    # api, sse parser, graph builder, ics, planText, firebase, plans, format
│  │  └─ types.ts                # mirror of the server contract
│  └─ vercel.json                # SPA rewrite + security headers
├─ server/                       # Express API → Render
│  ├─ src/
│  │  ├─ agents/                 # mastermind, workhorse, devilsAdvocate, orchestrator (the loop)
│  │  ├─ prompts/                # one system prompt per agent + user-turn builders
│  │  ├─ validators/             # graph, budget, schedule, perGuest, checklist (+ index)
│  │  ├─ schemas/                # zod: event input, agent outputs
│  │  ├─ routes/                 # plan (SSE), email (n8n)
│  │  ├─ lib/                    # llm (Gemini + fallback), agentJson (parse + retry), sse, cache, time
│  │  ├─ app.ts / config.ts / index.ts / types.ts
│  └─ tests/                     # 15 Vitest tests
├─ n8n/send-plan.json            # optional workflow export
├─ firestore.rules · firebase.json · render.yaml
└─ README.md · implementation.md · PROMPTS.md · SECURITY.md
```

## 5. Feature-by-feature notes

1. **Event form** (`client/src/components/EventForm.tsx`): event type (≤ 80), date (≥ today),
   budget (INR > 0), guests (1–5000); optional city, start/end time, notes (≤ 300). Client-side
   checks mirror the server zod schema (`server/src/schemas/input.ts`); server field errors are
   mapped back onto the inputs. "Try an example" preloads a college tech fest (200 guests, ₹50,000).
2. **Agent trio** (`server/src/agents/*`): see section 6.
3. **Live agent stream** (`AgentTrio`, `AgentTimeline`, `TaskGraph`, `GraphReplay`): every SSE
   event becomes a timeline row (`role="log"`, `aria-live="polite"`); agent cards pulse while
   thinking; the React Flow graph grows as Mastermind's steps, Workhorse's drafts, Devil's
   Advocate's reviews and the fixes arrive; after the run the scrubber replays the growth.
4. **Final plan** (`PlanView` + tabs): Schedule (day timeline + table), Budget (meter, SVG donut,
   table with per-guest cost), Checklist (grouped by due window, tickable, persisted locally),
   Audit trail (caught → fixed, by validator or AI review). "Verified ✓" only when all 5
   deterministic checks pass. Actions: copy, print / save PDF (print stylesheet), download
   `.ics`, save, email (if configured).
5. **Save plans** (`client/src/lib/firebase.ts`, `client/src/lib/plans.ts`, `firestore.rules`):
   Google sign-in, plans stored at `users/{uid}/plans/{planId}`, "My plans" dialog to reopen or
   delete. Optional: the app is fully usable signed out.
6. **Optional email** (`server/src/routes/email.ts`, `n8n/send-plan.json`): the server forwards a
   zod-stripped plan to an n8n webhook with a secret header; n8n sends it via Gmail and adds the
   event to Google Calendar. Returns a friendly 503/502 if n8n is missing or down.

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
error) · Firebase not configured (save UI disabled, app still works). Details and results:
`PROMPTS.md` §4–5.

## 9. Run locally

Prerequisites: Node ≥ 20.19 (22 LTS recommended), a Gemini API key from Google AI Studio.

```bash
# 1. API
cd server
cp .env.example .env        # set GEMINI_API_KEY
npm install
npm run dev                 # http://localhost:8080  (GET /health)
npm test                    # 15 tests
npm run lint

# 2. Web app (new terminal)
cd client
cp .env.example .env        # VITE_API_URL=http://localhost:8080 (+ optional VITE_FIREBASE_*)
npm install
npm run dev                 # http://localhost:5173
```

## 10. Deploy (GitHub → Render and Vercel)

**API on Render**

1. Push the repo to GitHub (branch `main`).
2. Render → New → **Blueprint** → pick the repo (uses `render.yaml`), or New → Web Service with
   Root Directory `server`, Build `npm ci && npm run build`, Start `npm start`, Health check
   path `/health`, Node 22.
3. Environment: `GEMINI_API_KEY`, `FRONTEND_URL` (your Vercel URL, e.g.
   `https://amberox.vercel.app`), optional `N8N_WEBHOOK_URL`, `N8N_SECRET`.
4. Deploy and open `https://<service>.onrender.com/health` → `{"status":"ok"}`.
5. Optional: point an uptime pinger (e.g. UptimeRobot) at `/health` every 10 minutes so the free
   instance stays warm.

**Web app on Vercel**

1. Vercel → Add New → Project → import the repo.
2. **Root Directory: `client`**, Framework: Vite (auto), Build `npm run build`, Output `dist`.
3. Environment: `VITE_API_URL=https://<service>.onrender.com`, and the six `VITE_FIREBASE_*`
   values from Firebase console → Project settings → Your apps → Web app.
4. Deploy. Then set Render's `FRONTEND_URL` to the final Vercel URL (comma-separate several).

**Firebase**

1. Firebase console → add project (or reuse the Google Cloud project) → Build →
   Authentication → Sign-in method → enable **Google**.
2. Authentication → Settings → Authorized domains → add your Vercel domain.
3. Build → Firestore Database → Create (production mode) → Rules → paste `firestore.rules` →
   Publish (or `firebase deploy --only firestore:rules`).

**n8n (optional)**: import `n8n/send-plan.json`, create a *Header Auth* credential named
`X-Amberox-Secret` with your secret, connect Gmail and Google Calendar OAuth credentials,
activate, and set `N8N_WEBHOOK_URL` (production webhook URL) and `N8N_SECRET` on Render.

## 11. Assumptions

- Currency is INR and times are local to the event (IST used for "today").
- An event happens on a single day; multi-day events are planned as their main day.
- Default event window is 06:00–23:59 when no start/end time is given.
- Per-guest plausibility ranges (food ₹40–₹3,000, venue ≤ ₹2,500) are sensible defaults for India.
- The free Gemini tier (5 requests/min per model) is enough for a demo; a run uses about 5–7 calls.

## 12. Future improvements

- Multi-day events and vendor quotes from real marketplaces.
- Let the user edit a section and ask Devil's Advocate to re-check only that part.
- Share links for saved plans (read-only), team checklists with assignees.
- Streaming partial items token-by-token; persistent cache (e.g. Firestore) across instances.
- Localised output (Hindi, Tamil…) in addition to understanding non-English input.

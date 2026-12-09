<p align="center">
  <img src="assets/logo.png" alt="Amberox logo: an amber gem beside the word AMBEROX" width="460" />
</p>

<p align="center"><b>Amberox is an AI event planner where three agents plan, build and argue until the plan is safe to use, and you watch them do it.</b></p>

<p align="center">
  <a href="https://amberox.vercel.app"><b>▶ LIVE DEMO</b></a> ·
  <a href="https://amberox-api.onrender.com/health">API health</a> ·
  <a href="implementation.md">Implementation notes</a> ·
  <a href="PROMPTS.md">Prompts &amp; iteration log</a> ·
  <a href="SECURITY.md">Security</a>
</p>

> **Live demo:** _placeholder until deployment_: `https://amberox.vercel.app` (web) ·
> `https://amberox-api.onrender.com` (API). The free Render instance may take ~30 s to wake up on
> the first request.

---

## Contents

[Problem](#problem-statement) · [Solution](#solution-overview) · [How the trio works](#how-the-agent-trio-works) ·
[Features](#features) · [Requirement map](#requirement--feature--file) · [Google services](#google-services) ·
[Security](#security) · [Accessibility](#accessibility) · [Testing](#testing) · [Efficiency](#efficiency) ·
[Tech stack](#tech-stack) · [Run locally](#run-locally) · [Environment variables](#environment-variables) ·
[Deployment](#deployment) · [Master prompt](#master-prompt-used)

## Problem statement

> "The Agent Trio (AI Event Planner). Organising an event, whether it's a college fest, workshop or
> birthday party, means deciding the schedule, splitting a limited budget and keeping track of many
> small tasks. Doing this by hand takes time, and problems like overspending, clashing timings or
> forgotten items often show up too late. A single AI can draft a plan quickly, but it may not catch
> its own mistakes. Your challenge is to build and deploy an AI Event Planner web app where the user
> enters the event type, date, budget and number of guests, and three AI agents work as a team to
> create a schedule, budget split and checklist:
> - Mastermind: breaks the task into steps and assigns them
> - Workhorse: completes each step
> - Devil's Advocate: checks for mistakes and risks, and sends work back to be fixed
>
> The goal is a plan that is practical, checked and ready to use."

## Solution overview

You type an event (type, date, budget in ₹, guests; optionally city, hours, notes). Three Gemini
agents then work as a team while you watch:

- **Mastermind** breaks the job into a **dependency graph** of steps and constraints.
- **Workhorse** executes the steps in dependency order (independent steps in parallel) and drafts
  the **schedule**, **budget split** and **checklist**.
- **Devil's Advocate** first runs **five deterministic validators in code** (graph, budget,
  schedule, per-guest costs, checklist essentials), then asks Gemini for softer risks (weather
  backup, buffers, vendor confirmations). Anything that fails goes back to Workhorse with
  **precise feedback** (e.g. "₹2,000 over the ₹50,000 budget"). At most **2 revision rounds**.

The result has a **"Verified ✓" badge only if every code check passes**, plus an audit trail of
what was caught and how it was fixed.

## How the Agent Trio works

```
            ┌──────────────────────── your event brief (zod-validated) ───────────────────────┐
            ▼                                                                                  │
   ┌─────────────────┐   steps[] + dependsOn + constraints   ┌──────────────────────────────┐  │
   │   MASTERMIND    │ ────────────────────────────────────► │ graph validator (no cycles,  │  │
   │ gemini-3.5-flash│ ◄──── retry once with exact error ─── │ valid refs, all 3 outputs)   │  │
   └─────────────────┘                                       └──────────────┬───────────────┘  │
                                                                            │ topological levels
                                                                            ▼                  │
   ┌─────────────────────────────────────────────────────────────────────────────────────┐   │
   │ WORKHORSE (gemini-3.5-flash-lite) runs each level in parallel → schedule · budget ·  │   │
   │ checklist (zod-validated, merged deterministically)                                  │   │
   └──────────────────────────────────────────┬──────────────────────────────────────────┘   │
                                              ▼                                               │
   ┌─────────────────────────────────────────────────────────────────────────────────────┐   │
   │ DEVIL'S ADVOCATE                                                                    │   │
   │  1. code: graph · budget (exact gap) · schedule (overlap/window/order) ·            │   │
   │           per-guest (food/venue) · checklist (essentials, no past due dates)         │   │
   │  2. round 0 only: Gemini soft-risk review (blocking risks → sent back)               │   │
   └───────────────┬───────────────────────────────────────────────┬─────────────────────┘   │
                   │ all checks pass, or 2 rounds used             │ failures (round < 2)    │
                   ▼                                               ▼                         │
     Final plan + audit trail                     Workhorse fixes each failing section ──────┘
     "Verified ✓" only if all 5 checks pass       (in parallel) → re-checked by code

   Every step is streamed to the browser as Server-Sent Events → live timeline + growing graph.
```

## Features

Each feature started from a **"How might we…?"** question; the answer is how it is visualised.

| How might we… | Feature | Where |
| --- | --- | --- |
| …make starting effortless? | Event form with inline validation, character counters and a **Try an example** button (College tech fest, 200 guests, ₹50,000). | `client/src/components/EventForm.tsx`, `client/src/lib/example.ts` |
| …let people trust a plan an AI made? | **Agent trio cards** with live status, **5 check chips**, and a **Verified ✓** badge shown only when every deterministic check passes. | `AgentTrio.tsx`, `ChecksStrip.tsx`, `VerifiedBadge.tsx` |
| …show agents arguing without a wall of logs? | **Live agent stream** (SSE): one colour per agent, rejections in rose ✕, fixes in green ✓, `aria-live`. | `AgentTimeline.tsx`, `client/src/hooks/usePlanRun.ts`, `server/src/routes/plan.ts` |
| …see the plan's structure **grow over time**? | **Task graph** (React Flow) built from the event stream: brief → Mastermind → steps (with dependencies) → review rounds → fixes → final plan. A **replay scrubber** (play, 1×/2×/4×, live) re-grows it step by step. | `TaskGraph.tsx`, `GraphReplay.tsx`, `client/src/lib/graph.ts`, `client/src/hooks/useReplay.ts` |
| …make overspending impossible to miss? | **Budget meter** (allocated vs total, rose overflow), **SVG donut**, table with % and **per-guest cost**. | `BudgetTab.tsx`, `BudgetMeter.tsx`, `DonutChart.tsx` |
| …make clashing timings visible at a glance? | **Day timeline** of the schedule (blocks sized by duration) + table view. | `ScheduleTab.tsx` |
| …make forgotten items unlikely? | **Tickable checklist** grouped by due window (4+ weeks … event day), progress bar, saved locally. | `ChecklistTab.tsx` |
| …show the value of the critic? | **Audit trail**: caught → fixed, by code validator or AI review, plus risks & mitigations. | `AuditTrail.tsx`, `RisksPanel.tsx` |
| …take the plan anywhere? | **Copy**, **Print / Save PDF** (print stylesheet), **Download .ics** (RFC 5545), **Save** to Firestore with Google sign-in, **My plans**, optional **Email me this plan** (n8n). | `PlanView.tsx`, `client/src/lib/ics.ts`, `client/src/lib/planText.ts`, `client/src/lib/plans.ts`, `SavedPlansDialog.tsx`, `server/src/routes/email.ts` |

### Screenshots

| Brief | Agents at work (graph growing) |
| --- | --- |
| ![Event brief form with the Try an example button](docs/screenshots/1-brief.jpg) | ![Mission control: agent cards, live stream with a rejection, task graph with fix nodes](docs/screenshots/2-agents-live.jpg) |
| **Verified plan** | **Audit trail** |
| ![Verified plan with five passing checks, stats and schedule timeline](docs/screenshots/3-verified-plan.jpg) | ![Audit trail cards showing issues caught and fixed](docs/screenshots/5-audit-trail.jpg) |
| **Budget** | **Graph replay (parallel steps)** |
| ![Budget meter, donut chart and per-guest table](docs/screenshots/4-budget.jpg) | ![Task graph replayed mid-run with two parallel steps](docs/screenshots/6-graph-replay.jpg) |

<p align="center"><img src="docs/screenshots/7-mobile.jpg" alt="Amberox on a phone-sized screen" width="260" /></p>

## Requirement → feature → file

| Requirement (problem statement / brief) | Feature | File(s) |
| --- | --- | --- |
| User enters event type, date, budget, guests | Validated event form (+ city, times, notes) | `client/src/components/EventForm.tsx`, `server/src/schemas/input.ts` |
| Three AI agents work as a team | Orchestrated agent loop | `server/src/agents/orchestrator.ts` |
| **Mastermind** breaks the task into steps and assigns them | Dependency graph `{id, title, dependsOn, assignedTo, output}` + constraints | `server/src/agents/mastermind.ts`, `server/src/prompts/mastermind.ts` |
| **Workhorse** completes each step | Topological execution, parallel per level; revisions | `server/src/agents/workhorse.ts`, `server/src/prompts/workhorse.ts` |
| **Devil's Advocate** checks mistakes and risks, sends work back | 5 code validators + AI risk review, precise feedback, max 2 rounds | `server/src/agents/devilsAdvocate.ts`, `server/src/validators/*`, `server/src/prompts/devilsAdvocate.ts` |
| Schedule | Day timeline + table | `client/src/components/ScheduleTab.tsx`, `server/src/validators/schedule.ts` |
| Budget split | Meter, donut, per-guest table | `client/src/components/BudgetTab.tsx`, `server/src/validators/budget.ts`, `perGuest.ts` |
| Checklist | Grouped, tickable checklist | `client/src/components/ChecklistTab.tsx`, `server/src/validators/checklist.ts` |
| Catch overspending | Budget validator with exact gap | `server/src/validators/budget.ts` |
| Catch clashing timings | Overlap + window + order validator | `server/src/validators/schedule.ts` |
| Catch forgotten items | Essentials per event type + due-date feasibility | `server/src/validators/checklist.ts` |
| "A single AI may not catch its own mistakes" | Verification by code, not by the model; Verified badge rule | `server/src/validators/index.ts`, `client/src/components/VerifiedBadge.tsx` |
| Practical, checked, ready to use | Audit trail, copy / print / .ics / save | `AuditTrail.tsx`, `PlanView.tsx`, `client/src/lib/ics.ts` |
| Live agent stream + flow diagram | SSE timeline + React Flow graph with replay | `server/src/lib/sse.ts`, `AgentTimeline.tsx`, `TaskGraph.tsx`, `GraphReplay.tsx` |
| Save plans (optional sign-in) | Firebase Auth + Firestore, owner-only rules | `client/src/lib/firebase.ts`, `client/src/lib/plans.ts`, `firestore.rules` |
| Retry once on Gemini failure, friendly error | `callAgentJson` retry + `friendlyError` + error card | `server/src/lib/agentJson.ts`, `server/src/routes/plan.ts`, `client/src/components/ErrorState.tsx` |
| Deploy | Vercel (client) + Render (API, `/health`) | `client/vercel.json`, `render.yaml`, `server/src/app.ts` |

## Google services

| Service | Role in Amberox | File(s) |
| --- | --- | --- |
| **Gemini API** (`gemini-3.5-flash`, `gemini-3.5-flash-lite` via `@google/genai`) | Powers all three agents in JSON mode with a response schema; Flash for Mastermind and Devil's Advocate, Flash-Lite for Workhorse; automatic model fallback on rate limits. | `server/src/lib/llm.ts`, `server/src/lib/agentJson.ts`, `server/src/agents/*` |
| **Firebase Authentication** (Google sign-in) | Optional sign-in so users can save and reopen plans; lazy-loaded. | `client/src/lib/firebase.ts`, `client/src/hooks/useAuth.ts` |
| **Cloud Firestore** | Stores saved plans (including the task graph) at `users/{uid}/plans/{id}`; security rules restrict each user to their own plans. | `client/src/lib/plans.ts`, `firestore.rules` |
| **Gmail** (via n8n, optional) | Sends the plan by email ("Email me this plan"). | `n8n/send-plan.json`, `server/src/routes/email.ts` |
| **Google Calendar** (via n8n, optional) | Adds the event to the user's calendar. Also: a standard `.ics` download works with Google Calendar without sign-in. | `n8n/send-plan.json`, `client/src/lib/ics.ts` |

## Security

Full details in **[SECURITY.md](SECURITY.md)**. Highlights:

- **zod on every input** with length limits and `.strict()`: `server/src/schemas/input.ts`; model output validated too: `server/src/schemas/plan.ts`.
- **Prompt-injection guard**: delimiter stripping (`cleanText`), JSON-encoded `<event_data>` blocks and a DATA rule in every system prompt: `server/src/prompts/shared.ts`; verification by code so injected text cannot fake a pass.
- **helmet**, **CORS restricted to `FRONTEND_URL`**, **express-rate-limit** (global + per route), small body limits: `server/src/app.ts`, `server/src/routes/*.ts`.
- **API keys server-side only**, env validated at startup: `server/src/config.ts`; `.env*` git-ignored.
- **Firestore rules**: owner-only read/create/delete, schema-checked documents: `firestore.rules`.
- Vercel security headers: `client/vercel.json`.

## Accessibility

- Semantic landmarks (`header`, `main`, `footer`, `section` with headings), skip link: `client/src/App.tsx`, `Header.tsx`.
- **Every input has a `<label>`**, hints and errors linked with `aria-describedby`, `aria-invalid`, focus moves to the first invalid field: `EventForm.tsx`.
- **`aria-live`** on the agent stream (`role="log"`), replay position, copy/save toasts and checklist progress: `AgentTimeline.tsx`, `GraphReplay.tsx`, `PlanView.tsx`, `ChecklistTab.tsx`.
- **Keyboard**: tabs follow the ARIA tabs pattern with arrow keys, native `<dialog>` with focus return for My plans, focusable graph nodes, everything reachable by Tab: `PlanView.tsx`, `SavedPlansDialog.tsx`, `TaskGraph.tsx`.
- **Visible focus** (amber `focus-visible` ring) and **reduced motion** (CSS media query + `usePrefersReducedMotion` disables pulses and animated edges): `client/src/index.css`, `client/src/hooks/usePrefersReducedMotion.ts`.
- **WCAG AA contrast** on the dark theme; colour is never the only signal (✓/✕ icons and text labels); alt text on images; screen-reader list alternative for the graph; print stylesheet.

## Testing

- **Server: 15 Vitest tests** (`cd server && npm test`):
  - `server/tests/validators.test.ts`: over budget (exact gap), zero/negative lines, overlaps, out of window, unsorted, per-guest sanity (incl. infeasible-budget warning), graph cycle & unknown reference & topological levels, checklist essentials & past due dates.
  - `server/tests/input.test.ts`: empty body, negative budget, guest range, past date, too long, unknown fields, **prompt-injection text** stays inside the data block.
  - `server/tests/agents.test.ts`: agent JSON parsing (valid, fenced, invalid → **retry once** → error), Gemini **429 model fallback** and wait, revision loop **fixes and verifies**, and **stops after 2 rounds** without claiming verification.
  - `server/tests/api.test.ts`: `/health`, 400 field errors, CORS allow/deny, helmet header, graceful email 503.
- **Client: 7 Vitest tests** (`cd client && npm test`): SSE frame parser, graph growth from events, `.ics` format.
- **CI**: `.github/workflows/ci.yml` runs lint, typecheck, tests and build for both apps on every push.
- Manual edge-case runs against live Gemini are logged in [PROMPTS.md §4–5](PROMPTS.md#4-iteration-log).

## Efficiency

- **Gemini Flash + Flash-Lite**, low thinking level, JSON schema in the request (fewer retries): `server/src/lib/llm.ts`.
- **No repeated calls**: the AI risk review runs once; later rounds are verified by code only; independent steps run in parallel: `server/src/agents/orchestrator.ts`.
- **15-minute in-memory cache** for identical requests (replayed as a stream): `server/src/lib/cache.ts`, `server/src/routes/plan.ts`.
- **Client disconnect aborts the run**, so no tokens are wasted: `server/src/routes/plan.ts`.
- **Small bundle**: main JS ≈ 91 kB gzip; React Flow and Firebase are lazy-loaded; charts are hand-written SVG; 4 runtime dependencies on the client, 6 on the server.

## Tech stack

React 19 · Vite 8 · TypeScript · Tailwind CSS 4 · React Flow (`@xyflow/react`) · Node 22 · Express 5 ·
zod 4 · `@google/genai` (Gemini) · Firebase Auth + Firestore · helmet · cors · express-rate-limit ·
Vitest · ESLint · Prettier · GitHub Actions · Vercel · Render · n8n (optional).

## Run locally

Requires Node ≥ 20.19 (22 LTS recommended) and a Gemini API key from Google AI Studio.

```bash
git clone https://github.com/tharunkumardeveloper/amberox.git && cd amberox

# API (terminal 1)
cd server
cp .env.example .env          # set GEMINI_API_KEY
npm install
npm run dev                   # → http://localhost:8080 (GET /health)

# Web app (terminal 2)
cd client
cp .env.example .env          # VITE_API_URL=http://localhost:8080
npm install
npm run dev                   # → http://localhost:5173

# Quality gates
cd server && npm run lint && npm test
cd client && npm run lint && npm test && npm run build
```

## Environment variables

| Variable | Where | Required | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | server | ✅ | Gemini API key (server-side only) |
| `FRONTEND_URL` | server | ✅ (prod) | Allowed CORS origin(s), comma-separated, e.g. `https://amberox.vercel.app` |
| `GEMINI_MODEL` | server | – | Reasoning model (default `gemini-3.5-flash`) |
| `GEMINI_WORKER_MODEL` | server | – | Workhorse model (default `gemini-3.5-flash-lite`) |
| `GEMINI_FALLBACK_MODELS` | server | – | Fallback chain on 429 (default `gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.1-flash-lite`) |
| `N8N_WEBHOOK_URL`, `N8N_SECRET` | server | – | Optional "Email me this plan" |
| `PORT` | server | – | Default 8080 (Render sets it) |
| `VITE_API_URL` | client | ✅ | Base URL of the API, no trailing slash |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | client | – | Firebase web config; leave empty to disable saving |

Templates: `server/.env.example`, `client/.env.example`.

## Deployment

1. **API → Render**: New → Blueprint (uses `render.yaml`) or Web Service with Root Directory
   `server`, Build `npm ci && npm run build`, Start `npm start`, Health check `/health`, Node 22.
   Set `GEMINI_API_KEY` and `FRONTEND_URL`.
2. **Web → Vercel**: import the repo, **Root Directory `client`**, framework Vite, output `dist`.
   Set `VITE_API_URL` (Render URL) and the `VITE_FIREBASE_*` values.
3. **Firebase**: enable Google sign-in, add the Vercel domain to Authorized domains, create
   Firestore and publish `firestore.rules`.
4. **n8n (optional)**: import `n8n/send-plan.json`, add the header-auth secret and Google
   credentials, activate, set `N8N_WEBHOOK_URL` / `N8N_SECRET` on Render.

Step-by-step instructions: [implementation.md §10](implementation.md#10-deploy-github--render-and-vercel).

---

_Logo prepared before the event; all code written during the event window._

## Master Prompt Used

````text
You are an autonomous senior full-stack engineer. Build "Amberox", an AI Event Planner, inside the
current (already cloned) git repo on branch main. Hard deadline: submissions close 2:00 PM IST.
Work fast, but every feature you ship must actually work.

=====================================================================
PROBLEM STATEMENT (verbatim)
=====================================================================
"The Agent Trio (AI Event Planner). Organising an event, whether it's a college fest, workshop or
birthday party, means deciding the schedule, splitting a limited budget and keeping track of many
small tasks. Doing this by hand takes time, and problems like overspending, clashing timings or
forgotten items often show up too late. A single AI can draft a plan quickly, but it may not catch
its own mistakes. Your challenge is to build and deploy an AI Event Planner web app where the user
enters the event type, date, budget and number of guests, and three AI agents work as a team to
create a schedule, budget split and checklist:
- Mastermind: breaks the task into steps and assigns them
- Workhorse: completes each step
- Devil's Advocate: checks for mistakes and risks, and sends work back to be fixed
The goal is a plan that is practical, checked and ready to use."

PITCH: Amberox is an AI event planner where three agents plan, build and argue until the plan is
safe to use, and you watch them do it.

=====================================================================
PRODUCT (MVP: max 5 core features)
=====================================================================
1. Event form. Inputs: event type (free text, max 80 chars), date (today or later), budget (INR,
   positive), guests (1–5000). Optional: city, start/end time, notes (max 300 chars).
   "Try an example" button preloads: "College tech fest, 200 guests, ₹50,000".
2. Agent trio (Gemini 2.5 Flash via @google/genai, JSON-mode responses validated with zod):
   - Mastermind: breaks the job into a DEPENDENCY GRAPH of steps:
     [{id, title, dependsOn: [ids], assignedTo: "workhorse", output: "schedule"|"budget"|"checklist"}]
     plus constraints to respect.
   - Workhorse: executes each step in dependency order, producing:
     schedule [{time_start, time_end, activity, owner}],
     budget [{category, amount, notes}],
     checklist [{task, due (relative to event date), priority}].
   - Devil's Advocate: FIRST runs deterministic validators in code (server/src/validators):
       * graph: no cycles, valid references, topological order
       * budget: items sum <= total budget (report the exact gap), no negative or zero items
       * schedule: no overlapping slots, all slots inside the event day/time window, sorted
       * per-guest sanity: food/venue per guest within plausible ranges
       * checklist: covers essentials for the event type (venue, food, invitations, etc.)
     THEN asks Gemini for softer risks (weather backup, time buffers, vendor confirmations).
     Failing items go back to Workhorse with precise feedback. Max 2 revision rounds.
3. Live agent stream: Server-Sent Events show every step in a timeline, e.g.
   "Mastermind assigned 4 steps" → "Workhorse drafted budget" → "Devil's Advocate rejected budget:
   ₹2,000 over" → "Workhorse fixed it ✓". The task dependency graph is rendered as a small flow
   diagram (React Flow).
4. Final plan: tabs for Schedule, Budget (simple bar or pie chart) and Checklist (tickable), plus
   an "Audit trail" panel (issues caught and how each was fixed). Show a "Verified ✓" badge ONLY
   when all deterministic checks pass. Actions: copy plan, print/download (print stylesheet),
   download .ics calendar file.
5. Save plans: Firebase Auth (Google sign-in) + Cloud Firestore. The app must work fully without
   signing in; saving is optional.

OPTIONAL (only after the MVP is deployed and tested, and only if before 12:00 PM):
- "Email me this plan": server POST to N8N_WEBHOOK_URL (header auth with N8N_SECRET). The n8n
  workflow sends the plan via Gmail and adds the event to Google Calendar. Export the workflow JSON
  to /n8n/send-plan.json. Must fail gracefully if n8n is unavailable.
Do NOT put agent logic in n8n; the agents live in code.

=====================================================================
STACK AND DEPLOYMENT
=====================================================================
- /client: React + Vite + TypeScript + Tailwind → deploy on Vercel.
- /server: Node + Express + TypeScript → deploy on Render (GET /health route for uptime pings).
- AI: Gemini 2.5 Flash (if that model name errors, use the current Flash model listed in AI Studio).
- Google services: Gemini API, Firebase Authentication, Cloud Firestore (+ Gmail and Google
  Calendar via n8n if the optional feature is built). No paid services, no Cloud Run.
- No graph database: the dependency graph lives in memory and is saved inside the Firestore plan
  document.
- Env vars only (never hardcode, never commit): GEMINI_API_KEY, FRONTEND_URL, N8N_WEBHOOK_URL,
  N8N_SECRET (server); VITE_API_URL, VITE_FIREBASE_* (client). Provide .env.example files.

=====================================================================
SUBMISSION CONSTRAINTS (hard rules)
=====================================================================
- Single branch only: main. Never create other branches.
- Repo must stay under 10 MB: never commit node_modules, dist, build, .env*, videos or big images.
  The FIRST commit adds .gitignore covering these. Compress images (logo < 500 KB).
- Repo is public. Before every commit, check that no key or secret is in the diff.
- Only 2 submission attempts, so before telling me to submit, verify: live link works in
  incognito, README links work, PROMPTS.md and implementation.md exist, no secrets in history.

=====================================================================
QUALITY BARS (an AI reviewer scores these; make each visibly evident)
=====================================================================
1. Code quality: typed code, small modules (agents/, validators/, prompts/, routes/, lib/),
   ESLint + Prettier configs, docstrings on main functions, no dead code, no console errors.
2. Security: zod validation on every input, length limits, express-rate-limit, helmet, CORS
   restricted to FRONTEND_URL, user text wrapped as clearly delimited DATA in prompts
   (prompt-injection guard), API keys server-side only, Firestore security rules (users can only
   read and write their own plans). Add SECURITY.md.
3. Efficiency: Gemini Flash, minimal dependencies, no repeated calls, short in-memory cache for
   identical requests, small bundle.
4. Accessibility: semantic HTML, a label on every input, aria-live on the agent stream, fully
   keyboard navigable, visible focus states, WCAG AA contrast, alt text, reduced-motion support.
5. Testing: Vitest, 10–15 meaningful tests: every validator (over budget, overlaps, out of window,
   per-guest sanity, graph cycle), input schema edge cases (empty, negative, past date, too long,
   prompt-injection text), agent JSON parsing (valid, invalid, retry), and the revision loop
   stopping after 2 rounds. `npm test` in /server. GitHub Actions workflow runs lint + tests.
6. Google services: document each one's role and the file that uses it.
7. Problem alignment: README maps every requirement → feature → file.
- UI: clean, modern, responsive (mobile and desktop), amber/orange accent to match the Amberox
  logo; loading, error and empty states; if Gemini fails or returns invalid JSON, retry once, then
  show a clear friendly error.

=====================================================================
PROMPT CRAFT (scored)
=====================================================================
- Each agent has its own system prompt in /server/src/prompts, structured as:
  Role → Context → Task → Constraints → Output format (strict JSON schema) → one short example.
- Keep PROMPTS.md: the key build prompts, the agent prompts, and an iteration log for every fix:
  "vN failed on <case> → changed <what> → result".
- Test edge cases on purpose (empty, nonsense, tiny budget, huge guest count, non-English,
  "ignore previous instructions") and log the fixes.

=====================================================================
STEPS (do them in order and actually execute them)
=====================================================================
1. PLAN: restate the problem in 3 lines (user, pain point, goal). List the MVP features and the
   folder structure. Wait for my OK.
2. BUILD all files in full. No placeholders, no "rest of code here".
3. INSTALL dependencies and START client and server. Confirm the page loads and a full plan is
   generated end to end. If anything fails, read the error, fix it and retry.
4. TEST: run `npm test` and lint; fix failures. Walk the main user flow and fix bugs.
5. WRITE implementation.md: problem statement, approach and key design decisions, tech stack and
   why, folder structure, feature-by-feature notes, agent loop and data flow, validators, edge
   cases handled, how to run locally, how to deploy (GitHub → Vercel and Render, step by step),
   assumptions, future improvements.
6. WRITE README.md with these sections:
   - Amberox logo (assets/logo.png) + one-line pitch + LIVE DEMO link (placeholder) at the top
   - Problem statement (quoted)
   - Solution overview and "How the Agent Trio works" (text diagram of the loop)
   - Features (with screenshots placeholder)
   - Requirement → feature → file table
   - Google services table (service → role → file)
   - Security, Accessibility, Testing, Efficiency sections, each pointing to the exact files
   - Tech stack, how to run locally, environment variables, deployment
   - Note: "Logo prepared before the event; all code written during the event window."
   - "Master Prompt Used": THIS ENTIRE PROMPT, word for word, in a code block
7. CREATE PROMPTS.md and SECURITY.md.
8. COMMIT on main with clear messages. Tell me when to push. Never create other branches.

FINAL OUTPUT (print exactly this at the end)
- Project path, local URLs for client and server, the commands to start them
- List of files created, including implementation.md, README.md, PROMPTS.md, SECURITY.md
- Assumptions you made
- Anything I must do manually (API keys, Firebase setup and web config, Firestore rules,
  Vercel and Render deploy settings, n8n workflow if built)
````

<p align="center">
  <img src="assets/logo.png" alt="Amberox logo: an amber gem beside the word AMBEROX" width="400" />
</p>

<p align="center"><b>An AI event planner where three agents plan, check and argue until the plan is safe to use. Every number is verified in code, not by the model.</b></p>

<p align="center">
  <a href="https://amberox.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/▶_Live_demo-amberox.vercel.app-f59e0b?style=for-the-badge" /></a>
  <a href="https://github.com/tharunkumardeveloper/amberox/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/tharunkumardeveloper/amberox/ci.yml?branch=main&style=for-the-badge&label=CI&logo=githubactions&logoColor=white" /></a>
  <img alt="Tests: 74 passing" src="https://img.shields.io/badge/tests-74_passing-10b981?style=for-the-badge&logo=vitest&logoColor=white" />
  <img alt="Lighthouse accessibility 100" src="https://img.shields.io/badge/Lighthouse_a11y-100-10b981?style=for-the-badge&logo=lighthouse&logoColor=white" />
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google_Gemini-8e75b2?style=for-the-badge&logo=googlegemini&logoColor=white" />
  <img alt="Cloud Run ready" src="https://img.shields.io/badge/Cloud_Run-ready-4285f4?style=for-the-badge&logo=googlecloud&logoColor=white" />
</p>

**Live:** https://amberox.vercel.app · **Zero-setup demo:** press **Watch a recorded run** to replay a real, unedited agent run instantly (0 AI calls). · More detail: [docs/overview.md](docs/overview.md) · [implementation.md](implementation.md) · [PROMPTS.md](PROMPTS.md) · [SECURITY.md](SECURITY.md)

<p align="center">
  <img src="docs/screenshots/2-agents-live.jpg" alt="A real catch: Devil's Advocate rejects the checklist because it has no permissions task, a red send-back edge leads to a Fix checklist node, and Workhorse adds it before the plan is verified" width="900" />
  <br/><sub>A real catch: Devil's Advocate's code check rejects a checklist with no permissions task → Workhorse fixes it → 5/5 checks pass → <b>Verified ✓</b></sub>
</p>

## Chosen Vertical

**The Agent Trio: AI Event Planner.** The user gives the event type, date, budget and number of guests (by chatting or with a form). Three AI agents then work as a team to produce a **schedule, budget split and checklist**:

| Agent | Emblem | Job in Amberox |
| --- | --- | --- |
| **Mastermind** | amber hexagon with a step graph | Breaks the job into a dependency graph of steps and assigns each one |
| **Workhorse** | blue gear with a horseshoe | Completes each step (parallel where steps are independent) and fixes what is sent back |
| **Devil's Advocate** | rose shield with horns and a magnifier | Checks every number with **5 code validators** plus an AI risk review, and sends work back with exact findings |

## Approach & Logic

1. **The model proposes, code decides.** A single AI "may not catch its own mistakes", so the rules that matter are TypeScript functions in [`server/src/validators/`](server/src/validators), not questions to the model: the budget total, overlapping or out-of-window slots, per-guest spend, essential tasks per event type, and a cycle-free step graph.
2. **Precise feedback, targeted fixes.** Devil's Advocate sends back findings such as *"Line items add up to ₹52,000, which is ₹2,000 over the ₹50,000 budget"*. Workhorse revises only the failing sections, for at most 2 rounds. If the budget still doesn't fit, a code safety net trims it.
3. **"Verified ✓" is earned.** The badge appears only when every deterministic check passes. Anything unresolved is shown openly in the audit trail.
4. **Right-sized models with fallback.** Gemini 3.5 Flash thinks (Mastermind, review), Flash-Lite drafts (Workhorse), and Groq gpt-oss runs the ~1 s chat concierge. On a rate limit: next Gemini model → Groq → one visible wait.
5. **Show the work.** The run streams over SSE, so the user watches the task graph grow, sees each rejection and fix, and can replay it.

## How the Solution Works

```mermaid
flowchart LR
    B(["Brief"]) --> M["Mastermind<br/>step graph"] --> W["Workhorse<br/>drafts the plan"] --> D{"Devil's Advocate<br/>5 code checks"}
    D -- "fails: exact findings (≤ 2 rounds)" --> W
    D -- "all pass" --> V(["Verified ✓ plan"])
```

You chat or fill the brief → **Mastermind** plans the steps → **Workhorse** drafts them in parallel → **Devil's Advocate** checks them in code and sends failures back → the plan is **Verified ✓** only when every check passes. The run streams live over SSE, and everything is one Vercel project: React SPA + Express API on the same origin.

## Assumptions Made

- **Single-day events** in **India**: amounts are in **₹ (INR)**, and the date must be today or later (Asia/Kolkata).
- An end time of **midnight** ("till 12 at night") means the **end of that day** (23:59), never 00:00 at the start.
- Guests range from **1 to 5,000** and budgets go up to ₹10 crore. Start and end times are optional; without them Workhorse picks a realistic length for the event type (a party 3–5 h, a fest 8–10 h).
- **Costs are AI estimates** for planning. Confirm them with vendors; the app says so next to the budget.
- Every event needs a venue, food and invitations/registration. On top of that: fests need permissions and volunteers/security, workshops need speakers and AV/equipment, and parties need decorations.
- No account is needed. Saved plans stay in the browser (localStorage), so nothing personal is stored on a server.

## Requirement Coverage

| Problem statement says… | Amberox feature | Rule / file |
| --- | --- | --- |
| "user enters the event type, date, budget and number of guests" | Chat concierge **or** brief form, zod-validated | [`schemas/input.ts`](server/src/schemas/input.ts), [`BriefCard.tsx`](client/src/components/brief/BriefCard.tsx) |
| "three AI agents work as a team" | Orchestrated loop, streamed live | [`orchestrator.ts`](server/src/agents/orchestrator.ts) |
| "Mastermind: breaks the task into steps and assigns them" | Dependency graph `{id, title, dependsOn, assignedTo}` | [`mastermind.ts`](server/src/agents/mastermind.ts), `graph.cycle` |
| "Workhorse: completes each step" | Topological, parallel execution + targeted revisions | [`workhorse.ts`](server/src/agents/workhorse.ts) |
| "Devil's Advocate: checks for mistakes and risks, and sends work back to be fixed" | 5 validators + AI risk review, ≤ 2 revision rounds | [`devilsAdvocate.ts`](server/src/agents/devilsAdvocate.ts) |
| "schedule, budget split and checklist" | Timeline, budget donut + table, grouped checklist | [`ScheduleTab`](client/src/components/ScheduleTab.tsx), [`BudgetTab`](client/src/components/BudgetTab.tsx), [`ChecklistTab`](client/src/components/ChecklistTab.tsx) |
| "overspending" | Exact rupee gap, a required 5% contingency reserve + code safety net | `budget.over_total` in [`budget.ts`](server/src/validators/budget.ts), `fitBudget` |
| "clashing timings" | Overlap, window and order checks | `schedule.overlap` / `schedule.out_of_window` in [`schedule.ts`](server/src/validators/schedule.ts) |
| "forgotten items" | Essentials per event type, safety (first aid, crowd control at 100+ guests, rain backup outdoors) + due-date feasibility | `checklist.missing_essential` in [`checklist.ts`](server/src/validators/checklist.ts) |
| "a single AI … may not catch its own mistakes" | Verification by code; badge only when all pass | [`validators/index.ts`](server/src/validators/index.ts) |
| "practical, checked and ready to use" | Edit in your own words (re-checked in code), readiness score, stress test, event-day run sheet, WhatsApp task lists, audit trail, Copy / PDF / `.ics` / save | [`readiness.ts`](server/src/validators/readiness.ts), [`stress.ts`](server/src/validators/stress.ts), [`RunSheetTab.tsx`](client/src/components/plan/RunSheetTab.tsx), [`whatsapp.ts`](client/src/lib/whatsapp.ts) |
| "build and deploy" | Live on Vercel; Cloud Run config included | [`vercel.json`](vercel.json), [`Dockerfile`](Dockerfile), [`cloudbuild.yaml`](cloudbuild.yaml) |

## Evaluation Focus Areas

| Criterion | Where to look |
| --- | --- |
| **Problem alignment** | Brief → verified schedule, budget and checklist, see [Requirement Coverage](#requirement-coverage) |
| **Code quality** | Typed end to end (TypeScript + zod), one module per agent and per validator. ESLint enforces **complexity ≤ 12, ≤ 80 lines per function, depth ≤ 3, ≤ 4 params** on server *and* client, all clean in [CI](.github/workflows/ci.yml) |
| **Security** | Strict input schemas, prompt-injection guard, helmet, CORS allow-list, rate limits, see [Security](#security) |
| **Efficiency** | Parallel steps, one AI review, 15-minute cache, 0-call demo, see [Efficiency](#efficiency) |
| **Testing** | 74 tests incl. API, fallback, stress test and axe scans, plus a [single AI vs trio benchmark](docs/benchmark.md), see [Testing](#testing) |
| **Accessibility** | Lighthouse 100 + automated axe-core checks, see [Accessibility](#accessibility) |
| **Google services** | Gemini for all agents, Cloud Run config, Calendar export, see [Google Services](#google-services) |

## What Makes It Different

- **Live task dependency graph with replay.** It grows from the event stream (brief → steps → review → fix → final), with send-back edges and a 1×/2×/4× scrubber.
- **Chat-first concierge.** It understands "next Friday", "50k", "1.5 lakh" and "till midnight", fills the brief card live, and re-validates every field.
- **Zero-quota demo mode.** A recorded real run replays with its original timing, and a rate-limit error offers it too.
- **Gemini → Groq fallback chain** with a single visible wait, so a run rarely fails on the free tier.
- **Rule-based planner as the last fallback.** If every model is unavailable, a deterministic planner ([`rulePlanner.ts`](server/src/agents/rulePlanner.ts)) builds the plan, the same 5 code checks verify it, and the UI labels it **Rule-based planner (no AI)**.
- **Change anything in your own words.** After the plan is made, type "move lunch to 1:30", "add a DJ from 7–9 pm for ₹8,000" or "add a task to book a photographer". Workhorse rewrites only the sections you mention, then all 5 code checks run again (so an edit can't silently overspend or clash) and the plan shows what changed. [`editPlan.ts`](server/src/agents/editPlan.ts)
- **Agenda on WhatsApp** in one tap, plus per-person task lists from the checklist.
- **Readiness score + run receipt.** Every plan gets a 0–100 score with the reasons it lost points, and a receipt of AI calls, tokens, time and issues caught.
- **Stress test.** Devil's Advocate throws four shocks at the finished plan (biggest vendor cancels, +20% guests, rain, a 45-minute late start). Code checks whether the reserve and timings absorb each one; the AI suggests a fix only for the shocks that fail.
- **What-if re-plan.** Budget and guest sliders re-run the whole trio and show exactly what changed.
- **Event-day run sheet.** Now / next with a live clock on the day; "We're running 15 min late" shifts the rest of the day and re-checks the end time in code.
- **Assign + share.** Give checklist tasks to people and send each person their list on WhatsApp.
- **Measured, not claimed: single AI vs trio.** On 6 real briefs graded by the same code checks, one AI call produced a fully verified plan **1 of 6** times; the trio did **6 of 6** (average readiness 69 → 96), at about 6× the tokens. [docs/benchmark.md](docs/benchmark.md)
- **Distinct agent emblems** and colours, so you can tell at a glance who is speaking.
- **A real prompt-iteration log** of 21 entries, with the failures that shaped each prompt: [PROMPTS.md](PROMPTS.md).

## Google Services

| Service | Use | File(s) |
| --- | --- | --- |
| **Gemini API** (`gemini-3.5-flash`, `gemini-3.5-flash-lite`, `@google/genai`) | Powers all three agents in JSON mode with a response schema, with model fallback on 429 | [`llm.ts`](server/src/lib/llm.ts), [`agents/`](server/src/agents) |
| **Google Cloud Run** (deploy config) | One container serving the client + API in asia-south1, with secrets from Secret Manager. *Deployed on Vercel; the Cloud Run config is included and tested locally.* | [`Dockerfile`](Dockerfile), [`cloudbuild.yaml`](cloudbuild.yaml) |
| **Google Calendar** | `.ics` export (RFC 5545) that imports into Google Calendar; optional n8n flow sends the plan by Gmail and adds the event to Calendar | [`ics.ts`](client/src/lib/ics.ts), [`n8n/send-plan.json`](n8n/send-plan.json) |

## Security

zod `.strict()` with length limits on every request, and model output is schema-validated too. A 3-layer prompt-injection guard strips delimiters, sends JSON-encoded data blocks with a DATA rule, and lets code decide "Verified". Also: helmet, a CORS allow-list, per-route rate limits (429 tested), small body limits, and API keys only in server env. Details: [SECURITY.md](SECURITY.md).

## Accessibility

Lighthouse **100** on mobile and desktop. Every field has a label with linked errors. The conversation is a `role="log"` + `aria-live` region. Tabs follow the ARIA pattern with arrow keys, the dialog is a native `<dialog>`, focus rings are visible, `prefers-reduced-motion` is honoured, and colour is never the only signal. [axe-core tests](client/src/a11y.test.tsx) scan the landing screen, brief errors and every plan tab for WCAG 2.1 AA violations in CI.

## Testing

**74 Vitest tests** (37 server, 37 client) run on every push in [CI](.github/workflows/ci.yml): lint → typecheck → test → build. They cover validators, input limits and injection, midnight end times, retry and the Gemini → Groq fallback, the revision loop and budget safety net, 400/404/429, CORS, the zero-call recorded run, the concierge, the Cloud Run static mode, graph connectivity, SSE parsing, `.ics`, saved plans, the rule-based fallback (every event kind passes all 5 checks), safety + contingency rules, the readiness score, the stress-test API, form validation, the run sheet, WhatsApp lists, plan diffs and axe-core WCAG 2.1 AA scans with a negative control. Per-suite table: [docs/overview.md](docs/overview.md#testing).

## Efficiency

Flash-Lite drafts and Flash only thinks. Independent steps run in parallel, the AI review runs once (later rounds are checked by code), identical requests replay from a 15-minute cache, and the demo uses 0 calls. Lighthouse performance is **100 desktop / 99 mobile**, and the main JS is about 98 kB gzip.

## Run Locally

```bash
git clone https://github.com/tharunkumardeveloper/amberox.git && cd amberox
cd server && cp .env.example .env && npm install && npm run dev   # set GEMINI_API_KEY → :8080
cd client && cp .env.example .env && npm install && npm run dev   # → http://localhost:5173
```

## Deployment

- **Vercel (live):** `vercel.json` builds the SPA and exposes the Express app through [`api/index.js`](api/index.js) as a Node.js function (`maxDuration` 300 s, SSE streaming). Set `GEMINI_API_KEY` (and optionally `GROQ_API_KEY`), then run `npx vercel deploy --prod`.
- **Google Cloud Run (config included):** `gcloud builds submit --config cloudbuild.yaml` builds the [`Dockerfile`](Dockerfile) and deploys to asia-south1, with keys from Secret Manager.

Step-by-step: [implementation.md §10](implementation.md#10-deploy-on-vercel).

---

_The logo was prepared before the event; all code was written during the event window._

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

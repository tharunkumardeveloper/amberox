<p align="center">
  <img src="assets/logo.png" alt="Amberox logo: an amber gem beside the word AMBEROX" width="400" />
</p>

<p align="center"><b>An AI event planner where three agents plan, check and argue until the plan is safe to use. Every number is verified in code, not by the model.</b></p>

<p align="center">
  <a href="https://www.linkedin.com/feed/update/urn:li:activity:7536303632422576128/"><img alt="LinkedIn post" src="https://img.shields.io/badge/LinkedIn-post-0a66c2?style=for-the-badge&logo=linkedin&logoColor=white" /></a>
  <a href="https://amberox.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/▶_Live_demo-amberox.vercel.app-f59e0b?style=for-the-badge" /></a>
  <a href="https://github.com/tharunkumardeveloper/amberox/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/tharunkumardeveloper/amberox/ci.yml?branch=main&style=for-the-badge&label=CI&logo=githubactions&logoColor=white" /></a>
  <img alt="Tests: 125 passing" src="https://img.shields.io/badge/tests-125_passing-10b981?style=for-the-badge&logo=vitest&logoColor=white" />
  <img alt="Lighthouse accessibility 100" src="https://img.shields.io/badge/Lighthouse_a11y-100-10b981?style=for-the-badge&logo=lighthouse&logoColor=white" />
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google_Gemini-8e75b2?style=for-the-badge&logo=googlegemini&logoColor=white" />
  <img alt="Cloud Run ready" src="https://img.shields.io/badge/Cloud_Run-ready-4285f4?style=for-the-badge&logo=googlecloud&logoColor=white" />
</p>

**Live:** https://amberox.vercel.app · **LinkedIn post:** [the build story](https://www.linkedin.com/feed/update/urn:li:activity:7536303632422576128/) · **Zero-setup demo:** press **Watch a recorded run** to replay a real, unedited agent run instantly (0 AI calls). · More detail: [docs/overview.md](docs/overview.md) · [implementation.md](implementation.md) · [PROMPTS.md](PROMPTS.md) · [SECURITY.md](SECURITY.md)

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

One evidence file per judged area, with measured numbers: [Code quality](docs/CODE_QUALITY.md) · [Security](SECURITY.md) · [Efficiency](docs/EFFICIENCY.md) · [Testing](docs/TESTING.md) · [Accessibility](docs/ACCESSIBILITY.md) · [Problem alignment](docs/PROBLEM_ALIGNMENT.md).

| Criterion | Where to look |
| --- | --- |
| **Problem alignment** | Brief → verified schedule, budget and checklist, see [Requirement Coverage](#requirement-coverage) |
| **Code quality** | Typed end to end (TypeScript + zod), one module per agent and per validator. ESLint enforces **complexity ≤ 12, ≤ 80 lines per function, depth ≤ 3, ≤ 4 params** on server *and* client, all clean in [CI](.github/workflows/ci.yml) |
| **Security** | Strict input schemas, prompt-injection guard, helmet, CORS allow-list, rate limits, see [Security](#security) |
| **Efficiency** | Parallel steps, one AI review, 15-minute cache, 0-call demo, see [Efficiency](#efficiency) |
| **Testing** | 125 tests incl. API, fallback, stress test and axe scans, plus a [single AI vs trio benchmark](docs/benchmark.md), see [Testing](#testing) |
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

**125 Vitest tests** (80 server, 45 client) run on every push in [CI](.github/workflows/ci.yml): lint → typecheck → test → build. They cover validators, input limits and injection, midnight end times, retry and the Gemini → Groq fallback, the revision loop and budget safety net, 400/404/429, CORS, the zero-call recorded run, the concierge, the Cloud Run static mode, graph connectivity, SSE parsing, `.ics`, saved plans, the rule-based fallback (every event kind passes all 5 checks), safety + contingency rules, the readiness score, the stress-test API, form validation, the run sheet, WhatsApp lists, plan diffs and axe-core WCAG 2.1 AA scans with a negative control. Per-suite table: [docs/overview.md](docs/overview.md#testing).

## Efficiency

Flash-Lite drafts and Flash only thinks. Independent steps run in parallel, the AI review runs once (later rounds are checked by code), identical requests replay from a 15-minute cache, and the demo uses 0 calls. Lighthouse performance is **100 desktop / 99 mobile**, and the main JS is about 104 kB gzip.

## Run Locally

**One command (Docker, from GitHub Packages):**

```bash
docker run -p 8080:8080 -e GEMINI_API_KEY=<your key> -e GROQ_API_KEY=<optional> -e FRONTEND_URL=http://localhost:8080 ghcr.io/tharunkumardeveloper/amberox:latest
```

Open http://localhost:8080. **From source** (Node 22):

```bash
git clone https://github.com/tharunkumardeveloper/amberox && cd amberox
cp .env.example server/.env          # add GEMINI_API_KEY (GROQ_API_KEY optional)
npm ci --prefix server && npm ci --prefix client
npm run dev --prefix server          # API on :8080
npm run dev --prefix client          # UI on :5173
```

## Code Quality & Testing (verified results)

| Check | Command | Result |
| --- | --- | --- |
| Server tests + coverage | `npm run coverage --prefix server` | 80 passed · 88% statements, 90% lines, 91% functions (CI fails below 87%) |
| Client tests + coverage incl. axe-core WCAG 2.1 AA | `npm run coverage --prefix client` | 45 passed · logic 91% statements, 93% lines (CI fails below 88%) |
| End-to-end on the live site | `npm run test:e2e` | 6 passed, 0 AI calls |
| Lint: complexity ≤ 12, ≤ 80 lines/function, depth ≤ 3, ≤ 4 params | `npm run lint` | 0 errors, 0 warnings (server + client) |
| Strict TypeScript | `npm run typecheck --prefix server` | 0 errors |
| Dependencies · static analysis | `npm audit --omit=dev` · [CodeQL](.github/workflows/codeql.yml) | 0 vulnerabilities (server + client) · runs on every push |
| Live run on 20 varied events | [tests/README.md](tests/README.md) | 20 / 20 Verified, readiness 91–100 |
| Single AI vs trio | [docs/benchmark.md](docs/benchmark.md) | 1 / 6 vs 6 / 6 Verified |

## Deployment

- **Vercel (live):** `vercel.json` builds the SPA and exposes the Express app through [`api/index.js`](api/index.js) as a Node.js function (`maxDuration` 300 s, SSE streaming). Set `GEMINI_API_KEY` (and optionally `GROQ_API_KEY`), then run `npx vercel deploy --prod`.
- **Google Cloud Run (config included):** `gcloud builds submit --config cloudbuild.yaml` builds the [`Dockerfile`](Dockerfile) and deploys to asia-south1, with keys from Secret Manager.

Step-by-step: [implementation.md §10](implementation.md#10-deploy-on-vercel).

---

_The logo was prepared before the event; all code was written during the event window._

## Repository Layout

| Path | What it holds |
| --- | --- |
| [`server/`](server) | Express + TypeScript API: agents, prompts, zod schemas, 5 code validators |
| [`client/`](client) | React + Vite UI: chat, live task graph, plan tabs |
| [`tests/`](tests) | End-to-end smoke tests against a running server or the live URL, plus an index of every test suite |
| [`api/`](api), [`vercel.json`](vercel.json) | Vercel deployment; [`Dockerfile`](Dockerfile) + [`cloudbuild.yaml`](cloudbuild.yaml) for Cloud Run |
| [`docs/`](docs) | [Overview](docs/overview.md), [benchmark](docs/benchmark.md), [master prompt](docs/master-prompt.md) |
| [`SPEC.md`](docs/SPEC.md), [`AGENTS.md`](AGENTS.md) | What the product must do; how the three agents and contributors work |
| Evidence per judged area | [CODE_QUALITY](docs/CODE_QUALITY.md) · [SECURITY](SECURITY.md) · [EFFICIENCY](docs/EFFICIENCY.md) · [TESTING](docs/TESTING.md) · [ACCESSIBILITY](docs/ACCESSIBILITY.md) · [PROBLEM_ALIGNMENT](docs/PROBLEM_ALIGNMENT.md) · [CHANGELOG](CHANGELOG.md) |

The full master prompt used to build Amberox is in [docs/master-prompt.md](docs/master-prompt.md); every iteration is logged in [PROMPTS.md](PROMPTS.md).

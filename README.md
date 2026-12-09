<p align="center">
  <img src="assets/logo.png" alt="Amberox logo: an amber gem beside the word AMBEROX" width="420" />
</p>

<p align="center"><b>Chat about your event. Three AI agents plan it, check it and argue about it until it is safe to use, and you watch the whole thing happen.</b></p>

<p align="center">
  <a href="https://amberox.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/▶_Live_demo-amberox.vercel.app-f59e0b?style=for-the-badge" /></a>
  <a href="https://github.com/tharunkumardeveloper/amberox/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/tharunkumardeveloper/amberox/ci.yml?branch=main&style=for-the-badge&label=CI&logo=githubactions&logoColor=white" /></a>
  <img alt="Tests: 28 passing" src="https://img.shields.io/badge/tests-28_passing-10b981?style=for-the-badge&logo=vitest&logoColor=white" />
  <img alt="Lighthouse: 100 accessibility" src="https://img.shields.io/badge/Lighthouse_a11y-100-10b981?style=for-the-badge&logo=lighthouse&logoColor=white" />
</p>

<p align="center">
  <a href="implementation.md">Implementation notes</a> ·
  <a href="PROMPTS.md">Prompts &amp; iteration log</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="https://amberox.vercel.app/health">API health</a>
</p>

> **In one minute**
>
> - **Problem.** Planning an event by hand is slow, and overspending, clashing timings and forgotten tasks show up too late. A single AI drafts quickly but does not catch its own mistakes.
> - **Solution.** You describe the event in plain words. A concierge fills a brief, then **Mastermind** splits the job into a dependency graph, **Workhorse** builds the schedule, budget and checklist, and **Devil's Advocate** checks every number **in code** and sends the work back until it passes.
> - **3 agents · 5 code validators · up to 2 revision rounds · a verified plan in about 15–30 s.** "Verified ✓" is shown only when every deterministic check passes.
> - **Try it with no setup:** press **Watch a recorded run** to replay a real, unedited agent run instantly. It makes **0 AI calls**, so the demo works even when the free-tier quota is used up.

<p align="center">
  <img src="docs/agents-live.gif" alt="Animated demo: the user types an event into the chat, the brief card fills itself, then the agents run live: Mastermind creates steps, Workhorse drafts them, Devil's Advocate rejects the checklist, Workhorse fixes it, and the plan is verified while the task graph grows" width="900" />
</p>

---

## How Amberox meets the judging criteria

| Criterion | Evidence (click through) |
| --- | --- |
| **Problem statement alignment** | Every line of the brief maps to a feature and a file: [Requirement map](#requirement--feature--file). The trio's roles are exactly the brief's: [`mastermind.ts`](server/src/agents/mastermind.ts), [`workhorse.ts`](server/src/agents/workhorse.ts), [`devilsAdvocate.ts`](server/src/agents/devilsAdvocate.ts), loop in [`orchestrator.ts`](server/src/agents/orchestrator.ts). |
| **Code quality** | TypeScript strict on both sides; one shared event contract ([`server/src/types.ts`](server/src/types.ts) ↔ [`client/src/types.ts`](client/src/types.ts)); zod schemas for input and model output; pure, unit-tested validators; ESLint + Prettier with zero warnings in CI. |
| **Security** | zod `.strict()` on every request, 3-layer prompt-injection guard, model output never trusted, helmet, CORS allow-list, per-route rate limits (429 tested), secrets only in env, owner-only Firestore rules. See [Security](#security) and [SECURITY.md](SECURITY.md). |
| **Efficiency** | Flash for thinking, Flash-Lite for drafting, Groq for chat; independent steps run in parallel; the AI review runs once and later rounds are checked by code; 15-min cache; recorded demo uses 0 calls; Lighthouse **99–100 performance**. See [Efficiency](#efficiency). |
| **Testing** | **28 Vitest tests** (15 server, 13 client) covering validators, input limits, injection, retry, model fallback, the revision loop, the budget safety net, 400/429, CORS, the concierge and graph connectivity; CI on every push; live edge-case log in [PROMPTS.md](PROMPTS.md#4-iteration-log). See [Testing](#testing). |
| **Accessibility** | Lighthouse **100** accessibility on mobile and desktop; labels on every field, `aria-live` agent log, keyboard-navigable tabs and graph, visible focus, reduced-motion support, colour never the only signal. See [Accessibility](#accessibility). |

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

## How the Agent Trio works

```mermaid
flowchart TD
    U([You: chat or type the brief]) --> C["Concierge (Groq gpt-oss-120b)<br/>chat → brief fields"]
    C --> V0{"zod: every field valid?<br/>type · date ≥ today · ₹ · guests 1–5000"}
    V0 -- "invalid field dropped,<br/>user asked again" --> C
    V0 -- "brief ready" --> M["MASTERMIND (Gemini Flash)<br/>steps + dependsOn + constraints"]
    M --> G{"Graph validator<br/>no cycles · valid refs ·<br/>covers schedule, budget, checklist"}
    G -- "invalid: retry once<br/>with the exact error" --> M
    G -- "valid: topological levels" --> W["WORKHORSE (Gemini Flash-Lite)<br/>runs each level in parallel<br/>→ schedule · budget · checklist"]
    W --> D["DEVIL'S ADVOCATE<br/>1 · 5 code validators<br/>2 · round 0 only: Gemini risk review"]
    D --> P{"All checks pass?"}
    P -- "no, round < 2:<br/>precise feedback e.g. ₹2,000 over" --> F["Workhorse fixes only<br/>the failing sections"]
    F --> D
    P -- "yes" --> OK(["Final plan · Verified ✓<br/>+ audit trail"])
    P -- "no, 2 rounds used" --> S["Code safety net:<br/>budget trimmed to fit"] --> R(["Plan with unresolved<br/>issues shown openly"])

    classDef agent fill:#3b2a07,stroke:#f59e0b,color:#fde68a
    classDef code fill:#0f2a24,stroke:#10b981,color:#a7f3d0
    classDef user fill:#1c1917,stroke:#a8a29e,color:#e7e5e4
    class M,W,C agent
    class G,V0,P,S code
    class D agent
    class U,OK,R,F user
```

**The model proposes, code decides.** The hard rules (budget total, overlapping slots, time window,
per-guest spend, essential tasks, cycle-free graph) are TypeScript functions in
[`server/src/validators/`](server/src/validators), not questions to the model. Devil's Advocate
sends back their **exact** findings ("Line items add up to ₹52,000, which is ₹2,000 over the
₹50,000 budget"), so each fix is targeted.

### What happens on one request

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (React)
    participant A as API (Express, Vercel Function)
    participant Q as Groq
    participant G as Gemini
    B->>A: POST /api/intake {messages, brief}
    A->>Q: concierge prompt (conversation as DATA)
    Q-->>A: reply + proposed fields (JSON schema)
    A-->>B: brief with only validated fields
    B->>A: POST /api/plan {brief}
    A-->>B: SSE run_started
    A->>G: Mastermind → step graph
    A-->>B: SSE graph_created (graph starts growing)
    par independent steps in parallel
        A->>G: Workhorse step
        A-->>B: SSE step_started / step_completed
    end
    A->>A: 5 validators (code)
    A->>G: risk review (round 0 only)
    A-->>B: SSE review_completed (rejections shown)
    loop at most 2 rounds
        A->>G: Workhorse revision
        A-->>B: SSE revision_completed
        A->>A: re-check by code
    end
    A-->>B: SSE run_completed {plan, checks, audit}
    Note over A,G: On a 429: next Gemini model → Groq → one visible wait
```

### Architecture and deployment

```mermaid
flowchart LR
    subgraph Vercel["Vercel: one project, one origin (amberox.vercel.app)"]
        UI["Static SPA: React 19 + Vite + Tailwind<br/>chat · live stage · plan"]
        API["/api/* → Vercel Function (Node 22)<br/>Express 5 · helmet · rate limits · zod · SSE"]
        CACHE[("15-min<br/>replay cache")]
        REC[("Recorded<br/>real run")]
    end
    subgraph AI["AI providers"]
        GEM["Google Gemini<br/>3.5 Flash / Flash-Lite"]
        GROQ["Groq<br/>gpt-oss-120b / 20b"]
    end
    subgraph Google["Firebase"]
        AUTH["Auth (Google sign-in)"]
        FS[("Firestore<br/>users/{uid}/plans")]
    end
    N8N["n8n (optional)<br/>Gmail + Calendar"]
    UI -- "POST /api/intake, /api/plan (SSE)" --> API
    API --> GEM
    API --> GROQ
    API --- CACHE
    API --- REC
    UI -- "optional save" --> AUTH --> FS
    API -- "X-Amberox-Secret" --> N8N
```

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
| …take the plan anywhere? | **Copy**, **Print / PDF**, **.ics** download (RFC 5545), **Save** to Firestore with Google sign-in, and optional **Email me this plan** (n8n). | `PlanView.tsx`, `lib/ics.ts`, `lib/plans.ts`, `server/src/routes/email.ts` |

### Screenshots

| Chat fills the brief | Agents at work: rejection → fix, graph growing |
| --- | --- |
| ![Chat conversation on the left; the brief card on the right filled with College tech fest, 8 Jan 2027, 200 guests, ₹50,000, Chennai, 09:00–18:00](docs/screenshots/1-chat-brief.jpg) | ![Live stage: Devil's Advocate rejected the checklist, a red send-back edge leads to a Fix checklist node while Workhorse revises it](docs/screenshots/2-agents-live.jpg) |
| **Verified plan** | **Task graph (snake layout)** |
| ![Verified plan with five passing check chips, stats and the schedule timeline](docs/screenshots/3-verified-plan.jpg) | ![Completed task graph across rows: brief, Mastermind, three steps, review, fix, final plan](docs/screenshots/6-graph.jpg) |
| **Budget** | **Audit trail** |
| ![Budget meter, donut chart and per-guest table](docs/screenshots/4-budget.jpg) | ![Audit trail listing the issues caught by validators and how each was fixed](docs/screenshots/5-audit-trail.jpg) |

<p align="center"><img src="docs/screenshots/7-mobile.jpg" alt="Three phone screens: the chat, the live task graph and the verified plan, with the Chat / Live / Plan tab bar" width="720" /></p>

## Requirement → feature → file

| Requirement (problem statement / brief) | Feature | File(s) |
| --- | --- | --- |
| User enters event type, date, budget, guests | Chat concierge **or** editable brief card (+ city, times, notes), both zod-validated | `client/src/components/BriefCard.tsx`, `server/src/schemas/input.ts`, `server/src/schemas/intake.ts` |
| Three AI agents work as a team | Orchestrated agent loop streamed live | `server/src/agents/orchestrator.ts`, `server/src/routes/plan.ts` |
| **Mastermind** breaks the task into steps and assigns them | Dependency graph `{id, title, dependsOn, assignedTo, output}` + constraints | `server/src/agents/mastermind.ts`, `server/src/prompts/mastermind.ts` |
| **Workhorse** completes each step | Topological execution, parallel per level; targeted revisions | `server/src/agents/workhorse.ts`, `server/src/prompts/workhorse.ts` |
| **Devil's Advocate** checks mistakes and risks, sends work back | 5 code validators + AI risk review, precise feedback, max 2 rounds | `server/src/agents/devilsAdvocate.ts`, `server/src/validators/*` |
| Schedule | Day timeline + table | `ScheduleTab.tsx`, `server/src/validators/schedule.ts` |
| Budget split | Meter, donut, per-guest table | `BudgetTab.tsx`, `server/src/validators/budget.ts`, `perGuest.ts` |
| Checklist | Grouped, tickable checklist | `ChecklistTab.tsx`, `server/src/validators/checklist.ts` |
| Catch overspending | Budget validator with the exact gap + code safety net | `server/src/validators/budget.ts`, `orchestrator.ts` |
| Catch clashing timings | Overlap + window + order validator | `server/src/validators/schedule.ts` |
| Catch forgotten items | Essentials per event type + due-date feasibility | `server/src/validators/checklist.ts` |
| "A single AI may not catch its own mistakes" | Verification by code, not by the model; Verified badge rule | `server/src/validators/index.ts`, `VerifiedBadge.tsx` |
| Practical, checked, ready to use | Audit trail, copy / print / .ics / save / email | `AuditTrail.tsx`, `PlanView.tsx`, `client/src/lib/ics.ts` |
| Build and deploy a web app | Live on **Vercel**: static SPA + the Express API as a Vercel Function on the same origin (`/api/*`, `/health`) | `vercel.json`, `api/index.js`, `server/src/vercel.ts` |

## Google services

| Service | Role in Amberox | File(s) |
| --- | --- | --- |
| **Gemini API** (`gemini-3.5-flash`, `gemini-3.5-flash-lite`, via `@google/genai`) | Powers the three agents in JSON mode with a response schema. Flash runs Mastermind and Devil's Advocate, Flash-Lite runs Workhorse, with automatic model fallback on rate limits. | `server/src/lib/llm.ts`, `server/src/lib/agentJson.ts`, `server/src/agents/*` |
| **Firebase Authentication** (Google sign-in) | Optional sign-in so users can save and reopen plans. Lazy-loaded. | `client/src/lib/firebase.ts`, `client/src/hooks/useAuth.ts` |
| **Cloud Firestore** | Stores saved plans at `users/{uid}/plans/{id}`. Security rules limit each user to their own plans. | `client/src/lib/plans.ts`, `firestore.rules` |
| **Gmail** + **Google Calendar** (via n8n, optional) | Emails the plan and adds the event to the calendar. A standard `.ics` download also works with Google Calendar without signing in. | `n8n/send-plan.json`, `server/src/routes/email.ts`, `client/src/lib/ics.ts` |

Groq (`openai/gpt-oss-120b`) powers the chat concierge, because it answers in about 1 s. It is also the agents' last-resort fallback when every Gemini model is rate-limited.

## Security

Full details are in **[SECURITY.md](SECURITY.md)**. Highlights:

- **zod on every input**, with length limits and `.strict()`: `server/src/schemas/input.ts`, `server/src/schemas/intake.ts`. Model output is validated too: `server/src/schemas/plan.ts`.
- **Prompt-injection guard in 3 layers**:
  1. Delimiter stripping (`cleanText`).
  2. JSON-encoded `<event_data>` / `<conversation>` blocks plus a DATA rule in every system prompt (`server/src/prompts/shared.ts`).
  3. Code validators decide "Verified", so injected text cannot fake a pass.
  
  The concierge only *proposes* fields, and each one is re-validated (`sanitizeBrief`).
- **helmet**, **CORS limited to `FRONTEND_URL`**, **express-rate-limit** (global plus per route; the 13th plan request in 10 minutes gets 429, which is tested), small body limits: `server/src/app.ts`, `server/src/routes/*.ts`.
- **API keys are server-side only** (Gemini, Groq, n8n secret), and env is validated at startup: `server/src/config.ts`. `.env*` files are git-ignored.
- **Firestore rules**: owner-only read, create and delete, with schema-checked documents: `firestore.rules`. Vercel adds security headers: `vercel.json`.

## Accessibility

**Lighthouse accessibility: 100 on mobile and desktop.**

- Semantic landmarks (`header`, `main`, labelled sections), a skip link, and one `h1`: `App.tsx`, `Header.tsx`.
- **Every input has a `<label>`**. Hints and errors are linked with `aria-describedby` and `aria-invalid`, and the composer has a character counter: `BriefCard.tsx`, `ConversationPanel.tsx`.
- **`role="log"` + `aria-live`** on the conversation and agent messages. Run phases are announced to screen readers, including mobile view switches. Replay position and toasts are live regions too.
- **Keyboard**: the composer sends with Enter; plan tabs follow the ARIA tabs pattern with arrow keys; the native `<dialog>` returns focus; graph nodes are focusable with descriptive labels.
- **Visible amber focus ring** everywhere. **Reduced motion**: with `prefers-reduced-motion`, no animation runs (verified: 0 running animations).
- **WCAG AA contrast** on the dark theme. Colour is never the only signal (✓/✕ icons and text labels). The graph has a screen-reader list alternative. There is a print stylesheet.

## Testing

**28 automated tests** run on every push in [CI](.github/workflows/ci.yml): lint → typecheck → test → build for both apps.

| Suite | What it proves |
| --- | --- |
| `server/tests/validators.test.ts` (5) | Exact rupee gap when over budget, zero or negative lines, overlapping / out-of-window / unsorted slots, per-guest sanity (a warning when unavoidable), graph cycles, unknown refs and parallel levels, checklist essentials and past due dates |
| `server/tests/input.test.ts` (3) | Empty body, negative budget, guest range, past date, length limits, bad times, unknown fields, **prompt-injection text stays inside the data block** |
| `server/tests/agents.test.ts` (5) | JSON parsing (fenced), **retry exactly once** then a friendly error, **Gemini → Groq fallback on 429** plus one visible wait, revision loop **fixes and verifies**, **stops after 2 rounds** and then the **budget safety net** fits the plan |
| `server/tests/api.test.ts` (2) | `/health`, **400** field errors, CORS allow/deny, helmet header, graceful email 503, **recorded example uses 0 AI calls**, concierge drops invalid fields and strips fake tags, **429 rate limit** |
| `client/src/lib/graph.test.ts` | The graph grows from events and **stays connected at every replay position** (including 2 revision rounds, self-dependencies, unknown ids and cycles) |
| `client/src/lib/sse.test.ts`, `ics.test.ts` | SSE frame parser (split chunks, heartbeats) and the `.ics` format |

Manual and live checks are logged in [PROMPTS.md §4–5](PROMPTS.md#4-iteration-log): prompt injection, Tamil input, a ₹1,000 budget for 200 guests, 5,000 guests, nonsense input, an event in 2 days, 6 parallel runs, a Groq-only run, and chat injection. Puppeteer confirmed no page scroll at 1440×900, 390×844 and 360×740, with 0 console errors.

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
- **Small, fast client**: the main JS is about 98 kB gzip; React Flow and Firebase are lazy-loaded; charts are hand-written SVG; decorative glows animate only `transform` (no blur filters), so mobile blocking time is 20 ms.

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
  <img alt="Firebase" src="https://img.shields.io/badge/Firebase_Auth_+_Firestore-dd2c00?style=for-the-badge&logo=firebase&logoColor=white" />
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

## Run locally

You need Node ≥ 20.19 (22 LTS recommended) and a Gemini API key from Google AI Studio. A Groq key is optional.

```bash
git clone https://github.com/tharunkumardeveloper/amberox.git && cd amberox

# API (terminal 1)
cd server
cp .env.example .env          # set GEMINI_API_KEY (and optionally GROQ_API_KEY)
npm install
npm run dev                   # → http://localhost:8080 (GET /health)

# Web app (terminal 2)
cd client
cp .env.example .env          # VITE_API_URL=http://localhost:8080
npm install
npm run dev                   # → http://localhost:5173

# Quality gates (what CI runs)
cd server && npm run lint && npm test && npm run build
cd client && npm run lint && npm test && npm run build
```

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
| `VITE_FIREBASE_*` (API key, auth domain, project id, storage bucket, sender id, app id) | client | – | Firebase web config; leave empty to disable saving |

Templates: `server/.env.example`, `client/.env.example`.

## Deployment

Live at **https://amberox.vercel.app**. Everything runs in **one Vercel project**: Vite builds the
SPA into `client/dist`, and `api/index.js` exposes the same Express app (`server/src/vercel.ts`)
as a Node.js **Vercel Function** behind `/api/*` and `/health`. SSE streams work natively on the Node runtime, and
`maxDuration` is 300 s (a full run takes ~10–30 s). Because the API shares the site's origin, no CORS is
needed and there is no cold-start sleep to work around.

1. **Vercel**: import the repo (Root Directory = repo root, so `vercel.json` is used) or run
   `npx vercel deploy --prod`. Set `GEMINI_API_KEY`, optionally `GROQ_API_KEY`, and the
   `VITE_FIREBASE_*` values. `.vercelignore` keeps local `.env` files out of CLI uploads.
2. **Firebase**: enable Google sign-in, add `amberox.vercel.app` to Authorized domains, and publish
   `firestore.rules` (`firebase deploy --only firestore:rules`).
3. **n8n (optional)**: import `n8n/send-plan.json`, add the header-auth secret and Google
   credentials, activate it, and set `N8N_WEBHOOK_URL` / `N8N_SECRET` in Vercel. The email button stays hidden until both are set.

Step-by-step instructions: [implementation.md §10](implementation.md#10-deploy-on-vercel).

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

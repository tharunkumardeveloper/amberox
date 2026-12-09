# Master prompt used

The prompt that started the build (iterations are in [PROMPTS.md](../PROMPTS.md)).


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

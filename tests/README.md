# Tests

Every suite runs in [CI](../.github/workflows/ci.yml) on each push (lint → typecheck → test → build).

| Kind | Where | Count | Run |
| --- | --- | --- | --- |
| Unit: validators, schemas, readiness, stress, rule planner | [`server/tests/`](../server/tests) | 80 server tests | `npm test --prefix server` |
| Agent loop + fallback (fake LLM): retry, Gemini → Groq, revision rounds, safety net, edits | [`server/tests/agents.test.ts`](../server/tests/agents.test.ts), [`edit.test.ts`](../server/tests/edit.test.ts) | in the 37 | same |
| API / integration (supertest): 400 / 429 / 503, CORS, helmet, 0-call recorded run | [`server/tests/api.test.ts`](../server/tests/api.test.ts), [`quality.test.ts`](../server/tests/quality.test.ts) | in the 37 | same |
| Client logic: graph, SSE, `.ics`, saved plans, form rules, run sheet, WhatsApp, diffs, API client | [`client/src/lib/*.test.ts`](../client/src/lib) | 45 client tests | `npm run coverage --prefix client` |
| Accessibility: axe-core WCAG 2.1 AA on every screen and plan tab | [`client/src/a11y.test.tsx`](../client/src/a11y.test.tsx) | in the 37 | same |
| End-to-end smoke against the live site (0 AI calls) | [`tests/e2e/smoke.test.mjs`](e2e/smoke.test.mjs) | 6 | `node --test tests/e2e/smoke.test.mjs` |
| Benchmark: single AI vs trio on real models | [`server/scripts/benchmark.mjs`](../server/scripts/benchmark.mjs) | 6 briefs | see [docs/benchmark.md](../docs/benchmark.md) |

## Live run on 20 varied events (real Gemini / Groq, 2026-12-09)

All **20 / 20 Verified** (all 5 code checks pass); readiness 91–100; every budget allocated exactly to its total.
Events: sangeet (150), office Diwali (90), school annual day (600), startup pitch night, baby shower, outdoor marathon water
station, ₹3,000 book club, open-air farewell, 800-person tech conference, kids coding camp, retirement party, charity gala,
riverside yoga retreat, 24 h hackathon, garden engagement, alumni reunion, product workshop, housewarming, outdoor film
screening and an outdoor Holi celebration. 5–9 AI calls and 18–71 s per plan.

# Testing

Every push runs lint → typecheck → **coverage** → audit → build in [CI](../.github/workflows/ci.yml), plus [CodeQL](../.github/workflows/codeql.yml).

| Suite | Count | Coverage / result |
| --- | --- | --- |
| Server: validators, schemas, agent loop with a fake LLM, Gemini → Groq fallback, edits, stress test, API (supertest) | 80 | 88% statements, 90% lines, 91% functions (CI minimum 87%) |
| Client: graph, SSE, `.ics`, saved plans, form rules, run sheet, WhatsApp, API client, copy text | 45 | `src/lib`: 91% statements, 93% lines, 95% functions (CI minimum 88%) |
| Accessibility: axe-core WCAG 2.1 AA on the landing screen, brief errors and every plan tab | in the 45 | 0 violations, with a negative control |
| End-to-end smoke against the live site | 6 | [`tests/e2e`](../tests/e2e), 0 AI calls |
| Live run on 20 varied events (real models) | 20 | 20 / 20 Verified, readiness 91–100 ([tests/README.md](../tests/README.md)) |
| Single AI vs trio benchmark | 6 briefs | 1 / 6 vs 6 / 6 Verified ([docs/benchmark.md](benchmark.md)) |

**What the tests prove:** exact rupee gaps when over budget; overlapping and out-of-window slots; per-guest plausibility; essentials and safety tasks; cycle-free graphs; retry exactly once; fallback on 429; at most 2 revision rounds then the budget safety net; prompt-injection text stays data; 400 / 429 / 503 responses; the recorded run uses 0 AI calls; edits re-run every check and can't overspend.

Run: `npm run coverage --prefix server`, `npm run coverage --prefix client`, `npm run test:e2e`.

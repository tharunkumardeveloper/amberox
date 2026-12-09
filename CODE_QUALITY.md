# Code quality

## Structure
- [`server/src/`](server/src): `agents/` (Mastermind, Workhorse, Devil's Advocate, concierge, edit, stress test), `validators/` (the 5 deterministic checks, readiness, stress: pure functions, no I/O), `schemas/` (zod: one contract for requests, model output and the model's JSON schema), `prompts/`, `routes/`, `lib/` (LLM client with fallback, SSE, cache).
- [`client/src/`](client/src): `components/` (by screen: `brief/`, `chat/`, `plan/`, `layout/`), `hooks/` (state), `lib/` (pure helpers), `views/` (composition).
- One composition root per side: [`server/src/app.ts`](server/src/app.ts), [`client/src/App.tsx`](client/src/App.tsx).

## Rules enforced by tooling (CI fails on any error)
| Rule | Limit | Where |
| --- | --- | --- |
| Cyclomatic complexity | ≤ 12 per function | [server](server/eslint.config.js), [client](client/eslint.config.js) |
| Function length | ≤ 80 lines | both |
| Nesting depth | ≤ 3 | both |
| Parameters | ≤ 4 (objects beyond that) | both |
| TypeScript | `strict` everywhere | `tsconfig*.json` |
| Formatting | Prettier, `.editorconfig` | both |
| Coverage | server ≥ 85%, client logic ≥ 88% | `vitest.config.ts`, `vite.config.ts` |
| Dependencies | `npm audit --omit=dev`: 0 high | [CI](.github/workflows/ci.yml) |
| Static analysis | CodeQL security-and-quality | [codeql.yml](.github/workflows/codeql.yml) |

## Measured (2026-12-09)
- Server: 44 files, 3,830 lines. Client: 82 files, 7,676 lines (TS/TSX, tests excluded).
- ESLint: 0 errors, 0 warnings on both. `tsc`: 0 errors. `npm audit --omit=dev`: 0 vulnerabilities on both.

## Patterns, and why
- **The model proposes, code decides.** Validators are pure functions with table-driven tests; only they can mark a plan Verified.
- **Contract first.** The JSON schema sent to Gemini is generated from the same zod schema that validates the answer ([`agentJson.ts`](server/src/lib/agentJson.ts)).
- **Port with fallbacks.** `LlmClient` hides Gemini → Groq → wait; the orchestrator and tests only see the port, and a fake LLM drives the tests.
- **One error type** (`ApiError` / `LlmError`) carries a safe message and status; internals are never returned to the browser.

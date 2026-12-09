# Changelog

## 1.5.0 (2026-12-09)
- Client held to the same limits as the server (complexity ≤ 8, ≤ 30-line functions, ≤ 200-line files, ≤ 3 params, SonarJS); graph, task graph, API, SSE, .ics and hooks split into small units; ids use the crypto generator.

## 1.4.1 (2026-12-09)
- 43 new server unit tests (125 total); coverage gate raised to 87%.
- Fix: the rule-based fallback planner could overspend tiny budgets; it now keeps a 5% reserve and fits the limit.
- Git hooks (secret scan, Prettier, ESLint, conventional commits) and a Prettier check in CI.

## 1.4.0 (2026-12-09)
- Server held to stricter limits: complexity ≤ 8, ≤ 30 lines per function, ≤ 200 lines per file, ≤ 3 parameters, plus SonarJS (cognitive complexity ≤ 10). Orchestrator, rule planner, routes and providers split into small units.
- LinkedIn post linked from the README.

## 1.3.1 (2026-12-09)
- Security: CodeQL findings fixed (linear due-date parsing on bounded input, no configuration in the startup log).

## 1.3.0 (2026-12-09)
- Evidence docs per judged area: CODE_QUALITY, TESTING, ACCESSIBILITY, EFFICIENCY, PROBLEM_ALIGNMENT (with SECURITY).
- CodeQL analysis, `npm audit` in CI, client coverage gate (src/lib ≥ 88%), API client tests, `.editorconfig`.

## 1.2.0
- Plan actions as an icon toolbar pinned above the tabs; floating share bar on phones.

## 1.1.0
- Edit a finished plan in your own words (re-checked in code); WhatsApp agenda.
- Container image on GitHub Packages; 85% server coverage gate; root `tests/` with e2e smoke tests.

## 1.0.0
- Agent trio with 5 code checks, safety + contingency rules, readiness score, run receipt, stress test, what-if re-plan, Day-of run sheet, WhatsApp task lists, pinned trio bar, single AI vs trio benchmark.

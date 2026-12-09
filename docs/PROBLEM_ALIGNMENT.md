# Problem statement alignment

| The brief says | Amberox | Proof |
| --- | --- | --- |
| User enters event type, date, budget, guests | Chat concierge or form, one zod schema | [`schemas/input.ts`](../server/src/schemas/input.ts) |
| Three agents work as a team | Mastermind → Workhorse → Devil's Advocate, streamed live | [`orchestrator.ts`](../server/src/agents/orchestrator.ts) |
| Mastermind breaks the task into steps and assigns them | Dependency graph `{id, title, dependsOn, assignedTo}`; cycle check | [`mastermind.ts`](../server/src/agents/mastermind.ts) |
| Workhorse completes each step | Topological, parallel execution + targeted revisions | [`workhorse.ts`](../server/src/agents/workhorse.ts) |
| Devil's Advocate checks for mistakes and risks and sends work back | 5 code checks + AI risk review, ≤ 2 rounds, audit trail | [`devilsAdvocate.ts`](../server/src/agents/devilsAdvocate.ts) |
| Schedule, budget split and checklist | Timeline, donut + table, grouped checklist | [`client/src/components`](../client/src/components) |
| Overspending, clashing timings, forgotten items | `budget.over_total` + 5% reserve, `schedule.overlap`, essentials + safety tasks | [`validators/`](../server/src/validators) |
| A single AI may not catch its own mistakes | Measured: 1 / 6 verified alone vs 6 / 6 with the trio | [benchmark](benchmark.md) |
| Practical, checked and ready to use | Edit in your own words (re-checked), stress test, Day-of run sheet, WhatsApp agenda, `.ics`, PDF | [README](../README.md#what-makes-it-different) |
| Build and deploy | Live on Vercel; container on GitHub Packages; Cloud Run config | [amberox.vercel.app](https://amberox.vercel.app) |

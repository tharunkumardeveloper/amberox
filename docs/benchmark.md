# Single AI vs agent trio

**Question:** does the trio actually beat one good prompt? Measured on **real model calls**
(`gemini-3.5-flash` + `flash-lite`, Groq fallback), 6 briefs, run on 2026-12-09.

- **Single AI:** one call writes the whole plan (schedule, budget, checklist), using the same
  model, the same output schema, the same format rules and the same one retry with the
  validation error.
- **Trio:** Mastermind → Workhorse → Devil's Advocate, at most 2 revision rounds.
- **Same grader for both:** the 5 deterministic code checks and the readiness score.
  No model grades anything.

| Event | Single AI: checks · readiness | Trio: checks · readiness | Trio: issues caught → fixed |
| --- | --- | --- | --- |
| College tech fest (200 guests, ₹50k) | 3/5 · 60 (budget, schedule fail) | **5/5 ✓ · 95** | 2, 1 round |
| Birthday party (30, ₹15k) | 5/5 ✓ · 100 | 5/5 ✓ · 95 | 2, 1 round |
| Corporate offsite, outdoor (80, ₹3L) | 3/5 · 60 (budget, checklist fail) | **5/5 ✓ · 96** | 2, 1 round |
| Wedding reception, open-air (400, ₹8L) | 3/5 · 60 (budget, checklist fail) | **5/5 ✓ · 95** | 4, 1 round |
| Community workshop in 2 days (40, ₹8k) | 3/5 · 55 (per-guest, checklist fail) | **5/5 ✓ · 95** | 2, 1 round |
| Product launch (120, ₹1.5L) | 4/5 · 80 (checklist fails) | **5/5 ✓ · 98** | 3, 2 rounds |

## Result

| | Single AI | Trio |
| --- | --- | --- |
| Plans passing all 5 checks ("Verified") | **1 of 6** | **6 of 6** |
| Average readiness | 69 | **96** |
| AI calls per plan | 1 | 6–8 |
| Tokens per plan (avg) | ~1.9k | ~11.9k |
| Time per plan (avg) | ~5 s | ~23 s |

The single AI failed the **budget** check (total or contingency reserve) on 3 briefs, the
**checklist** check (essential or safety tasks such as first aid, crowd control or a rain
backup) on 4, and the schedule and per-guest checks once each. These are the mistakes the problem
statement says "a single AI may not catch". The trio caught each one with a code check and fixed
it in 1–2 rounds.

**Honest trade-off:** the trio costs about 6× the tokens and 4–5× the time. On the simple
birthday party a single call was already fine; there the trio's readiness is 95 instead of 100
because it also counts the warnings and open risks that Devil's Advocate reports, which a single
call never surfaces. That cost is why Amberox uses Flash-Lite for drafting, runs independent steps in
parallel, runs the AI review only once and caches identical requests for 15 minutes.

Reproduce (keys from `server/.env`, never committed):

```bash
cd server && npm run build && node --env-file=.env scripts/benchmark.mjs
```

Raw numbers: [benchmark.json](benchmark.json). Model output varies between runs, so expect
small differences.

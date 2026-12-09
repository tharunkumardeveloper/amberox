# Efficiency

- **Right-sized models:** Gemini Flash thinks (Mastermind, one review), Flash-Lite drafts (Workhorse), Groq runs the ~1 s chat. Every request carries a JSON schema, so retries are rare.
- **No wasted calls:** independent steps run in parallel; the AI review runs once and later rounds are checked by code; an edit revises only the sections it mentions; the stress test calls the AI only for shocks that fail; a client disconnect aborts the run; identical requests replay from a 15-minute cache.
- **Measured:** 5–9 AI calls and 18–71 s per plan across 20 live events; the recorded demo uses **0** calls. Single AI vs trio: the trio costs ~6× the tokens and buys 6 / 6 verified plans instead of 1 / 6 ([benchmark](docs/benchmark.md)).
- **Small client:** main JS ≈ 104 kB gzip; React Flow is lazy-loaded; charts are hand-written SVG; animations use `transform` only. Lighthouse performance 100 desktop / 99 mobile (last run).

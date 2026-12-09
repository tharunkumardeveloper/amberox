# Amberox: specification

**Goal.** From an event type, date, budget and guest count, three AI agents produce a schedule, budget split and checklist that are *checked*, not just generated.

## Must
- Input by chat or form; validated by one zod schema (type ≤ 80 chars, date ≥ today in IST, budget ₹1–₹10 crore, guests 1–5,000, optional city, times, notes).
- **Mastermind** returns a dependency graph of steps; **Workhorse** completes each step; **Devil's Advocate** checks and sends failing sections back (≤ 2 rounds).
- 5 deterministic checks decide "Verified": cycle-free graph; budget within total with a ≥ 5% reserve; no overlapping or out-of-window slots; plausible per-guest spend; essential and safety tasks with feasible due dates.
- Every finding and fix is shown in an audit trail; anything unresolved is shown, never hidden.
- Works when AI is unavailable: Gemini → Groq fallback, then a labelled rule-based planner.
- The organiser can change any part of the finished plan in their own words; the checks run again.

## Should
- Live streamed progress (SSE) and a task graph; recorded real run for a 0-quota demo.
- Readiness score, stress test, what-if re-plan, event-day run sheet, WhatsApp agenda and task lists, `.ics`, print, save.
- WCAG 2.1 AA; usable from 360 px phones to desktop.

## Won't
- Accounts or server-side personal data (saved plans stay in the browser).
- Booking or paying vendors.

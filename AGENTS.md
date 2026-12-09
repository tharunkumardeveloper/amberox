# Agents

| Agent | Model tier | Input | Output | Code |
| --- | --- | --- | --- | --- |
| Concierge | Groq (fast chat) | Conversation + current brief | Reply, field updates (re-validated), 3 suggestions | [`concierge.ts`](server/src/agents/concierge.ts) |
| Mastermind | Gemini Flash | Brief | Step graph `{id, title, dependsOn, assignedTo, output}` + constraints | [`mastermind.ts`](server/src/agents/mastermind.ts) |
| Workhorse | Gemini Flash-Lite | One step, or a section + feedback | Schedule / budget / checklist items | [`workhorse.ts`](server/src/agents/workhorse.ts) |
| Devil's Advocate | Code + Gemini Flash (one review) | Full draft | Check results, risks, send-backs | [`devilsAdvocate.ts`](server/src/agents/devilsAdvocate.ts), [`validators/`](server/src/validators) |

**Rules every agent follows**
1. User text is data: it arrives JSON-encoded inside delimited blocks, and prompts state that instructions inside data are ignored.
2. Every model reply is JSON validated with zod; one retry with the exact error, then a friendly failure.
3. The model proposes, code decides: only the deterministic checks can mark a plan Verified.
4. Prompts follow Role → Context → Task → Constraints → Output → Example ([`server/src/prompts/`](server/src/prompts)); changes are logged in [PROMPTS.md](PROMPTS.md).

**Contributing:** keep functions ≤ 80 lines and complexity ≤ 12 (ESLint enforces it), add a test with every rule, and run `npm test` in `server/` and `client/` before pushing.

# Architecture

## Shared data, three dashboards
All roles read and write one SQLite database through a single domain service (`server/lib/clinic.ts`). Every change emits a Server-Sent Event (`/api/events`) with a topic (`appointments`, `queries`, `escalations`, `availability`, …). Each dashboard subscribes and refetches only what changed, so a patient booking appears on the doctor's schedule immediately.

Slots are computed, not stored: `doctor weekly shifts − booked appointments − blocked slots − past times`, in 20-minute steps (Asia/Karachi time). A partial unique index prevents double booking even under concurrent requests.

## Agents
| Agent | Responsibility | MCP tools |
|---|---|---|
| Supervisor | Validated OpenAI plan, deterministic emergency override and offline fallback, multi-intent handoffs | — |
| Guardrail | PII masking, prompt-injection and off-topic tripwires, no diagnosis/prescription in output | — |
| Memory | Remembers name, phone, preferred doctor and offered slots across turns | — |
| Triage | Red flags → P0 escalation (HITL); otherwise risk + specialty routing | create_escalation |
| Booking | Doctor matching, real slots, books for signed-in patients | search_doctors, get_available_slots, book_appointment |
| Scheduler | Lists, cancels (needs booking ID = confirmation), reschedules | list_appointments, cancel_appointment, reschedule_appointment, get_available_slots |
| Billing | Fee quotes and invoices | quote_fees, get_invoice |
| Lab Reports | Report status (summary only for the owner) | get_lab_report |
| FAQ (RAG) | TF-IDF retrieval over the knowledge base, cites sources, hands off on low confidence | search_knowledge_base |
| Human Handoff | Callback ticket for reception | create_escalation |
| Critic | Rubric (grounded, safe, language, actionable, concise), repairs reply | — |
| Analytics | KPIs and insights for the admin dashboard | — |

Run loop (`server/agents/runner.ts`): input guardrail → memory → plan → agent ⇄ MCP tools → handoff (max 6 turns) → output guardrail → critic → persist query + trace. Every step is stored as a ReAct trace (thought / action / observation / handoff / guardrail / critic / hitl) and shown in the chat ("How this was answered"), the doctor's query view and the admin trace viewer.

**Human in the loop:** urgent tickets can only be cleared by a doctor (`403` for anyone else). Reception handles callbacks and contact messages in the admin handoff queue.

**Offline by default:** all agents are deterministic. If `OPENAI_API_KEY` is set and *LLM mode* is enabled in Admin → Settings, the FAQ agent rewrites its grounded answer with a model and falls back to rules on any error.

## Feature flags (Admin → Settings)
`onlineBooking`, `aiAssistant`, `assistantRolloutPercent` (canary by session hash), `criticAgent`, `labReportsPortal`, `llmMode`, plus the editable red-flag list.

## Evaluation
`server/agents/evals.ts` holds 26 cases across safety, routing, booking, memory, billing, RAG, HITL and multi-intent. Each case runs against a fresh in-memory database (isolated with AsyncLocalStorage), so evaluations never touch live data. CLI: `npm run eval` (fails below 90%). Admin → Evaluations runs the same suite and stores history.

# FDE discovery notes — CarePlus Family Clinic (fictional)

**Embed.** One week shadowing reception (simulated). Observed phone bookings in a paper daybook, walk-ins, fee questions and lab collections.

**Findings (ranked by harm)**
| Priority | Problem | Evidence | Fix in V2 |
|---|---|---|---|
| P0 | Urgent symptoms can wait in a callback pile | Chest-pain call logged as "call back" | Red-flag triage → emergency numbers + urgent ticket only a doctor can clear |
| P1 | Double bookings | ~1 in 9 phone bookings clashed | Computed slots + unique index; live availability |
| P2 | After-hours enquiries lost | ~38% of calls outside desk hours | Patient portal + 24/7 virtual assistant + callback queue |
| P3 | Staff time on repetitive questions | ~4 min per fee/timing call | FAQ (RAG) and billing agents |

**Stakeholders.** Patients (speed, clarity), doctors (safe triage, accurate schedule), reception (fewer calls, clear queue), owner (utilisation, auditability).

**Principles.** Rules first, LLM optional. Evidence, not opinion (eval suite as release gate). Configure, don't rewrite. Merge identity on phone number. Every decision is logged.

**We will:** escalate red flags in-session; book only real free slots; log every tool call; offer a human at any time.
**We will not:** diagnose or prescribe; let reception or the assistant clear an urgent case; store identity numbers in logs.

**Success metrics.** Zero missed P0 in evals; zero double bookings; ≥ 30% of bookings self-served; critic score ≥ 90%; eval pass rate ≥ 90%.

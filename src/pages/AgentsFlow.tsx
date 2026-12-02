/** "How the agents work" — the agent flow diagram plus a plain-English walkthrough. */
import { motion } from "framer-motion";
import { ArrowDown, ArrowRight, Brain, CalendarCheck, CalendarClock, CheckCircle2, ClipboardCheck, Cpu, Database, FileText, Gauge, Headset, MessageSquare, Receipt, Route, ShieldCheck, Sparkles, Stethoscope, ThumbsUp, UserRound, type LucideIcon } from "lucide-react";
import { Card, cx } from "../components/ui.tsx";

type Node = { name: string; icon: LucideIcon; does: string; tone?: "brand" | "accent" | "warn" | "danger" };
const PIPELINE: Node[] = [
  { name: "Patient message", icon: UserRound, does: "Typed in the portal or the website chat (English; Urdu understood).", tone: "accent" },
  { name: "Guardrail Agent", icon: ShieldCheck, does: "Masks phone/CNIC/email, blocks prompt injection and off-topic requests.", tone: "warn" },
  { name: "Memory Agent", icon: Brain, does: "Recalls the patient's last doctor, offered slots and preferences." },
  { name: "LLM Supervisor & Planner", icon: Route, does: "OpenAI selects specialist agents and decomposes tasks; validated plans and deterministic emergency override." },
];
const SPECIALISTS: Node[] = [
  { name: "Triage Agent", icon: Stethoscope, does: "Checks red-flag symptoms. Urgent → emergency numbers + P0 ticket for a doctor.", tone: "danger" },
  { name: "Booking Agent", icon: CalendarCheck, does: "Finds the right doctor and books a real free slot." },
  { name: "Scheduler Agent", icon: CalendarClock, does: "Lists, cancels and reschedules appointments." },
  { name: "Billing Agent", icon: Receipt, does: "Fees, lab packages and outstanding invoices." },
  { name: "Lab Reports Agent", icon: FileText, does: "Looks up lab report status by ID." },
  { name: "FAQ Agent (RAG)", icon: MessageSquare, does: "Answers from the clinic knowledge base with cited sources." },
  { name: "Human Handoff Agent", icon: Headset, does: "Creates a callback ticket for reception at any time." },
];
const AFTER: Node[] = [
  { name: "Output guardrail", icon: ShieldCheck, does: "Adds the medical disclaimer, blocks diagnosis and dosage advice.", tone: "warn" },
  { name: "Critic Agent", icon: Sparkles, does: "Rule-based checks plus LLM evidence validation for public administrative answers." },
  { name: "Reply + trace", icon: CheckCircle2, does: "Patient gets the answer; every step is saved as a trace.", tone: "accent" },
];
const LOOPS: Node[] = [
  { name: "Doctor (human in the loop)", icon: Stethoscope, does: "Sees urgent cases instantly; only a doctor can clear a P0, within a 15-minute SLA.", tone: "danger" },
  { name: "Analytics Agent", icon: Gauge, does: "Turns traces into success metrics: automation rate, CSAT, wait time, no-shows." },
  { name: "Feedback flywheel", icon: ThumbsUp, does: "Thumbs up/down → admin inbox → new eval case or knowledge-base update." },
  { name: "Eval suite", icon: ClipboardCheck, does: "26+ scenario tests run before every release; the pass rate is the release gate." },
];

const toneCls = { brand: "bg-brand-soft text-brand", accent: "bg-accent-soft text-accent", warn: "bg-warn-soft text-warn", danger: "bg-danger-soft text-danger" };
function Box({ n, i }: { n: Node; i: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.04, duration: 0.25 }}
      className="flex min-w-0 items-start gap-3 rounded-xl border border-line bg-surface p-3 shadow-card">
      <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", toneCls[n.tone ?? "brand"])}><n.icon className="size-[18px]" /></span>
      <div className="min-w-0"><p className="text-sm font-semibold">{n.name}</p><p className="text-xs leading-relaxed text-muted">{n.does}</p></div>
    </motion.div>
  );
}
const Down = () => <div className="flex justify-center py-1.5 text-muted"><ArrowDown className="size-4" /></div>;

const WALK = [
  ["You type", "“I have a fever and cough, book me tomorrow.”"],
  ["Guardrail", "No personal data or injection found → passes."],
  ["Supervisor", "Plan: 1) triage the symptoms, 2) book an appointment."],
  ["Triage Agent", "No red flags → routine. Hands off to the Booking Agent."],
  ["Booking Agent", "Calls the MCP tools search_doctors and get_available_slots and shows real free slots for tomorrow."],
  ["Critic", "Checks grounding and safety; public responses can receive an LLM evidence review."],
  ["Doctor dashboard", "The query and any booking appear instantly for the doctor (live updates)."],
];

export function AgentsFlow() {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wider text-brand">Architecture</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">How the agents work</h1>
      <p className="mt-2 max-w-2xl text-muted">Twelve role components cooperate as needed. The LLM Supervisor selects a bounded plan; specialist agents execute MCP tools and handoffs. Safety checks run before and after, and a doctor stays in control of anything urgent.</p>

      <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">1 · Understand</p>
          {PIPELINE.map((n, i) => <div key={n.name}>{i > 0 && <Down />}<Box n={n} i={i} /></div>)}
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">2 · Act (specialists + handoffs)</p>
          <div className="grid gap-2 sm:grid-cols-2">{SPECIALISTS.map((n, i) => <Box key={n.name} n={n} i={i + 4} />)}</div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-dashed border-brand/40 bg-brand-soft/40 p-3 text-xs">
            <Cpu className="size-4 text-brand" /><span className="font-semibold">MCP server</span><span className="text-muted">13 tools: search_doctors, get_available_slots, book_appointment, quote_fees, get_lab_report, search_knowledge_base, create_escalation…</span>
            <ArrowRight className="size-4 text-muted" /><Database className="size-4 text-brand" /><span className="font-semibold">Clinic database</span>
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">3 · Check and learn</p>
          {AFTER.map((n, i) => <div key={n.name}>{i > 0 && <Down />}<Box n={n} i={i + 11} /></div>)}
          <div className="mt-4 space-y-2">{LOOPS.map((n, i) => <Box key={n.name} n={n} i={i + 14} />)}</div>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-lg font-bold">Example: one message, step by step</h2>
          <ol className="mt-4 space-y-3">
            {WALK.map(([who, what], i) => (
              <li key={who} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white dark:text-[#04201d]">{i + 1}</span>
                <p className="text-sm"><b>{who}.</b> <span className="text-muted">{what}</span></p>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-bold">Agentic AI concepts used</h2>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            {[["Tools via MCP", "Agents never touch the DB directly"], ["Handoffs", "Agent-to-agent routing"], ["Planner", "Multi-intent messages"], ["ReAct trace", "Decision summary → action → observation"], ["Guardrails", "Input and output tripwires"], ["Memory", "Per-patient context"], ["Validation critic", "Self-check and repair"], ["RAG", "TF-IDF retrieval with sources"], ["Human in the loop", "Doctor clears P0 cases"], ["Evals", "Release gate ≥ 90%"], ["Feature flags", "Staged rollout per session"], ["Observability", "Latency, tool calls, cost"]].map(([t, d]) => (
              <li key={t} className="rounded-xl bg-surface-2 px-3 py-2"><p className="font-semibold">{t}</p><p className="text-xs text-muted">{d}</p></li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

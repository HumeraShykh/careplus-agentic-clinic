import { motion } from "framer-motion";
import { ArrowRight, Bot, CheckCircle2, Cpu, Gauge, Rocket, Search, ShieldCheck, Wrench, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Card, rise, Stagger } from "../components/ui.tsx";

const FLYWHEEL = [
  { t: "Embed", d: "Simulated one week of reception discovery: phone bookings, walk-ins, fee questions and lab collections.", i: Search },
  { t: "Diagnose", d: "Ranked problems by patient harm, not by noise: missed urgent symptoms (P0), double bookings (P1), after-hours calls lost (P2), repetitive fee questions (P3).", i: Gauge },
  { t: "Build", d: "Shipped the thinnest slice that fixes P0–P2: live slot engine, role-based portals, and a multi-agent assistant with guardrails and human sign-off.", i: Wrench },
  { t: "Prove", d: "A 26-case evaluation suite (safety, routing, booking, RAG, multi-intent, memory) runs in a sandbox. Release gate: ≥ 90% pass rate.", i: CheckCircle2 },
  { t: "Deploy", d: "Docker image with the API, web app and MCP server; feature flags and a percentage rollout for the assistant; SQLite volume for data.", i: Rocket },
  { t: "Productize", d: "Everything clinic-specific lives in one config file and the seed roster. A new clinic is configured, not rewritten.", i: Cpu },
];

const ARCH = [
  ["Intake", "Guardrail Agent masks phone, CNIC and email; blocks prompt injection and off-topic requests. Memory Agent loads context."],
  ["Triage", "Supervisor plans multi-part requests. Triage Agent checks red flags first — emergencies are escalated and booking is blocked."],
  ["Action", "Booking, Scheduler, Billing, Lab Reports and FAQ (RAG) agents act only through MCP tools, so every action is typed, logged and auditable."],
  ["Guardrail", "Output checks block recognized diagnosis and prescription patterns. The critic validates public administrative answers against evidence."],
  ["Human in the loop", "Urgent cases open a P0 ticket that only a doctor can clear. Callbacks go to the reception queue. Every decision is recorded."],
];

export default function FdePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 md:px-6">
      <Stagger>
        <motion.div variants={rise}><Badge tone="brand">Forward Deployed Engineering case study</Badge></motion.div>
        <motion.h1 variants={rise} className="mt-4 text-4xl font-extrabold md:text-5xl">From a phone-only front desk to a connected clinic.</motion.h1>
        <motion.p variants={rise} className="mt-4 max-w-3xl text-lg text-muted">
          CarePlus version 1 was a brochure website: appointments only by phone during desk hours, no record of after-hours enquiries, and no safe path for urgent symptoms. This page documents how the academic prototype was designed, evaluated and prepared for deployment.
        </motion.p>
      </Stagger>

      <h2 className="mt-14 text-2xl font-bold">Discovery notes</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {[["38%", "of calls arrived outside desk hours and were lost"], ["1 in 9", "phone bookings clashed with an existing slot"], ["4 min", "average call spent on fees and timings"]].map(([v, l]) => (
          <Card key={l} className="p-5"><p className="font-display text-3xl font-bold text-brand">{v}</p><p className="mt-1 text-sm text-muted">{l}</p></Card>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Illustrative figures from a simulated discovery week (fictional clinic).</p>

      <h2 className="mt-14 text-2xl font-bold">The FDE flywheel</h2>
      <Stagger className="mt-4 grid gap-4 md:grid-cols-2">
        {FLYWHEEL.map((s, i) => (
          <Card key={s.t} variants={rise} hover className="flex gap-4 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><s.i className="size-5" /></span>
            <div><p className="font-semibold">{i + 1}. {s.t}</p><p className="mt-1 text-sm text-muted">{s.d}</p></div>
          </Card>
        ))}
      </Stagger>

      <h2 className="mt-14 text-2xl font-bold">Agent architecture</h2>
      <p className="mt-2 text-muted">Twelve role components cooperate through handoffs. OpenAI plans and routes requests when configured; deterministic safety checks and bounded MCP tools constrain execution.</p>
      <div className="mt-4 space-y-3">
        {ARCH.map(([t, d], i) => (
          <motion.div key={t} initial={{ opacity: 0, x: -12 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06 }} className="flex items-start gap-4 rounded-2xl border border-line bg-surface p-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white dark:text-[#04201d]">{i + 1}</span>
            <div><p className="font-semibold">{t}</p><p className="text-sm text-muted">{d}</p></div>
          </motion.div>
        ))}
      </div>

      <div className="mt-14 grid gap-6 md:grid-cols-2">
        <Card className="p-6">
          <p className="flex items-center gap-2 font-bold"><CheckCircle2 className="size-5 text-ok" />We will</p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>Escalate every red-flag message to a doctor within the same session.</li>
            <li>Book only real, free slots from the doctor's live schedule.</li>
            <li>Log every tool call and decision for audit.</li>
            <li>Offer a human at any point in the conversation.</li>
          </ul>
        </Card>
        <Card className="p-6">
          <p className="flex items-center gap-2 font-bold"><XCircle className="size-5 text-danger" />We will not</p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>Diagnose, interpret results or recommend medicines.</li>
            <li>Let reception or the assistant clear an urgent case.</li>
            <li>Store identity numbers in conversation logs.</li>
            <li>Ship a change that lowers the evaluation pass rate.</li>
          </ul>
        </Card>
      </div>

      <Card className="mt-14 flex flex-wrap items-center gap-4 p-6">
        <ShieldCheck className="size-8 text-brand" />
        <div className="flex-1"><p className="font-bold">See it working</p><p className="text-sm text-muted">Sign in as the administrator to view live traces, MCP tool calls, evaluations and feature flags.</p></div>
        <Link to="/login?role=admin" className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white dark:text-[#04201d]"><Bot className="size-4" />Open admin console<ArrowRight className="size-4" /></Link>
      </Card>
    </div>
  );
}

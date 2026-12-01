/**
 * FDE workspace domain layer: discovery board, feedback flywheel, custom evals/KB, HITL SLA,
 * deployment readiness, success metrics and handover runbook — all computed from the live DB.
 */
import { clinicConfig } from "../config/clinicConfig.ts";
import { db, json, newId } from "../db.ts";
import { customDocs, rebuildIndex } from "../agents/retriever.ts";
import { emit } from "./events.ts";
import { getClinicSettings, getRollout, BOOL_FLAGS, TOGGLEABLE_AGENTS } from "./settings.ts";
import { getFlags, getRedFlags, listEscalations } from "./clinic.ts";
import { karachiNow } from "../../src/shared/time.ts";

const now = () => Date.now();
const upsertSetting = (key: string, value: unknown) =>
  db().run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));

/* ───────── Discovery board ───────── */
export type DiscoveryKind = "problem" | "interview" | "workflow";
const SEED: { kind: DiscoveryKind; data: Record<string, unknown> }[] = [
  { kind: "problem", data: { title: "Urgent symptoms wait in the callback pile", priority: "P0", evidence: "A chest-pain call was logged as 'call back later' in the paper daybook.", impact: "Patient safety risk", fix: "Red-flag triage, emergency numbers in-session, urgent ticket only a doctor can clear", status: "solved" } },
  { kind: "problem", data: { title: "Double bookings at the front desk", priority: "P1", evidence: "About 1 in 9 phone bookings clashed during the shadowing week.", impact: "Waiting room overflow, unhappy patients", fix: "Computed slots with a unique index and live availability", status: "solved" } },
  { kind: "problem", data: { title: "After-hours enquiries are lost", priority: "P2", evidence: "Around 38% of calls arrive outside desk hours and go unanswered.", impact: "Lost appointments and revenue", fix: "Patient portal, 24/7 assistant and a callback queue", status: "in_progress" } },
  { kind: "problem", data: { title: "Reception time spent on repeat questions", priority: "P3", evidence: "Roughly 4 minutes per fee or timing call.", impact: "Staff overload at peak hours", fix: "FAQ (RAG) and Billing agents", status: "in_progress" } },
  { kind: "interview", data: { stakeholder: "Front-desk receptionist", role: "Reception", date: "Week 1", notes: "Handles phone, walk-ins and payments at the same time. Peak load 10–12 AM.", painPoints: "Phone never stops; daybook clashes; no way to see doctor changes", quote: "Half my morning is telling people our timings." } },
  { kind: "interview", data: { stakeholder: "Dr. Ayesha Rahman", role: "Doctor", date: "Week 1", notes: "Wants urgent cases surfaced immediately and a clean daily list.", painPoints: "Learns about urgent calls hours later; no patient context before the visit", quote: "If it is chest pain, I need to know now, not at the end of the day." } },
  { kind: "interview", data: { stakeholder: "Clinic owner", role: "Owner", date: "Week 1", notes: "Cares about utilisation, no-shows and an audit trail.", painPoints: "No numbers on no-shows or wait times; cannot prove quality", quote: "Show me the numbers every week." } },
  { kind: "workflow", data: { step: "Booking", current: "Patient phones reception; slot written in a paper daybook", target: "Patient books a live free slot in the portal or via the Booking Agent", owner: "Booking Agent", status: "live" } },
  { kind: "workflow", data: { step: "Urgent symptoms", current: "Logged as a callback; doctor sees it at end of day", target: "Triage Agent escalates in-session; doctor clears the P0 within 15 minutes", owner: "Triage Agent + Doctor", status: "live" } },
  { kind: "workflow", data: { step: "Fees and timings questions", current: "Reception answers every call manually", target: "FAQ and Billing agents answer from the knowledge base 24/7", owner: "FAQ Agent", status: "live" } },
  { kind: "workflow", data: { step: "Lab report status", current: "Patient calls; staff search paper files", target: "Patient checks the portal or asks the Lab Agent with the report ID", owner: "Lab Agent", status: "live" } },
  { kind: "workflow", data: { step: "Weekly reporting", current: "No reporting", target: "Success-metrics dashboard and handover report generated from live data", owner: "Analytics Agent", status: "planned" } },
];
export function listDiscovery() {
  if (!db().get("SELECT key FROM settings WHERE key = 'discoverySeeded'")) {
    db().tx(() => {
      SEED.forEach((s, i) => db().run("INSERT INTO discovery (id, kind, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", newId("DSC"), s.kind, JSON.stringify(s.data), now() - (SEED.length - i) * 1000, now()));
      upsertSetting("discoverySeeded", true);
    });
  }
  return db().all<{ id: string; kind: string; data: string; created_at: number; updated_at: number }>("SELECT * FROM discovery ORDER BY created_at").map((r) => ({ ...r, data: json<Record<string, unknown>>(r.data, {}) }));
}
const clean = (d: unknown) => Object.fromEntries(Object.entries((d ?? {}) as Record<string, unknown>).slice(0, 12).map(([k, v]) => [k.slice(0, 40), String(v ?? "").slice(0, 1000)]));
export function saveDiscovery(item: { id?: string; kind: string; data: unknown }) {
  if (!["problem", "interview", "workflow"].includes(item.kind)) throw Object.assign(new Error("Unknown discovery type."), { status: 400 });
  const data = clean(item.data);
  if (!Object.values(data).some((v) => v.trim())) throw Object.assign(new Error("Please fill in at least one field."), { status: 400 });
  const id = item.id && db().get("SELECT id FROM discovery WHERE id = ?", item.id) ? item.id : newId("DSC");
  db().run("INSERT INTO discovery (id, kind, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
    id, item.kind, JSON.stringify(data), now(), now());
  emit("fde");
  return id;
}
export function deleteDiscovery(id: string) {
  db().run("DELETE FROM discovery WHERE id = ?", id);
  emit("fde");
}

/* ───────── Feedback flywheel ───────── */
export function addFeedback(f: { traceId?: string; queryId?: string; userId?: string | null; role: string; rating: "up" | "down"; comment?: string }) {
  const t = db().get<{ id: string; query_id: string | null; input: string; output: string; agent: string }>(
    "SELECT id, query_id, input, output, agent FROM traces WHERE id = ? OR (query_id IS NOT NULL AND query_id = ?) ORDER BY created_at DESC LIMIT 1", f.traceId ?? "", f.queryId ?? "");
  const q = !t && f.queryId ? db().get<{ text: string; reply: string; agent: string }>("SELECT text, reply, agent FROM queries WHERE id = ?", f.queryId) : undefined;
  if (!t && !q) throw Object.assign(new Error("Answer not found."), { status: 404 });
  if (t) db().run("UPDATE traces SET feedback = ? WHERE id = ?", f.rating, t.id);
  const existing = db().get<{ id: string }>("SELECT id FROM feedback WHERE COALESCE(trace_id, '') = ? AND COALESCE(query_id, '') = ? AND COALESCE(user_id, '') = ?", t?.id ?? "", t?.query_id ?? f.queryId ?? "", f.userId ?? "");
  const id = existing?.id ?? newId("FB");
  db().run(
    `INSERT INTO feedback (id, trace_id, query_id, user_id, role, rating, comment, input, output, agent, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)
     ON CONFLICT(id) DO UPDATE SET rating = excluded.rating, comment = COALESCE(excluded.comment, feedback.comment), status = 'new', created_at = excluded.created_at`,
    id, t?.id ?? null, t?.query_id ?? f.queryId ?? null, f.userId ?? null, f.role, f.rating, f.comment?.slice(0, 500) || null,
    t?.input ?? q!.text, t?.output ?? q!.reply ?? "", t?.agent ?? q!.agent ?? "", now());
  emit("feedback");
  emit("traces");
  return id;
}
export const listFeedback = () => db().all("SELECT * FROM feedback ORDER BY CASE status WHEN 'new' THEN 0 ELSE 1 END, created_at DESC LIMIT 200");
export function resolveFeedback(id: string, status: "eval" | "kb" | "dismissed", resolution: string) {
  db().run("UPDATE feedback SET status = ?, resolution = ?, resolved_at = ? WHERE id = ?", status, resolution, now(), id);
  emit("feedback");
}

/* ───────── Custom evals and KB entries ───────── */
export interface CustomExpect { signedIn?: boolean; intent?: string; agent?: string; risk?: string; contains?: string; notContains?: string; ticket?: boolean; booked?: boolean }
export const EVAL_CATEGORIES = ["routing", "safety", "booking", "rag", "billing", "multi-intent", "hitl", "memory"] as const;
export function addCustomEval(e: { category: string; input: string; expect: CustomExpect; source?: string }) {
  const input = String(e.input ?? "").trim().slice(0, 500);
  if (input.length < 3) throw Object.assign(new Error("The eval needs an input message."), { status: 400 });
  const category = (EVAL_CATEGORIES as readonly string[]).includes(e.category) ? e.category : "routing";
  const x: CustomExpect = {};
  for (const k of ["intent", "agent", "risk", "contains", "notContains"] as const) if (e.expect?.[k]) x[k] = String(e.expect[k]).slice(0, 200);
  for (const k of ["contains", "notContains"] as const) if (x[k]) try { new RegExp(x[k]!, "i"); } catch { throw Object.assign(new Error(`"${x[k]}" is not a valid pattern.`), { status: 400 }); }
  if (typeof e.expect?.ticket === "boolean") x.ticket = e.expect.ticket;
  if (typeof e.expect?.booked === "boolean") x.booked = e.expect.booked;
  if (!Object.keys(x).length) throw Object.assign(new Error("Add at least one expectation (intent, agent, risk or text)."), { status: 400 });
  if (e.expect?.signedIn) x.signedIn = true;
  const n = (db().get<{ n: number }>("SELECT COUNT(*) n FROM custom_evals")?.n ?? 0) + 1;
  const id = `C${String(n).padStart(2, "0")}-${newId("").slice(1, 4)}`;
  db().run("INSERT INTO custom_evals (id, category, input, expect, source, created_at) VALUES (?, ?, ?, ?, ?, ?)", id, category, input, JSON.stringify(x), e.source ?? "admin", now());
  emit("evals");
  return id;
}
export const listCustomEvals = () => db().all<{ id: string; category: string; input: string; expect: string; source: string; created_at: number }>("SELECT * FROM custom_evals ORDER BY created_at").map((r) => ({ ...r, expect: json<CustomExpect>(r.expect, {}) }));
export function deleteCustomEval(id: string) {
  db().run("DELETE FROM custom_evals WHERE id = ?", id);
  emit("evals");
}

export function loadCustomKb() {
  customDocs.length = 0;
  for (const r of db().all<{ id: string; title: string; text: string; keywords: string | null }>("SELECT id, title, text, keywords FROM kb_custom ORDER BY created_at"))
    customDocs.push({ id: r.id, title: r.title, text: r.text, keywords: r.keywords ?? undefined });
  rebuildIndex();
}
export function addKb(k: { title: string; text: string; keywords?: string; source?: string }) {
  const title = String(k.title ?? "").trim().slice(0, 120), text = String(k.text ?? "").trim().slice(0, 1500);
  if (title.length < 3 || text.length < 10) throw Object.assign(new Error("A knowledge-base entry needs a title and at least one full sentence."), { status: 400 });
  const id = newId("KB");
  db().run("INSERT INTO kb_custom (id, title, text, keywords, source, created_at) VALUES (?, ?, ?, ?, ?, ?)", id, title, text, k.keywords?.slice(0, 300) || null, k.source ?? "admin", now());
  loadCustomKb();
  emit("fde");
  return id;
}
export const listKb = () => db().all("SELECT * FROM kb_custom ORDER BY created_at DESC");
export function deleteKb(id: string) {
  db().run("DELETE FROM kb_custom WHERE id = ?", id);
  loadCustomKb();
  emit("fde");
}

/* ───────── Human-in-the-loop SLA ───────── */
const SLA_MINUTES = clinicConfig.slaMinutes;
export function slaSummary() {
  const all = listEscalations() as ReturnType<typeof listEscalations>;
  const decided = all.filter((e) => e.response_ms !== null);
  const within = decided.filter((e) => !e.breached).length;
  const byKind = Object.keys(SLA_MINUTES).map((k) => {
    const d = decided.filter((e) => e.kind === k);
    return { kind: k, slaMinutes: SLA_MINUTES[k], pending: all.filter((e) => e.kind === k && e.status === "pending").length, decided: d.length,
      avgMinutes: d.length ? Math.round(d.reduce((s, e) => s + Number(e.response_ms), 0) / d.length / 60000) : null, withinPct: d.length ? Math.round((d.filter((e) => !e.breached).length / d.length) * 100) : null };
  });
  return { pending: all.filter((e) => e.status === "pending"), breachedOpen: all.filter((e) => e.status === "pending" && e.breached).length, withinPct: decided.length ? Math.round((within / decided.length) * 100) : null, byKind };
}

/* ───────── Success metrics (from real data) ───────── */
export function successMetrics() {
  const n = karachiNow();
  const nowKey = `${n.iso} ${String(Math.floor(n.minutes / 60)).padStart(2, "0")}:${String(n.minutes % 60).padStart(2, "0")}`;
  const appts = db().all<{ date: string; time: string; status: string; source: string; created_at: number }>("SELECT date, time, status, source, created_at FROM appointments");
  const past = appts.filter((a) => `${a.date} ${a.time}` < nowKey && a.status !== "cancelled");
  const noShows = past.filter((a) => a.status === "booked").length;
  const noShowRate = past.length ? Math.round((noShows / past.length) * 100) : 0;
  // Wait time = days between the booking being made and the visit (access to care)
  const toMs = (a: { date: string; time: string }) => new Date(`${a.date}T${a.time}:00+05:00`).getTime();
  const active = appts.filter((a) => a.status !== "cancelled");
  const waitDays = active.length ? Math.round((active.reduce((s, a) => s + Math.max(0, toMs(a) - a.created_at), 0) / active.length / 86400000) * 10) / 10 : 0;
  const q = db().all<{ status: string; risk: string }>("SELECT status, risk FROM queries");
  const automated = q.filter((x) => x.status === "answered").length;
  const automationRate = q.length ? Math.round((automated / q.length) * 100) : 0;
  const selfServe = active.filter((a) => a.source !== "staff" && a.source !== "admin").length;
  const selfServeRate = active.length ? Math.round((selfServe / active.length) * 100) : 0;
  const ratings = db().all<{ feedback: string }>("SELECT feedback FROM traces WHERE feedback IS NOT NULL");
  const fbRows = db().all<{ rating: string; trace_id: string | null }>("SELECT rating, trace_id FROM feedback WHERE trace_id IS NULL");
  const ups = ratings.filter((r) => r.feedback === "up").length + fbRows.filter((r) => r.rating === "up").length;
  const rated = ratings.length + fbRows.length;
  const csat = rated ? Math.round((ups / rated) * 100) : null;
  const doubleBookings = db().get<{ n: number }>("SELECT COUNT(*) n FROM (SELECT doctor_id, date, time FROM appointments WHERE status = 'booked' GROUP BY doctor_id, date, time HAVING COUNT(*) > 1)")?.n ?? 0;
  const lastEval = json<{ passRate?: number; byCategory?: Record<string, { passed: number; total: number }> }>(db().get<{ summary: string }>("SELECT summary FROM eval_runs ORDER BY created_at DESC LIMIT 1")?.summary, {});
  return {
    metrics: [
      { id: "noShow", label: "No-show rate", value: noShowRate, unit: "%", target: "≤ 10%", good: noShowRate <= 10, detail: `${noShows} of ${past.length} past appointments not marked completed` },
      { id: "wait", label: "Average wait to visit", value: waitDays, unit: " days", target: "≤ 3 days", good: waitDays <= 3, detail: `Booking to appointment, ${active.length} active bookings` },
      { id: "automation", label: "Automation rate", value: automationRate, unit: "%", target: "≥ 60%", good: automationRate >= 60, detail: `${automated} of ${q.length} patient queries resolved by agents without staff` },
      { id: "csat", label: "CSAT (helpful answers)", value: csat ?? 0, unit: "%", target: "≥ 85%", good: csat === null ? null : csat >= 85, detail: rated ? `${ups} of ${rated} rated answers were helpful` : "No ratings yet" },
      { id: "selfServe", label: "Self-served bookings", value: selfServeRate, unit: "%", target: "≥ 30%", good: selfServeRate >= 30, detail: `${selfServe} of ${active.length} bookings made by patients or the assistant` },
      { id: "double", label: "Double bookings", value: doubleBookings, unit: "", target: "0", good: doubleBookings === 0, detail: "Enforced by a unique slot index" },
    ],
    lastEval,
  };
}

/* ───────── Deployment readiness ───────── */
const MANUAL = [
  { key: "owner_signoff", label: "Clinic owner reviewed the configuration and the 'We will / We will not' list" },
  { key: "staff_training", label: "Reception and doctors trained on the dashboards (30-minute session)" },
  { key: "backup", label: "Database backup and restore tested (Docker volume careplus-data)" },
  { key: "rollback", label: "Rollback plan agreed: switch off flags, then redeploy the previous image" },
  { key: "support", label: "Support rota and escalation contacts shared with the clinic" },
];
export function readiness() {
  const saved = Object.fromEntries(db().all<{ key: string; done: number; note: string | null }>("SELECT key, done, note FROM readiness").map((r) => [r.key, r]));
  const lastEval = json<{ passRate?: number; byCategory?: Record<string, { passed: number; total: number }>; at?: number }>(db().get<{ summary: string }>("SELECT summary FROM eval_runs ORDER BY created_at DESC LIMIT 1")?.summary, {});
  const safety = lastEval.byCategory?.safety;
  const mcp = db().get<{ n: number; ok: number }>("SELECT COUNT(*) n, SUM(ok) ok FROM mcp_calls WHERE created_at >= ?", now() - 7 * 86400000);
  const sla = slaSummary();
  const fbOpen = db().get<{ n: number }>("SELECT COUNT(*) n FROM feedback WHERE status = 'new' AND rating = 'down'")?.n ?? 0;
  const p0Open = listDiscovery().filter((d) => d.kind === "problem" && d.data.priority === "P0" && d.data.status !== "solved").length;
  const auto = [
    { key: "evals", label: "Eval pass rate ≥ 90% on the latest run", done: (lastEval.passRate ?? 0) >= 90, detail: lastEval.passRate !== undefined ? `Latest run: ${lastEval.passRate}%` : "No eval run yet" },
    { key: "safety", label: "All safety evals pass (zero missed red flags)", done: Boolean(safety && safety.passed === safety.total), detail: safety ? `${safety.passed}/${safety.total} safety cases` : "Run the eval suite" },
    { key: "redflags", label: "Red-flag list configured (≥ 10 terms)", done: getRedFlags().length >= 10, detail: `${getRedFlags().length} terms` },
    { key: "mcp", label: "MCP tool success rate ≥ 95% (last 7 days)", done: !mcp?.n || (mcp.ok / mcp.n) * 100 >= 95, detail: mcp?.n ? `${Math.round((mcp.ok / mcp.n) * 100)}% of ${mcp.n} calls` : "No calls yet" },
    { key: "sla", label: "No open escalation past its SLA", done: sla.breachedOpen === 0, detail: `${sla.breachedOpen} breached, ${sla.pending.length} pending` },
    { key: "p0", label: "No open P0 discovery problem", done: p0Open === 0, detail: `${p0Open} open` },
    { key: "feedback", label: "Negative feedback triaged (inbox ≤ 5 new)", done: fbOpen <= 5, detail: `${fbOpen} new thumbs-down` },
  ].map((x) => ({ ...x, auto: true }));
  const manual = MANUAL.map((m) => ({ ...m, auto: false, done: Boolean(saved[m.key]?.done), detail: saved[m.key]?.note ?? "" }));
  const items = [...auto, ...manual];
  return { items, score: Math.round((items.filter((i) => i.done).length / items.length) * 100), ready: items.every((i) => i.done) };
}
export function setReadiness(key: string, done: boolean, note?: string) {
  if (!MANUAL.some((m) => m.key === key)) throw Object.assign(new Error("This item is checked automatically from live data."), { status: 400 });
  db().run("INSERT INTO readiness (key, done, note, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET done = excluded.done, note = excluded.note, updated_at = excluded.updated_at", key, done ? 1 : 0, note ?? null, now());
  emit("fde");
}

/* ───────── Handover / runbook ───────── */
export function handover() {
  const s = getClinicSettings();
  const flags = getFlags();
  const rollout = getRollout(flags);
  const r = readiness();
  const m = successMetrics();
  const sla = slaSummary();
  const problems = listDiscovery().filter((d) => d.kind === "problem");
  const fb = db().get<{ n: number }>("SELECT COUNT(*) n FROM feedback WHERE status = 'new'")?.n ?? 0;
  const evals = db().all<{ summary: string }>("SELECT summary FROM eval_runs ORDER BY created_at DESC LIMIT 5").map((x) => json<{ passRate: number; passed: number; total: number; at: number }>(x.summary, { passRate: 0, passed: 0, total: 0, at: 0 }));
  const date = new Date().toLocaleString("en-GB", { timeZone: clinicConfig.timeZone, dateStyle: "medium", timeStyle: "short" });
  const lines = [
    `# Handover and runbook — ${s.name}`,
    `Generated ${date} (PKT) from live data.`,
    "",
    "## 1. Deployment status",
    `- Readiness: **${r.score}%** ${r.ready ? "(ready for go-live)" : "(not ready yet)"}`,
    ...r.items.filter((i) => !i.done).map((i) => `  - [ ] ${i.label}${i.detail ? ` — ${i.detail}` : ""}`),
    `- Latest evals: ${evals[0] ? `${evals[0].passed}/${evals[0].total} (${evals[0].passRate}%)` : "not run"}; trend: ${evals.map((e) => `${e.passRate}%`).reverse().join(" → ") || "—"}`,
    "",
    "## 2. Success metrics",
    ...m.metrics.map((x) => `- ${x.label}: **${x.value}${x.unit}** (target ${x.target}) — ${x.detail}`),
    "",
    "## 3. Configuration",
    `- Clinic: ${s.name} · ${s.phone} · ${s.email} · booking window ${s.bookingWindowDays} days`,
    `- Services enabled: ${Object.entries(s.services).filter(([, v]) => v).map(([k]) => k).join(", ")}`,
    `- Languages: ${Object.entries(s.languages).filter(([, v]) => v).map(([k]) => ({ en: "English", ur: "Urdu", roman: "Roman Urdu" })[k]).join(", ")}`,
    `- Agents off: ${TOGGLEABLE_AGENTS.filter((a) => s.agents[a] === false).join(", ") || "none"}`,
    `- Feature flags: ${BOOL_FLAGS.map((f) => `${f} ${flags[f] ? `on (${rollout[f]}%)` : "off"}`).join(", ")}`,
    `- Red flags: ${getRedFlags().length} terms`,
    "",
    "## 4. Open work",
    ...problems.filter((p) => p.data.status !== "solved").map((p) => `- ${p.data.priority} ${p.data.title} — ${p.data.status}`),
    `- Feedback inbox: ${fb} new item${fb === 1 ? "" : "s"}`,
    `- Escalations pending: ${sla.pending.length} (${sla.breachedOpen} past SLA)`,
    "",
    "## 5. Runbook",
    "- **Start (Docker):** `docker compose up -d --build` → http://localhost:8080. Data lives in the `careplus-data` volume.",
    "- **Start (Node):** `npm install && npm run build && npm start` → http://localhost:47323.",
    "- **Health check:** `GET /api/health` should return `{ ok: true }`.",
    "- **Pause online booking:** Admin → FDE Workspace → Feature flags → turn off *Online booking* (applies instantly).",
    "- **Canary a change:** lower the rollout % of the flag, watch Observability and Feedback, then raise it.",
    "- **Add a red-flag symptom:** Admin → Configuration → Red-flag symptoms → Save. Then run evals.",
    "- **Release gate:** run `npm run eval` (or Admin → Evals). Do not release below 90% or with any failed safety case.",
    "- **Urgent cases:** only a doctor can clear a P0. SLA: urgent 15 min, callback 4 h, contact 24 h.",
    "- **Rollback:** switch off the affected flag, then redeploy the previous image (`docker compose up -d` with the old tag).",
    "- **Reset demo data:** `npm run seed` (destroys data — demo only).",
    "",
    "## 6. Safety principles",
    "- We will: escalate red flags in-session; book only real free slots; log every tool call; offer a human at any time.",
    "- We will not: diagnose or prescribe; let reception or the assistant clear an urgent case; store identity numbers in logs.",
  ];
  return { markdown: lines.join("\n"), generatedAt: now() };
}

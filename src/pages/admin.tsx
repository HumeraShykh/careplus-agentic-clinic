import { motion } from "framer-motion";
import { Activity, Bot, CalendarDays, ClipboardCheck, Compass, Cpu, FileText, Flag, Gauge, Headset, LayoutDashboard, MessageSquareHeart, Pencil, Play, Plus, Search, ShieldAlert, SlidersHorizontal, Stethoscope, Timer, Trash2, Users, Workflow } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { AgentsFlow } from "./AgentsFlow.tsx";
import { ConfigPage, Discovery, FdeHome, FlagsPage } from "./fde/workspace1.tsx";
import { EvalsPage, FeedbackInbox, Handover, HitlPage, Observability, Readiness } from "./fde/workspace2.tsx";
import { SlaTimer } from "../components/Sla.tsx";
import { BarChart, Donut, HBars } from "../components/Charts.tsx";
import { TraceSteps } from "../components/ChatAssistant.tsx";
import { DashboardShell, type NavItem } from "../components/Layout.tsx";
import { Badge, Button, Card, cx, Empty, Input, Label, Modal, PageHeader, rise, Select, SkeletonList, Stagger, StatCard, statusLabel, statusTone, Tabs, Textarea, Toggle, useToast } from "../components/ui.tsx";
import { services } from "../data/clinic.ts";
import { api, ago, fmtDateTime } from "../lib/api.ts";
import { useApi } from "../lib/live.tsx";
import type { Appt, DoctorT, Escalation } from "../lib/types.ts";
import { prettyDate, prettyTime } from "../shared/time.ts";

function useNav(): NavItem[] {
  const e = useApi<Escalation[]>("/admin/escalations", ["escalations"]);
  const pending = (e.data ?? []).filter((x) => x.status === "pending").length;
  const fb = useApi<{ items: { status: string }[] }>("/admin/fde/feedback", ["feedback"]);
  const newFb = (fb.data?.items ?? []).filter((x) => x.status === "new").length;
  return [
    { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true, group: "Operations" },
    { to: "/admin/appointments", label: "Appointments", icon: CalendarDays, group: "Operations" },
    { to: "/admin/doctors", label: "Doctors", icon: Stethoscope, group: "Operations" },
    { to: "/admin/patients", label: "Patients", icon: Users, group: "Operations" },
    { to: "/admin/escalations", label: "Handoff queue", icon: Headset, badge: pending, group: "Operations" },
    { to: "/admin/fde", label: "Workspace home", icon: Compass, end: true, group: "FDE Workspace" },
    { to: "/admin/fde/discovery", label: "Discovery", icon: Search, group: "FDE Workspace" },
    { to: "/admin/fde/config", label: "Configuration", icon: SlidersHorizontal, group: "FDE Workspace" },
    { to: "/admin/fde/flags", label: "Feature flags", icon: Flag, group: "FDE Workspace" },
    { to: "/admin/fde/evals", label: "Evals", icon: ClipboardCheck, group: "FDE Workspace" },
    { to: "/admin/fde/observability", label: "Observability", icon: Activity, group: "FDE Workspace" },
    { to: "/admin/fde/feedback", label: "Feedback", icon: MessageSquareHeart, badge: newFb, group: "FDE Workspace" },
    { to: "/admin/fde/hitl", label: "Human in the loop", icon: Timer, group: "FDE Workspace" },
    { to: "/admin/fde/readiness", label: "Readiness & metrics", icon: Gauge, group: "FDE Workspace" },
    { to: "/admin/fde/handover", label: "Handover", icon: FileText, group: "FDE Workspace" },
    { to: "/admin/how-agents-work", label: "How the agents work", icon: Workflow, group: "Agents & MCP" },
    { to: "/admin/agents", label: "Agent registry", icon: Bot, group: "Agents & MCP" },
    { to: "/admin/mcp", label: "MCP tools", icon: Cpu, group: "Agents & MCP" },
  ];
}

export default function AdminApp() {
  const nav = useNav();
  return (
    <DashboardShell nav={nav} title="Administration">
      <Routes>
        <Route index element={<Overview />} />
        <Route path="appointments" element={<Appointments />} />
        <Route path="doctors" element={<Doctors />} />
        <Route path="patients" element={<Patients />} />
        <Route path="escalations" element={<Escalations />} />
        <Route path="agents" element={<Agents />} />
        <Route path="mcp" element={<McpTools />} />
        <Route path="evals" element={<Navigate to="/admin/fde/evals" replace />} />
        <Route path="settings" element={<Navigate to="/admin/fde/config" replace />} />
        <Route path="how-agents-work" element={<AgentsFlow />} />
        <Route path="fde" element={<FdeHome />} />
        <Route path="fde/discovery" element={<Discovery />} />
        <Route path="fde/config" element={<ConfigPage />} />
        <Route path="fde/flags" element={<FlagsPage />} />
        <Route path="fde/evals" element={<EvalsPage />} />
        <Route path="fde/observability" element={<Observability />} />
        <Route path="fde/feedback" element={<FeedbackInbox />} />
        <Route path="fde/hitl" element={<HitlPage />} />
        <Route path="fde/readiness" element={<Readiness />} />
        <Route path="fde/handover" element={<Handover />} />
        <Route path="*" element={<Empty title="Page not found" action={<Link to="/admin" className="text-brand">Back to overview</Link>} />} />
      </Routes>
    </DashboardShell>
  );
}

interface Analytics { kpis: Record<string, number | null>; intents: Record<string, number>; perDay: { date: string; chats: number; bookings: number }[]; byDoctor: Record<string, number>; bySource: Record<string, number>; insights: string[]; pendingEscalations?: number }

function Overview() {
  const { data, loading } = useApi<Analytics>("/admin/overview", ["appointments", "traces", "escalations", "queries"]);
  const k = data?.kpis ?? {};
  return (
    <>
      <PageHeader title="Clinic overview" subtitle="Live operations, assistant performance and patient demand." />
      <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active appointments" value={loading ? "…" : k.appointments} icon={<CalendarDays className="size-5" />} />
        <StatCard label="Assistant conversations" value={loading ? "…" : k.conversations} icon={<Bot className="size-5" />} tone="accent" hint={`${k.aiBookings ?? 0} booked by the assistant`} />
        <StatCard label="Pending handoffs" value={loading ? "…" : data?.pendingEscalations} icon={<Headset className="size-5" />} tone={data?.pendingEscalations ? "warn" : "ok"} />
        <StatCard label="Guardrail blocks" value={loading ? "…" : k.guardrailBlocks} icon={<ShieldAlert className="size-5" />} tone="danger" hint={`Avg latency ${k.avgLatencyMs ?? 0} ms`} />
      </Stagger>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card initial="hidden" animate="show" variants={rise} className="p-6">
          <div className="mb-5 flex items-center justify-between"><h2 className="font-bold">Last 7 days</h2><div className="flex gap-4 text-xs text-muted"><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand" />Appointments</span><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-accent/70" />Conversations</span></div></div>
          {data ? <BarChart data={data.perDay.map((d) => ({ label: prettyDate(d.date).split(" ").slice(0, 2).join(" "), value: d.bookings, value2: d.chats }))} /> : <SkeletonList rows={2} />}
        </Card>
        <Card initial="hidden" animate="show" variants={rise} className="p-6">
          <h2 className="mb-4 font-bold">Insights</h2>
          <p className="mb-3 text-xs text-muted">Generated by the Analytics Agent</p>
          <ul className="space-y-3">{(data?.insights ?? []).map((i) => <li key={i} className="flex gap-2 text-sm"><Activity className="mt-0.5 size-4 shrink-0 text-brand" />{i}</li>)}</ul>
        </Card>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-6"><h2 className="mb-4 font-bold">Bookings by doctor</h2>{data ? <HBars data={Object.entries(data.byDoctor).map(([label, value]) => ({ label, value }))} /> : <SkeletonList />}</Card>
        <Card className="p-6"><h2 className="mb-4 font-bold">Requests by intent</h2>{data && Object.keys(data.intents).length ? <HBars data={Object.entries(data.intents).map(([label, value]) => ({ label: statusLabel(label), value }))} /> : <p className="text-sm text-muted">No conversations yet.</p>}</Card>
        <Card className="flex flex-col items-center justify-center gap-4 p-6">
          <h2 className="self-start font-bold">Assistant quality</h2>
          <Donut value={Number(k.criticAvg ?? 100)} label="Critic score" />
          <p className="text-xs text-muted">Booking channels: {data ? Object.entries(data.bySource).map(([s, n]) => `${s} ${n}`).join(" · ") : "…"}</p>
        </Card>
      </div>
    </>
  );
}

function Appointments() {
  const toast = useToast();
  const [status, setStatus] = useState("booked");
  const [doctorId, setDoctorId] = useState("");
  const docs = useApi<DoctorT[]>("/admin/doctors", ["doctors"]);
  const { data, loading } = useApi<Appt[]>(`/admin/appointments?status=${status}&doctorId=${doctorId}`, ["appointments"]);
  const [cancel, setCancel] = useState<Appt | null>(null);
  return (
    <>
      <PageHeader title="All appointments" subtitle="Every booking across the clinic, updated live." />
      <div className="mb-5 flex flex-wrap gap-3">
        <Tabs tabs={[{ id: "booked", label: "Booked" }, { id: "completed", label: "Completed" }, { id: "cancelled", label: "Cancelled" }, { id: "", label: "All" }]} value={status} onChange={setStatus} />
        <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="w-auto" aria-label="Doctor"><option value="">All doctors</option>{(docs.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
      </div>
      <Card className="overflow-x-auto">
        {loading ? <div className="p-5"><SkeletonList /></div> : !data?.length ? <div className="p-5"><Empty title="No appointments" /></div> : (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs text-muted"><tr>{["Booking", "Patient", "Doctor", "Date & time", "Channel", "Status", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <motion.tbody initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.02 } } }}>
              {data.map((a) => (
                <motion.tr key={a.id} variants={rise} className="border-b border-line last:border-0 hover:bg-surface-2">
                  <td className="px-4 py-3 font-mono text-xs">{a.id}</td>
                  <td className="px-4 py-3">{a.patient_name}</td>
                  <td className="px-4 py-3">{a.doctor_name}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{prettyDate(a.date)} · {prettyTime(a.time)}</td>
                  <td className="px-4 py-3"><Badge tone={a.source === "assistant" ? "accent" : "neutral"}>{a.source}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge></td>
                  <td className="px-4 py-3 text-right">{a.status === "booked" && <Button size="sm" variant="ghost" onClick={() => setCancel(a)}>Cancel</Button>}</td>
                </motion.tr>
              ))}
            </motion.tbody>
          </table>
        )}
      </Card>
      <Modal open={Boolean(cancel)} onClose={() => setCancel(null)} title="Cancel appointment">
        <p className="text-sm text-muted">Cancel {cancel?.id} for {cancel?.patient_name} with {cancel?.doctor_name}?</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setCancel(null)}>Keep</Button><Button variant="danger" onClick={async () => { await api(`/admin/appointments/${cancel!.id}/cancel`, { body: {} }); toast("Appointment cancelled."); setCancel(null); }}>Cancel appointment</Button></div>
      </Modal>
    </>
  );
}

const EMPTY_DOC = { id: "", name: "", specialty: "", serviceId: "general", credentials: "", years: 5, bio: "", languages: "English, Urdu", active: true };
function Doctors() {
  const toast = useToast();
  const { data, loading } = useApi<DoctorT[]>("/admin/doctors", ["doctors", "appointments"]);
  const [form, setForm] = useState<typeof EMPTY_DOC | null>(null);
  const [del, setDel] = useState<DoctorT | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      const body = { ...form, years: Number(form.years), languages: form.languages.split(",").map((s) => s.trim()).filter(Boolean) };
      if (form.id) await api(`/admin/doctors/${form.id}`, { method: "PUT", body });
      else await api("/admin/doctors", { body: { ...body, id: undefined } });
      toast(form.id ? "Doctor updated." : "Doctor added. Default sessions created — the doctor can adjust availability.");
      setForm(null);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader title="Doctors" subtitle="Manage the clinical roster. Inactive doctors are hidden from booking." actions={<Button onClick={() => setForm({ ...EMPTY_DOC })}><Plus className="size-4" />Add doctor</Button>} />
      {loading ? <SkeletonList /> : (
        <Stagger className="grid gap-4 md:grid-cols-2">
          {(data ?? []).map((d) => (
            <Card key={d.id} variants={rise} hover className={cx("p-5", !d.active && "opacity-60")}>
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-semibold">{d.name}</p><p className="text-sm text-brand">{d.specialty}</p><p className="mt-1 text-xs text-muted">{d.credentials} · {d.years} years · {d.languages.join(", ")}</p></div>
                <Badge tone={d.active ? "ok" : "neutral"}>{d.active ? "Active" : "Inactive"}</Badge>
              </div>
              <p className="mt-3 text-xs text-muted">{d.shifts.length} weekly sessions · {d.upcoming ?? 0} upcoming bookings</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setForm({ id: d.id, name: d.name, specialty: d.specialty, serviceId: d.serviceId, credentials: d.credentials, years: d.years, bio: d.bio, languages: d.languages.join(", "), active: d.active })}><Pencil className="size-3.5" />Edit</Button>
                <Button size="sm" variant="ghost" onClick={async () => { await api(`/admin/doctors/${d.id}`, { method: "PUT", body: { active: !d.active } }); toast(d.active ? "Doctor deactivated." : "Doctor activated."); }}>{d.active ? "Deactivate" : "Activate"}</Button>
                <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDel(d)}><Trash2 className="size-3.5" />Remove</Button>
              </div>
            </Card>
          ))}
        </Stagger>
      )}
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "Edit doctor" : "Add doctor"} wide>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="d-name">Full name</Label><Input id="d-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Dr. Full Name" /></div>
            <div><Label htmlFor="d-spec">Specialty</Label><Input id="d-spec" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} placeholder="General Physician" /></div>
            <div><Label htmlFor="d-svc">Service</Label><Select id="d-svc" value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></div>
            <div><Label htmlFor="d-years">Years of experience</Label><Input id="d-years" type="number" min={0} value={form.years} onChange={(e) => setForm({ ...form, years: Number(e.target.value) })} /></div>
            <div><Label htmlFor="d-cred">Credentials</Label><Input id="d-cred" value={form.credentials} onChange={(e) => setForm({ ...form, credentials: e.target.value })} placeholder="MBBS, FCPS" /></div>
            <div><Label htmlFor="d-lang">Languages</Label><Input id="d-lang" value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label htmlFor="d-bio">Biography</Label><Textarea id="d-bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
            <div className="flex items-center gap-3 sm:col-span-2"><Toggle checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label="Active" /><span className="text-sm">Available for booking</span></div>
            <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button loading={busy} disabled={form.name.length < 3 || form.specialty.length < 3} onClick={save}>Save doctor</Button></div>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(del)} onClose={() => setDel(null)} title="Remove doctor">
        <p className="text-sm text-muted">Remove {del?.name}? If the doctor has upcoming bookings they will be deactivated instead, keeping history intact.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setDel(null)}>Cancel</Button><Button variant="danger" onClick={async () => { const r = await api<{ deactivated?: boolean }>(`/admin/doctors/${del!.id}`, { method: "DELETE" }); toast(r.deactivated ? "Doctor has bookings, so was deactivated." : "Doctor removed."); setDel(null); }}>Remove</Button></div>
      </Modal>
    </>
  );
}

function Patients() {
  const { data, loading } = useApi<{ id: string; name: string; email: string; phone: string | null; age: number | null; visits: number; created_at: number }[]>("/admin/patients", ["patients", "appointments"]);
  const [q, setQ] = useState("");
  const list = (data ?? []).filter((p) => `${p.name} ${p.email} ${p.phone}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader title="Patients" subtitle="Registered patient accounts." actions={<Input placeholder="Search patients" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />} />
      <Card className="overflow-x-auto">
        {loading ? <div className="p-5"><SkeletonList /></div> : (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs text-muted"><tr>{["Name", "Email", "Phone", "Age", "Visits", "Joined"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{list.map((p) => <tr key={p.id} className="border-b border-line last:border-0 hover:bg-surface-2"><td className="px-4 py-3 font-medium">{p.name}</td><td className="px-4 py-3">{p.email}</td><td className="px-4 py-3">{p.phone ?? "—"}</td><td className="px-4 py-3">{p.age ?? "—"}</td><td className="px-4 py-3">{p.visits}</td><td className="px-4 py-3 text-muted">{fmtDateTime(p.created_at)}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </>
  );
}

function Escalations() {
  const toast = useToast();
  const { data, loading } = useApi<Escalation[]>("/admin/escalations", ["escalations"]);
  const [tab, setTab] = useState<"pending" | "all">("pending");
  const [resolve, setResolve] = useState<Escalation | null>(null);
  const [note, setNote] = useState("");
  const list = (data ?? []).filter((e) => tab === "all" || e.status === "pending");
  const kind = (k: string) => ({ urgent: "Urgent (P0)", callback: "Callback", contact: "Contact form" } as Record<string, string>)[k] ?? k;
  return (
    <>
      <PageHeader title="Human handoff queue" subtitle="Callback requests and contact messages for reception. Urgent cases are cleared by a doctor (human-in-the-loop)." />
      <Tabs tabs={[{ id: "pending", label: "Pending", count: (data ?? []).filter((e) => e.status === "pending").length }, { id: "all", label: "All" }]} value={tab} onChange={setTab} />
      <div className="mt-5">
        {loading ? <SkeletonList /> : !list.length ? <Empty icon={<Headset className="size-6" />} title="Queue is clear" body="New handoffs from the assistant and website appear here instantly." /> : (
          <Stagger className="space-y-3">
            {list.map((e) => (
              <Card key={e.id} variants={rise} className={cx("p-5", e.kind === "urgent" && e.status === "pending" && "border-danger/30")}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={e.kind === "urgent" ? "danger" : e.kind === "callback" ? "accent" : "neutral"}>{kind(e.kind)}</Badge>
                  <p className="font-semibold">{e.patient_name ?? e.name ?? "Website visitor"}</p>
                  <span className="text-sm text-muted">{e.patient_phone ?? e.phone ?? ""}</span>
                  <span className="ml-auto flex items-center gap-2">{e.status === "pending" && <SlaTimer due={e.due_at} minutes={e.sla_minutes} />}<Badge tone={statusTone(e.status)}>{statusLabel(e.status)}</Badge></span>
                </div>
                <p className="mt-2 text-sm text-muted">{e.summary}</p>
                <p className="mt-1 text-xs text-muted">{e.id} · {ago(e.created_at)}{e.decided_by ? ` · ${e.decided_by}: ${e.decision_note || "resolved"}` : ""}</p>
                {e.status === "pending" && (e.kind === "urgent" ? <p className="mt-3 text-xs font-medium text-danger">Awaiting doctor review — only a doctor can clear an urgent case.</p> : <Button size="sm" className="mt-3" onClick={() => { setResolve(e); setNote(""); }}>Mark as resolved</Button>)}
              </Card>
            ))}
          </Stagger>
        )}
      </div>
      <Modal open={Boolean(resolve)} onClose={() => setResolve(null)} title="Resolve request">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called back, booked for Monday 10:00" />
        <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setResolve(null)}>Cancel</Button><Button onClick={async () => { try { await api(`/escalations/${resolve!.id}/decide`, { body: { decision: "resolve", note } }); toast("Request resolved."); setResolve(null); } catch (err) { toast((err as Error).message, "error"); } }}>Resolve</Button></div>
      </Modal>
    </>
  );
}

interface TraceRow { id: string; input: string; output: string; intent: string; agent: string; path: string[]; flags: { criticScore?: number; risk?: string; guardrail?: string[] }; ms: number; mode: string; feedback: string | null; created_at: number; user_name: string | null }
function Agents() {
  const agents = useApi<{ name: string; role: string; instructions: string; tools: string[]; handoffs: string[]; runs: number }[]>("/admin/agents", ["traces"]);
  const traces = useApi<TraceRow[]>("/admin/traces?limit=40", ["traces"]);
  const [open, setOpen] = useState<{ steps: any[]; path: string[]; ms: number; input: string; output: string } | null>(null);
  return (
    <>
      <PageHeader title="Agents & traces" subtitle="Twelve cooperating agents. Every reply is traced: thoughts, MCP tool calls, observations, handoffs, guardrails and critic score." />
      {agents.loading ? <SkeletonList /> : (
        <Stagger className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(agents.data ?? []).map((a) => (
            <Card key={a.name} variants={rise} hover className="p-5">
              <div className="flex items-center justify-between"><p className="flex items-center gap-2 font-semibold"><Bot className="size-4 text-brand" />{a.name}</p>{a.runs > 0 && <Badge tone="brand">{a.runs} runs</Badge>}</div>
              <p className="mt-2 text-sm text-muted">{a.role}</p>
              {a.tools.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{a.tools.map((t) => <span key={t} className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[11px]">{t}</span>)}</div>}
              {a.handoffs.length > 0 && <p className="mt-2 text-[11px] text-muted">Hands off to: {a.handoffs.join(", ")}</p>}
            </Card>
          ))}
        </Stagger>
      )}
      <h2 className="mt-10 mb-3 font-bold">Recent traces <Link to="/admin/fde/observability" className="ml-2 text-sm font-normal text-brand">Open observability →</Link></h2>
      <Card className="divide-y divide-line">
        {traces.loading ? <div className="p-5"><SkeletonList /></div> : !traces.data?.length ? <div className="p-5"><Empty title="No traces yet" body="Chat with the assistant to generate traces." /></div> : traces.data.map((t) => (
          <button key={t.id} onClick={async () => setOpen(await api(`/admin/traces/${t.id}`))} className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left text-sm transition hover:bg-surface-2 cursor-pointer">
            <span className="min-w-0 flex-1 truncate">{t.input}</span>
            <Badge>{t.intent}</Badge>
            {t.flags.risk === "escalate" && <Badge tone="danger">Urgent</Badge>}
            {t.flags.guardrail?.some((g) => g !== "pii_masked" && g !== "disclaimer_added") && <Badge tone="warn">Guardrail</Badge>}
            <span className="text-xs text-muted">{t.agent} · {t.ms} ms · {t.flags.criticScore !== undefined ? `${Math.round(t.flags.criticScore * 100)}%` : "—"} · {ago(t.created_at)}</span>
          </button>
        ))}
      </Card>
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title="Trace detail" wide>
        {open && (
          <div className="space-y-3 text-sm">
            <p><b>Input:</b> {open.input}</p>
            <p className="whitespace-pre-line"><b>Reply:</b> {open.output}</p>
            <TraceSteps steps={open.steps} path={open.path} ms={open.ms} />
          </div>
        )}
      </Modal>
    </>
  );
}

interface ToolT { name: string; title: string; description: string; inputSchema: { properties?: Record<string, { type?: string; description?: string }>; required?: string[] }; calls: number; okRate: number | null; avgMs: number | null }
function McpTools() {
  const tools = useApi<ToolT[]>("/admin/mcp/tools", ["mcp", "traces"]);
  const calls = useApi<{ id: number; tool: string; args: unknown; result: unknown; ok: number; ms: number; source: string; created_at: number }[]>("/admin/mcp/calls", ["mcp", "traces"]);
  const [sel, setSel] = useState<ToolT | null>(null);
  const [args, setArgs] = useState("{}");
  const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = (t: ToolT) => {
    setSel(t);
    setOut(null);
    const ex: Record<string, unknown> = {};
    for (const k of t.inputSchema.required ?? []) ex[k] = k.includes("doctor") ? "ayesha-rahman" : k.includes("patient") ? "u-patient" : k === "query" ? "dental" : "";
    setArgs(JSON.stringify(ex, null, 2));
  };
  return (
    <>
      <PageHeader title="MCP tools" subtitle="The clinic's capabilities exposed through a real Model Context Protocol server. Agents call these tools through an MCP client; external hosts (Claude Desktop, Cursor) can connect too." />
      <Card className="mb-6 p-5 text-sm">
        <p className="font-semibold">Connect an MCP client</p>
        <p className="mt-1 text-muted">HTTP: <code className="rounded bg-surface-2 px-1.5 py-0.5">{window.location.origin}/mcp</code> · stdio: <code className="rounded bg-surface-2 px-1.5 py-0.5">npm run mcp</code> — see docs/MCP.md.</p>
      </Card>
      {tools.loading ? <SkeletonList /> : (
        <Stagger className="grid gap-3 md:grid-cols-2">
          {(tools.data ?? []).map((t) => (
            <Card key={t.name} variants={rise} hover className="p-5">
              <div className="flex items-center justify-between gap-2"><p className="font-mono text-sm font-semibold">{t.name}</p><span className="text-xs text-muted">{t.calls} calls{t.okRate !== null ? ` · ${t.okRate}% ok · ${t.avgMs} ms` : ""}</span></div>
              <p className="mt-1 text-sm text-muted">{t.description}</p>
              <p className="mt-2 font-mono text-[11px] text-muted">{Object.keys(t.inputSchema.properties ?? {}).map((k) => `${k}${t.inputSchema.required?.includes(k) ? "*" : ""}`).join(", ") || "no arguments"}</p>
              <Button size="sm" variant="soft" className="mt-3" onClick={() => pick(t)}><Play className="size-3.5" />Try tool</Button>
            </Card>
          ))}
        </Stagger>
      )}
      <h2 className="mt-10 mb-3 font-bold">Recent MCP calls</h2>
      <Card className="divide-y divide-line">
        {(calls.data ?? []).slice(0, 25).map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-xs">
            <Badge tone={c.ok ? "ok" : "danger"}>{c.ok ? "ok" : "error"}</Badge>
            <span className="font-mono font-semibold">{c.tool}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-muted">{JSON.stringify(c.args)}</span>
            <span className="text-muted">{c.source} · {c.ms} ms · {ago(c.created_at)}</span>
          </div>
        ))}
        {!calls.loading && !calls.data?.length && <div className="p-5"><Empty title="No MCP calls yet" /></div>}
      </Card>
      <Modal open={Boolean(sel)} onClose={() => setSel(null)} title={`Call ${sel?.name ?? ""}`} wide>
        {sel && (
          <div className="space-y-3">
            <p className="text-sm text-muted">{sel.description}</p>
            <Label htmlFor="args">Arguments (JSON)</Label>
            <Textarea id="args" className="font-mono text-xs" value={args} onChange={(e) => setArgs(e.target.value)} />
            <Button loading={busy} onClick={async () => { setBusy(true); try { const r = await api("/admin/mcp/call", { body: { tool: sel.name, args: JSON.parse(args || "{}") } }); setOut(JSON.stringify(r, null, 2)); } catch (e) { setOut(String((e as Error).message)); } finally { setBusy(false); } }}><Play className="size-4" />Run</Button>
            {out && <pre className="scroll-thin max-h-72 overflow-auto rounded-xl bg-surface-2 p-3 text-xs">{out}</pre>}
          </div>
        )}
      </Modal>
    </>
  );
}

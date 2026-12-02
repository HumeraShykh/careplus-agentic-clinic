/** FDE Workspace: overview hub, discovery board, live clinic configuration, feature flags + staged rollout. */
import { motion } from "framer-motion";
import { ArrowRight, ClipboardCheck, Compass, Flag, Gauge, Lock, MessageSquareHeart, Pencil, Plus, RotateCcw, Save, Search, SlidersHorizontal, Timer, Trash2, FileText, Activity } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, cx, Empty, ErrorNote, Input, Label, Modal, PageHeader, rise, SectionTitle, Select, SkeletonList, Stagger, Tabs, Textarea, Toggle, useToast } from "../../components/ui.tsx";
import { api } from "../../lib/api.ts";
import { useApi } from "../../lib/live.tsx";

/* ───────── Workspace home ───────── */
export function FdeHome() {
  const r = useApi<{ score: number; items: { done: boolean }[]; metrics: { id: string; label: string; value: number; unit: string; good: boolean | null }[] }>("/admin/fde/readiness", ["fde", "evals", "escalations", "feedback", "appointments", "queries"]);
  const fb = useApi<{ items: { status: string }[] }>("/admin/fde/feedback", ["feedback"]);
  const ev = useApi<{ runs: { passRate: number }[]; custom: unknown[] }>("/admin/fde/evals", ["evals"]);
  const sla = useApi<{ pending: unknown[]; breachedOpen: number }>("/admin/fde/sla", ["escalations"]);
  const cards = [
    { to: "discovery", icon: Compass, title: "Discovery", body: "Problems found, stakeholder interviews and current-vs-target workflows.", stat: "Board" },
    { to: "config", icon: SlidersHorizontal, title: "Configuration", body: "Clinic name, hours, fees, services, languages and agents — live, no code.", stat: "Live" },
    { to: "flags", icon: Flag, title: "Feature flags", body: "Toggle features and roll them out to a percentage of users.", stat: "Rollout" },
    { to: "evals", icon: ClipboardCheck, title: "Evals", body: "Run the suite, track pass rate, add cases from real feedback.", stat: ev.data?.runs[0] ? `${ev.data.runs[0].passRate}%` : "Not run" },
    { to: "observability", icon: Activity, title: "Observability", body: "Every agent trace with latency, tool calls, errors and cost.", stat: "Traces" },
    { to: "feedback", icon: MessageSquareHeart, title: "Feedback flywheel", body: "Ratings from patients and doctors become evals or KB updates.", stat: `${(fb.data?.items ?? []).filter((x) => x.status === "new").length} new` },
    { to: "hitl", icon: Timer, title: "Human in the loop", body: "Escalation queue with SLA timers and response stats.", stat: sla.data ? `${sla.data.pending.length} pending` : "…" },
    { to: "readiness", icon: Gauge, title: "Readiness & metrics", body: "Go-live checklist and success metrics from real data.", stat: r.data ? `${r.data.score}% ready` : "…" },
    { to: "handover", icon: FileText, title: "Handover", body: "Generate the runbook and handover summary for the clinic.", stat: "Generate" },
  ];
  return (
    <>
      <PageHeader title="FDE Workspace" subtitle="Forward-deployed engineering in one place: discover the client's problems, configure the deployment, ship safely behind flags and evals, observe, learn from feedback and hand over." />
      {r.data && (
        <Stagger className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {r.data.metrics.slice(0, 4).map((m) => (
            <Card key={m.id} variants={rise} className="p-4">
              <p className="text-sm text-muted">{m.label}</p>
              <p className="mt-1 flex items-center gap-2 font-display text-2xl font-bold">{m.value}{m.unit}<span className={cx("size-2 rounded-full", m.good === null ? "bg-line" : m.good ? "bg-ok" : "bg-warn")} /></p>
            </Card>
          ))}
        </Stagger>
      )}
      <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <motion.div key={c.to} variants={rise}>
            <Link to={`/admin/fde/${c.to}`} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:border-brand/40">
              <div className="flex items-center justify-between"><span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><c.icon className="size-5" /></span><Badge>{c.stat}</Badge></div>
              <p className="mt-3 font-semibold">{c.title}</p>
              <p className="mt-1 flex-1 text-sm text-muted">{c.body}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand">Open<ArrowRight className="size-4 transition group-hover:translate-x-0.5" /></span>
            </Link>
          </motion.div>
        ))}
      </Stagger>
    </>
  );
}

/* ───────── Discovery board ───────── */
type DKind = "problem" | "interview" | "workflow";
interface DItem { id: string; kind: DKind; data: Record<string, string>; updated_at: number }
const FIELDS: Record<DKind, { key: string; label: string; long?: boolean; options?: string[] }[]> = {
  problem: [{ key: "title", label: "Problem" }, { key: "priority", label: "Priority", options: ["P0", "P1", "P2", "P3"] }, { key: "status", label: "Status", options: ["open", "in_progress", "solved"] }, { key: "evidence", label: "Evidence", long: true }, { key: "impact", label: "Impact" }, { key: "fix", label: "Planned fix", long: true }],
  interview: [{ key: "stakeholder", label: "Stakeholder" }, { key: "role", label: "Role", options: ["Patient", "Doctor", "Reception", "Owner", "Lab", "Other"] }, { key: "date", label: "When" }, { key: "notes", label: "Notes", long: true }, { key: "painPoints", label: "Pain points", long: true }, { key: "quote", label: "Key quote" }],
  workflow: [{ key: "step", label: "Workflow step" }, { key: "owner", label: "Owner (agent or person)" }, { key: "status", label: "Status", options: ["planned", "in_progress", "live"] }, { key: "current", label: "Current (before)", long: true }, { key: "target", label: "Target (after)", long: true }],
};
const P_TONE: Record<string, "danger" | "warn" | "accent" | "neutral"> = { P0: "danger", P1: "warn", P2: "accent", P3: "neutral" };
const S_TONE: Record<string, "ok" | "warn" | "neutral"> = { solved: "ok", live: "ok", in_progress: "warn", open: "neutral", planned: "neutral" };
const label = (s: string) => s.replace("_", " ").replace(/^./, (c) => c.toUpperCase());

export function Discovery() {
  const toast = useToast();
  const { data, loading, error } = useApi<DItem[]>("/admin/fde/discovery", ["fde"]);
  const [tab, setTab] = useState<DKind>("problem");
  const [edit, setEdit] = useState<{ id?: string; kind: DKind; data: Record<string, string> } | null>(null);
  const list = (data ?? []).filter((d) => d.kind === tab).sort((a, b) => (tab === "problem" ? String(a.data.priority).localeCompare(String(b.data.priority)) : 0));
  const save = async () => {
    try {
      await api("/admin/fde/discovery", { body: edit });
      toast("Saved to the discovery board.");
      setEdit(null);
    } catch (e) { toast((e as Error).message, "error"); }
  };
  const quickStatus = async (d: DItem, status: string) => { await api("/admin/fde/discovery", { body: { id: d.id, kind: d.kind, data: { ...d.data, status } } }); };
  const count = (k: DKind) => (data ?? []).filter((d) => d.kind === k).length;
  return (
    <>
      <PageHeader title="Discovery board" subtitle="What we learned embedding with the clinic. Rank problems by harm, record interviews, and map each workflow from today to the target." actions={<Button onClick={() => setEdit({ kind: tab, data: {} })}><Plus className="size-4" />Add {tab === "problem" ? "problem" : tab === "interview" ? "interview" : "workflow step"}</Button>} />
      <Tabs tabs={[{ id: "problem", label: "Problems", count: count("problem") }, { id: "interview", label: "Stakeholder interviews", count: count("interview") }, { id: "workflow", label: "Workflow map", count: count("workflow") }]} value={tab} onChange={setTab} />
      <div className="mt-5">
        {error ? <ErrorNote>{error}</ErrorNote> : loading ? <SkeletonList /> : !list.length ? <Empty icon={<Search className="size-6" />} title="Nothing here yet" body="Add what you find during discovery so the whole team works from the same facts." /> : tab === "workflow" ? (
          <Stagger className="space-y-3">
            {list.map((d) => (
              <Card key={d.id} variants={rise} className="p-5">
                <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{d.data.step}</p><Badge tone={S_TONE[d.data.status] ?? "neutral"}>{label(d.data.status ?? "planned")}</Badge><span className="text-xs text-muted">Owner: {d.data.owner || "—"}</span>
                  <span className="ml-auto flex gap-1"><Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setEdit(d)}><Pencil className="size-4" /></Button><Button size="sm" variant="ghost" aria-label="Delete" onClick={async () => { await api(`/admin/fde/discovery/${d.id}`, { method: "DELETE" }); toast("Removed."); }}><Trash2 className="size-4" /></Button></span></div>
                <div className="mt-3 grid items-stretch gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                  <div className="rounded-xl bg-surface-2 p-3"><p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Current</p><p className="mt-1 text-sm">{d.data.current}</p></div>
                  <div className="hidden place-items-center text-brand md:grid"><ArrowRight className="size-5" /></div>
                  <div className="rounded-xl border border-brand/30 bg-brand-soft/50 p-3"><p className="text-[11px] font-semibold uppercase tracking-wider text-brand">Target</p><p className="mt-1 text-sm">{d.data.target}</p></div>
                </div>
              </Card>
            ))}
          </Stagger>
        ) : (
          <Stagger className="grid gap-4 md:grid-cols-2">
            {list.map((d) => (
              <Card key={d.id} variants={rise} className="flex flex-col p-5">
                {tab === "problem" ? (
                  <>
                    <div className="flex items-start gap-2"><Badge tone={P_TONE[d.data.priority] ?? "neutral"}>{d.data.priority}</Badge><p className="min-w-0 flex-1 font-semibold">{d.data.title}</p></div>
                    <p className="mt-2 text-sm text-muted"><b className="text-ink">Evidence:</b> {d.data.evidence}</p>
                    {d.data.impact && <p className="mt-1 text-sm text-muted"><b className="text-ink">Impact:</b> {d.data.impact}</p>}
                    {d.data.fix && <p className="mt-1 text-sm text-muted"><b className="text-ink">Fix:</b> {d.data.fix}</p>}
                  </>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{d.data.stakeholder}</p><p className="text-xs text-muted">{d.data.role} · {d.data.date}</p></div></div>
                    {d.data.quote && <p className="mt-3 border-l-2 border-brand pl-3 text-sm italic">“{d.data.quote}”</p>}
                    <p className="mt-2 text-sm text-muted">{d.data.notes}</p>
                    {d.data.painPoints && <p className="mt-1 text-sm text-muted"><b className="text-ink">Pain points:</b> {d.data.painPoints}</p>}
                  </>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  {tab === "problem" && <Select aria-label="Status" value={d.data.status ?? "open"} onChange={(e) => quickStatus(d, e.target.value)} className="h-9 w-auto text-xs">{["open", "in_progress", "solved"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>}
                  <span className="ml-auto flex gap-1"><Button size="sm" variant="ghost" onClick={() => setEdit(d)}><Pencil className="size-4" />Edit</Button><Button size="sm" variant="ghost" aria-label="Delete" onClick={async () => { await api(`/admin/fde/discovery/${d.id}`, { method: "DELETE" }); toast("Removed."); }}><Trash2 className="size-4" /></Button></span>
                </div>
              </Card>
            ))}
          </Stagger>
        )}
      </div>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? "Edit item" : "Add to discovery board"} wide>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS[edit.kind].map((f) => (
              <div key={f.key} className={f.long ? "sm:col-span-2" : ""}>
                <Label htmlFor={`d-${f.key}`}>{f.label}</Label>
                {f.options ? <Select id={`d-${f.key}`} value={edit.data[f.key] ?? ""} onChange={(e) => setEdit({ ...edit, data: { ...edit.data, [f.key]: e.target.value } })}><option value="">Select…</option>{f.options.map((o) => <option key={o} value={o}>{label(o)}</option>)}</Select>
                  : f.long ? <Textarea id={`d-${f.key}`} value={edit.data[f.key] ?? ""} onChange={(e) => setEdit({ ...edit, data: { ...edit.data, [f.key]: e.target.value } })} />
                  : <Input id={`d-${f.key}`} value={edit.data[f.key] ?? ""} onChange={(e) => setEdit({ ...edit, data: { ...edit.data, [f.key]: e.target.value } })} />}
              </div>
            ))}
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save}><Save className="size-4" />Save</Button></div>
      </Modal>
    </>
  );
}

/* ───────── Live configuration ───────── */
interface Range { open: string; close: string }
interface Settings { name: string; tagline: string; phone: string; email: string; bookingWindowDays: number; hours: { key: string; ranges: Range[] }[]; fees: Record<string, string>; services: Record<string, boolean>; languages: Record<string, boolean>; agents: Record<string, boolean> }
interface ConfigRes { settings: Settings; services: { id: string; name: string }[]; toggleableAgents: string[]; lockedAgents: string[]; redFlags: string[] }
const DAY = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" } as Record<string, string>;
const LANG = { en: "English", ur: "Urdu (script)", roman: "Roman Urdu" } as Record<string, string>;

export function ConfigPage() {
  const toast = useToast();
  const { data, loading, reload } = useApi<ConfigRes>("/admin/fde/config", ["config"]);
  const [s, setS] = useState<Settings | null>(null);
  const [red, setRed] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (data && !dirty) { setS(structuredClone(data.settings)); setRed(data.redFlags.join(", ")); } }, [data, dirty]);
  if (loading || !s || !data) return <><PageHeader title="Clinic configuration" /><SkeletonList rows={4} /></>;
  const up = (patch: Partial<Settings>) => { setS({ ...s, ...patch }); setDirty(true); };
  const setRange = (day: string, i: number, k: keyof Range, v: string) => up({ hours: s.hours.map((h) => (h.key === day ? { ...h, ranges: h.ranges.map((r, j) => (j === i ? { ...r, [k]: v } : r)) } : h)) });
  const save = async () => {
    setBusy(true);
    try {
      await api("/admin/fde/config", { method: "PUT", body: { ...s, redFlags: red.split(",").map((x) => x.trim()).filter(Boolean) } });
      setDirty(false);
      toast("Configuration saved. The website, portal and agents are using it now.");
    } catch (e) { toast((e as Error).message, "error"); } finally { setBusy(false); }
  };
  const reset = async () => { await api("/admin/fde/config/reset", { body: {} }); setDirty(false); await reload(); toast("Restored the default configuration."); };
  return (
    <>
      <PageHeader title="Clinic configuration" subtitle="Configure, don't rewrite. Every change applies live to the website, all dashboards and the agents — no code change or redeploy." actions={<><Button variant="secondary" onClick={reset}><RotateCcw className="size-4" />Reset to defaults</Button><Button loading={busy} disabled={!dirty} onClick={save}><Save className="size-4" />Save changes</Button></>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="min-w-0 p-5 md:p-6">
          <SectionTitle title="Clinic profile" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label htmlFor="c-name">Clinic name</Label><Input id="c-name" value={s.name} onChange={(e) => up({ name: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label htmlFor="c-tag">Tagline</Label><Input id="c-tag" value={s.tagline} onChange={(e) => up({ tagline: e.target.value })} /></div>
            <div><Label htmlFor="c-ph">Reception phone</Label><Input id="c-ph" value={s.phone} onChange={(e) => up({ phone: e.target.value })} /></div>
            <div><Label htmlFor="c-em">Email</Label><Input id="c-em" type="email" value={s.email} onChange={(e) => up({ email: e.target.value })} /></div>
            <div><Label htmlFor="c-win">Online booking window (days)</Label><Input id="c-win" type="number" min={1} max={60} value={s.bookingWindowDays} onChange={(e) => up({ bookingWindowDays: Number(e.target.value) })} /></div>
          </div>
        </Card>
        <Card className="min-w-0 p-5 md:p-6">
          <SectionTitle title="Opening hours" subtitle="Shown on the website and used by the FAQ agent." />
          <div className="space-y-2">
            {s.hours.map((h) => (
              <div key={h.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2.5">
                <span className="w-24 text-sm font-medium">{DAY[h.key]}</span>
                {!h.ranges.length && <span className="text-sm text-muted">Closed</span>}
                {h.ranges.map((r, i) => (
                  <span key={i} className="flex items-center gap-1">
                    <Input type="time" aria-label={`${DAY[h.key]} opens`} value={r.open} onChange={(e) => setRange(h.key, i, "open", e.target.value)} className="h-9 w-[7.5rem] px-2" />
                    <span className="text-muted">–</span>
                    <Input type="time" aria-label={`${DAY[h.key]} closes`} value={r.close} onChange={(e) => setRange(h.key, i, "close", e.target.value)} className="h-9 w-[7.5rem] px-2" />
                  </span>
                ))}
                <span className="ml-auto flex gap-1">
                  {h.ranges.length < 2 && <Button size="sm" variant="ghost" aria-label="Add session" onClick={() => up({ hours: s.hours.map((x) => (x.key === h.key ? { ...x, ranges: [...x.ranges, { open: h.ranges.length ? "17:00" : "09:00", close: h.ranges.length ? "21:00" : "13:00" }] } : x)) })}><Plus className="size-4" /></Button>}
                  {h.ranges.length > 0 && <Button size="sm" variant="ghost" aria-label="Remove last session" onClick={() => up({ hours: s.hours.map((x) => (x.key === h.key ? { ...x, ranges: x.ranges.slice(0, -1) } : x)) })}><Trash2 className="size-4" /></Button>}
                </span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="min-w-0 p-5 md:p-6">
          <SectionTitle title="Specialties and fees" subtitle="Turning a service off hides its doctors from booking and the website." />
          <div className="space-y-2">
            {data.services.map((sv) => (
              <div key={sv.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-2.5">
                <Toggle checked={s.services[sv.id] !== false} onChange={(v) => up({ services: { ...s.services, [sv.id]: v } })} label={`${sv.name} enabled`} />
                <span className={cx("min-w-32 flex-1 text-sm font-medium", s.services[sv.id] === false && "text-muted line-through")}>{sv.name}</span>
                <Input aria-label={`${sv.name} fee`} value={s.fees[sv.id] ?? ""} onChange={(e) => up({ fees: { ...s.fees, [sv.id]: e.target.value } })} className="h-9 w-full sm:w-44" />
              </div>
            ))}
          </div>
        </Card>
        <div className="min-w-0 space-y-6">
          <Card className="p-5 md:p-6">
            <SectionTitle title="Languages" subtitle="Languages the assistant accepts. The interface stays in English." />
            <div className="flex flex-wrap gap-3">
              {Object.keys(LANG).map((l) => (
                <label key={l} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3">
                  <Toggle checked={s.languages[l] !== false} onChange={(v) => l !== "en" && up({ languages: { ...s.languages, [l]: v } })} label={LANG[l]} />
                  <span className="text-sm">{LANG[l]}</span>{l === "en" && <Lock className="size-3.5 text-muted" />}
                </label>
              ))}
            </div>
          </Card>
          <Card className="p-5 md:p-6">
            <SectionTitle title="Agents" subtitle="Switch an agent off and its requests go to the Handoff agent (a human)." />
            <div className="grid gap-2 sm:grid-cols-2">
              {data.toggleableAgents.map((a) => (
                <label key={a} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3"><Toggle checked={s.agents[a] !== false} onChange={(v) => up({ agents: { ...s.agents, [a]: v } })} label={a} /><span className="text-sm">{a}</span></label>
              ))}
              {data.lockedAgents.map((a) => <div key={a} className="flex min-h-11 items-center gap-3 rounded-xl border border-dashed border-line px-3 text-sm text-muted"><Lock className="size-4" />{a} <span className="text-xs">(always on — safety)</span></div>)}
            </div>
          </Card>
        </div>
        <Card className="min-w-0 p-5 md:p-6 xl:col-span-2">
          <SectionTitle title="Red-flag symptoms" subtitle="Comma-separated. Any match escalates to the duty doctor and blocks routine booking. Run evals after changing." />
          <Textarea value={red} onChange={(e) => { setRed(e.target.value); setDirty(true); }} className="min-h-28 text-xs" />
        </Card>
      </div>
      {dirty && (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sticky bottom-4 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-surface p-3 pl-5 shadow-xl">
          <p className="text-sm font-medium">You have unsaved changes.</p>
          <div className="flex gap-2"><Button variant="ghost" onClick={() => setDirty(false)}>Discard</Button><Button loading={busy} onClick={save}><Save className="size-4" />Save changes</Button></div>
        </motion.div>
      )}
    </>
  );
}

/* ───────── Feature flags + staged rollout ───────── */
const FLAG_INFO: Record<string, [string, string]> = {
  onlineBooking: ["Online booking", "Patients can book from the portal and the assistant. Turn off during maintenance."],
  aiAssistant: ["Virtual assistant", "The chat assistant on the website and in the patient portal."],
  criticAgent: ["Critic agent", "Score and repair every reply before it is sent."],
  labReportsPortal: ["Lab report lookup", "Allow the assistant to look up lab report status."],
  llmMode: ["LLM mode", "Enable OpenAI Supervisor planning, grounded FAQ generation and public-answer validation. Without a key or on failure, use the offline fallback."],
};
export function FlagsPage() {
  const toast = useToast();
  const { data, loading, setData } = useApi<{ flags: Record<string, boolean | number>; rollout: Record<string, number>; keys: string[] }>("/admin/fde/flags", ["config", "settings"]);
  const save = async (flags: Record<string, unknown>, rollout: Record<string, number> = {}) => {
    try {
      setData(await api("/admin/fde/flags", { method: "PUT", body: { flags, rollout } }));
      toast("Flag updated — applied live.");
    } catch (e) { toast((e as Error).message, "error"); }
  };
  return (
    <>
      <PageHeader title="Feature flags and staged rollout" subtitle="Ship safely: turn a feature on for a percentage of users first (each user lands in a stable bucket), watch observability and feedback, then roll out to everyone." />
      {loading || !data ? <SkeletonList /> : (
        <Stagger className="space-y-3">
          {data.keys.map((k) => {
            const on = Boolean(data.flags[k]);
            const pct = data.rollout[k] ?? 100;
            return (
              <Card key={k} variants={rise} className="p-5">
                <div className="flex flex-wrap items-start gap-4">
                  <Toggle checked={on} onChange={(v) => save({ [k]: v })} label={FLAG_INFO[k]?.[0] ?? k} />
                  <div className="min-w-0 flex-1"><p className="font-semibold">{FLAG_INFO[k]?.[0] ?? k} <span className="ml-1 font-mono text-xs font-normal text-muted">{k}</span></p><p className="text-sm text-muted">{FLAG_INFO[k]?.[1]}</p></div>
                  <Badge tone={!on ? "neutral" : pct === 100 ? "ok" : "warn"}>{!on ? "Off" : pct === 100 ? "On for everyone" : `Canary · ${pct}% of users`}</Badge>
                </div>
                <div className={cx("mt-4 flex flex-wrap items-center gap-3", !on && "opacity-50")}>
                  <span className="w-20 text-sm text-muted">Rollout</span>
                  <input type="range" min={0} max={100} step={5} disabled={!on} defaultValue={pct} key={`${k}-${pct}`} aria-label={`${k} rollout percent`} className="h-11 min-w-40 flex-1 accent-[var(--brand)]"
                    onPointerUp={(e) => save({}, { [k]: Number((e.target as HTMLInputElement).value) })} onKeyUp={(e) => save({}, { [k]: Number((e.target as HTMLInputElement).value) })} />
                  <span className="w-12 text-right font-display font-bold tabular-nums">{pct}%</span>
                  <div className="flex gap-1">{[10, 50, 100].map((p) => <Button key={p} size="sm" variant={p === pct ? "soft" : "ghost"} disabled={!on} onClick={() => save({}, { [k]: p })}>{p}%</Button>)}</div>
                </div>
              </Card>
            );
          })}
        </Stagger>
      )}
    </>
  );
}

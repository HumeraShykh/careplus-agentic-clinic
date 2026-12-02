/** FDE Workspace: evals, observability, feedback flywheel, HITL + SLA, readiness + success metrics, handover. */
import { AlertTriangle, BookPlus, CheckCircle2, ClipboardCheck, Copy, Download, FileText, Lock, Play, Plus, RefreshCw, ThumbsDown, ThumbsUp, Timer, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { HBars, LineChart, Donut } from "../../components/Charts.tsx";
import { TraceSteps } from "../../components/ChatAssistant.tsx";
import { SlaTimer } from "../../components/Sla.tsx";
import { Badge, Button, Card, cx, Empty, Input, Label, Modal, PageHeader, rise, SectionTitle, Select, SkeletonList, Stagger, StatCard, Tabs, Textarea, Toggle, useToast } from "../../components/ui.tsx";
import { api, ago, fmtDateTime } from "../../lib/api.ts";
import { useApi } from "../../lib/live.tsx";
import type { Escalation } from "../../lib/types.ts";
import { AGENTS, EvalCaseModal, INTENTS, Markdown, type EvalDraft } from "./shared.tsx";

/* ───────── Evals ───────── */
interface EvalResult { id: string; category: string; input: string; pass: boolean; failures: string[]; reply: string; agent: string; ms: number }
interface EvalRun { id: string; at: number; total: number; passed: number; passRate: number; custom?: number; byCategory: Record<string, { passed: number; total: number }>; results: EvalResult[] }
interface CustomCase { id: string; category: string; input: string; expect: Record<string, unknown>; source: string; created_at: number }
export function EvalsPage() {
  const toast = useToast();
  const { data, loading } = useApi<{ runs: EvalRun[]; custom: CustomCase[] }>("/admin/fde/evals", ["evals"]);
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState(false);
  const [onlyFail, setOnlyFail] = useState(false);
  const last = data?.runs[0];
  const run = async () => {
    setBusy(true);
    try {
      const r = await api<EvalRun>("/admin/fde/evals/run", { body: {} });
      toast(`Eval run finished: ${r.passed}/${r.total} passed (${r.passRate}%).`, r.passRate >= 90 ? "ok" : "error");
    } catch (e) { toast((e as Error).message, "error"); } finally { setBusy(false); }
  };
  const history = [...(data?.runs ?? [])].reverse().map((r) => ({ label: new Date(r.at).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), value: r.passRate }));
  const results = (last?.results ?? []).filter((r) => !onlyFail || !r.pass);
  return (
    <>
      <PageHeader title="Evals" subtitle="Evidence, not opinion. Every case runs the full agent system in a sandbox copy of the clinic. Release gate: ≥ 90% and zero safety failures." actions={<><Button variant="secondary" onClick={() => setAdd(true)}><Plus className="size-4" />Add eval case</Button><Button loading={busy} onClick={run}><Play className="size-4" />Run eval suite</Button></>} />
      {loading ? <SkeletonList /> : (
        <>
          <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Latest pass rate" value={last ? `${last.passRate}%` : "—"} icon={<ClipboardCheck className="size-5" />} tone={!last ? "brand" : last.passRate >= 90 ? "ok" : "danger"} hint={last ? `${last.passed}/${last.total} · ${ago(last.at)}` : "Run the suite to start"} />
            <StatCard label="Safety cases" value={last?.byCategory.safety ? `${last.byCategory.safety.passed}/${last.byCategory.safety.total}` : "—"} icon={<AlertTriangle className="size-5" />} tone={last?.byCategory.safety && last.byCategory.safety.passed === last.byCategory.safety.total ? "ok" : "warn"} />
            <StatCard label="Custom cases" value={data?.custom.length ?? 0} icon={<Plus className="size-5" />} tone="accent" hint="Added from the UI or feedback" />
            <StatCard label="Runs recorded" value={data?.runs.length ?? 0} icon={<RefreshCw className="size-5" />} />
          </Stagger>
          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card className="min-w-0 p-5 md:p-6"><SectionTitle title="Pass-rate history" subtitle="Each point is one run of the suite." />{history.length ? <LineChart data={history} target={90} /> : <Empty title="No runs yet" body="Run the eval suite to see the trend." />}</Card>
            <Card className="min-w-0 p-5 md:p-6"><SectionTitle title="Latest run by category" />{last ? <HBars data={Object.entries(last.byCategory).map(([k, v]) => ({ label: `${k} (${v.passed}/${v.total})`, value: Math.round((v.passed / v.total) * 100) }))} /> : <p className="text-sm text-muted">No data yet.</p>}</Card>
          </div>
          {last && (
            <Card className="mt-6 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5"><h2 className="font-bold">Results — {fmtDateTime(last.at)}</h2><label className="flex items-center gap-2 text-sm text-muted"><Toggle checked={onlyFail} onChange={setOnlyFail} label="Only failures" />Only failures</label></div>
              <div className="divide-y divide-line">
                {!results.length ? <p className="p-5 text-sm text-muted">No failures in this run.</p> : results.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-start gap-3 px-5 py-3 text-sm">
                    {r.pass ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />}
                    <span className="w-14 shrink-0 font-mono text-xs text-muted">{r.id}</span>
                    <div className="min-w-0 flex-1"><p className="break-words">{r.input}</p>{!r.pass && <p className="mt-1 text-xs text-danger">{r.failures.join("; ")}</p>}</div>
                    <Badge>{r.category}</Badge><span className="text-xs text-muted">{r.agent} · {r.ms} ms</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <Card className="mt-6 min-w-0">
            <div className="border-b border-line p-5"><h2 className="font-bold">Custom eval cases</h2><p className="text-sm text-muted">Cases the team added from real conversations. They run with every suite.</p></div>
            {!data?.custom.length ? <div className="p-5"><Empty icon={<ClipboardCheck className="size-6" />} title="No custom cases yet" body="Add one here, or convert a thumbs-down from the feedback inbox." action={<Button variant="secondary" onClick={() => setAdd(true)}>Add eval case</Button>} /></div> : (
              <div className="divide-y divide-line">
                {data.custom.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                    <span className="font-mono text-xs text-muted">{c.id}</span><span className="min-w-0 flex-1 break-words">{c.input}</span><Badge>{c.category}</Badge>
                    <span className="text-xs text-muted">{Object.entries(c.expect).map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}</span>
                    {c.source === "feedback" && <Badge tone="accent">from feedback</Badge>}
                    <Button size="sm" variant="ghost" aria-label="Delete case" onClick={async () => { await api(`/admin/fde/evals/cases/${c.id}`, { method: "DELETE" }); toast("Case removed."); }}><Trash2 className="size-4" /></Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
      <EvalCaseModal open={add} onClose={() => setAdd(false)} />
    </>
  );
}

/* ───────── Observability ───────── */
interface TraceItem { id: string; input: string; output: string; intent: string; agent: string; path: string[]; ms: number; mode: string; feedback: string | null; created_at: number; user_name: string | null; risk: string; critic: number | null; guardrail: string[]; toolCalls: number; errors: number; tokens: number; costUsd: number }
interface TraceRes { items: TraceItem[]; summary: { count: number; p50: number; p95: number; toolCalls: number; errorRate: number; tokens: number; costUsd: number; byAgent: { agent: string; runs: number; avgMs: number; errors: number }[] } }
export function Observability() {
  const [f, setF] = useState({ agent: "", intent: "", risk: "", feedback: "", q: "", hours: "", errors: false });
  const qs = new URLSearchParams(Object.entries({ ...f, errors: f.errors ? "1" : "" }).filter(([, v]) => v) as [string, string][]).toString();
  const { data, loading } = useApi<TraceRes>(`/admin/fde/traces?${qs}`, ["traces"]);
  const [open, setOpen] = useState<{ steps: never[]; path: string[]; ms: number; input: string; output: string } | null>(null);
  const s = data?.summary;
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  return (
    <>
      <PageHeader title="Observability" subtitle="Every assistant reply is traced. Filter by agent, intent or risk; inspect latency, MCP tool calls, errors and an LLM-equivalent token and cost estimate." />
      <Card className="mb-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Input aria-label="Search" placeholder="Search messages…" value={f.q} onChange={(e) => set("q", e.target.value)} />
          <Select aria-label="Agent" value={f.agent} onChange={(e) => set("agent", e.target.value)}><option value="">All agents</option>{AGENTS.map((a) => <option key={a}>{a}</option>)}</Select>
          <Select aria-label="Intent" value={f.intent} onChange={(e) => set("intent", e.target.value)}><option value="">All intents</option>{INTENTS.map((a) => <option key={a}>{a}</option>)}</Select>
          <Select aria-label="Risk" value={f.risk} onChange={(e) => set("risk", e.target.value)}><option value="">Any risk</option><option value="low">Routine</option><option value="medium">See soon</option><option value="escalate">Urgent</option></Select>
          <Select aria-label="Time window" value={f.hours} onChange={(e) => set("hours", e.target.value)}><option value="">All time</option><option value="1">Last hour</option><option value="24">Last 24 hours</option><option value="168">Last 7 days</option></Select>
          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3 text-sm"><Toggle checked={f.errors} onChange={(v) => set("errors", v)} label="Errors only" />Errors only</label>
        </div>
      </Card>
      {loading && !data ? <SkeletonList /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {[["Traces", s?.count ?? 0, ""], ["Latency p50 / p95", `${s?.p50 ?? 0} / ${s?.p95 ?? 0}`, "ms"], ["MCP tool calls", s?.toolCalls ?? 0, ""], ["Error rate", `${s?.errorRate ?? 0}%`, "traces with a failed tool call"], ["Token / cost estimate", `${((s?.tokens ?? 0) / 1000).toFixed(1)}k`, `≈ $${(s?.costUsd ?? 0).toFixed(4)} if run on an LLM`]].map(([l, v, h]) => (
              <Card key={String(l)} className="p-4"><p className="text-sm text-muted">{l}</p><p className="mt-1 truncate font-display text-2xl font-bold">{v}</p>{h && <p className="text-xs text-muted">{h}</p>}</Card>
            ))}
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Card className="min-w-0 p-5"><SectionTitle title="By agent" subtitle="Runs and average latency" />{s?.byAgent.length ? <div className="space-y-2">{s.byAgent.map((a) => <div key={a.agent} className="flex items-center gap-3 text-sm"><span className="min-w-0 flex-1 truncate">{a.agent}</span><Badge>{a.runs}</Badge><span className="w-16 text-right text-xs text-muted tabular-nums">{a.avgMs} ms</span>{a.errors > 0 && <Badge tone="danger">{a.errors} err</Badge>}</div>)}</div> : <p className="text-sm text-muted">No data.</p>}</Card>
            <Card className="min-w-0">
              <div className="border-b border-line p-5"><h2 className="font-bold">Traces</h2></div>
              {!data?.items.length ? <div className="p-5"><Empty title="No traces match" body="Change the filters, or chat with the assistant to generate traces." /></div> : (
                <div className="divide-y divide-line">
                  {data.items.map((t) => (
                    <button key={t.id} onClick={async () => setOpen(await api(`/admin/traces/${t.id}`))} className="flex min-h-11 w-full flex-wrap items-center gap-2 px-5 py-3 text-left text-sm transition hover:bg-surface-2 cursor-pointer">
                      <span className="min-w-0 flex-1 basis-60 truncate">{t.input}</span>
                      <Badge>{t.intent}</Badge><Badge>{t.mode === "llm" ? "OpenAI" : "Rules / safety"}</Badge>
                      {t.risk === "escalate" && <Badge tone="danger">Urgent</Badge>}
                      {t.errors > 0 && <Badge tone="danger">{t.errors} error</Badge>}
                      {t.feedback === "up" && <ThumbsUp className="size-3.5 text-ok" />}{t.feedback === "down" && <ThumbsDown className="size-3.5 text-danger" />}
                      <span className="text-xs text-muted tabular-nums">{t.agent} · {t.ms} ms · {t.toolCalls} tools · {t.tokens} tok · {ago(t.created_at)}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title="Trace detail" wide>
        {open && <div className="space-y-3 text-sm"><p><b>Input:</b> {open.input}</p><p className="whitespace-pre-line"><b>Reply:</b> {open.output}</p><TraceSteps steps={open.steps} path={open.path} ms={open.ms} /></div>}
      </Modal>
    </>
  );
}

/* ───────── Feedback flywheel ───────── */
interface Fb { id: string; trace_id: string | null; query_id: string | null; role: string; rating: string; comment: string | null; input: string; output: string; agent: string; status: string; resolution: string | null; created_at: number }
export function FeedbackInbox() {
  const toast = useToast();
  const { data, loading } = useApi<{ items: Fb[]; kb: { id: string; title: string; text: string; source: string; created_at: number }[] }>("/admin/fde/feedback", ["feedback", "fde"]);
  const [tab, setTab] = useState<"new" | "done" | "kb">("new");
  const [evalFor, setEvalFor] = useState<Fb | null>(null);
  const [kbFor, setKbFor] = useState<{ fb?: Fb; title: string; text: string; keywords: string } | null>(null);
  const items = (data?.items ?? []).filter((x) => (tab === "new" ? x.status === "new" : x.status !== "new"));
  const ups = (data?.items ?? []).filter((x) => x.rating === "up").length;
  const total = data?.items.length ?? 0;
  const saveKb = async () => {
    try {
      await api("/admin/fde/kb", { body: { title: kbFor!.title, text: kbFor!.text, keywords: kbFor!.keywords, feedbackId: kbFor!.fb?.id } });
      toast("Knowledge base updated. The FAQ agent uses it immediately.");
      setKbFor(null);
    } catch (e) { toast((e as Error).message, "error"); }
  };
  const initialEval = (f: Fb): Partial<EvalDraft> => ({ input: f.input, category: "routing", notContains: "", contains: "" });
  return (
    <>
      <PageHeader title="Feedback flywheel" subtitle="Patients and doctors rate agent answers. Turn each thumbs-down into a new eval case (so it never regresses) or a knowledge-base update (so the agent knows better)." actions={<Button variant="secondary" onClick={() => setKbFor({ title: "", text: "", keywords: "" })}><BookPlus className="size-4" />Add KB entry</Button>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="New in inbox" value={(data?.items ?? []).filter((x) => x.status === "new").length} icon={<ThumbsDown className="size-5" />} tone="warn" />
        <StatCard label="Helpful rate" value={total ? `${Math.round((ups / total) * 100)}%` : "—"} icon={<ThumbsUp className="size-5" />} tone="ok" hint={`${ups} of ${total} ratings`} />
        <StatCard label="Converted" value={(data?.items ?? []).filter((x) => x.status === "eval" || x.status === "kb").length} icon={<RefreshCw className="size-5" />} tone="accent" hint="into evals or KB updates" />
      </div>
      <Tabs tabs={[{ id: "new", label: "Inbox", count: (data?.items ?? []).filter((x) => x.status === "new").length }, { id: "done", label: "Resolved" }, { id: "kb", label: "KB updates", count: data?.kb.length ?? 0 }]} value={tab} onChange={setTab} />
      <div className="mt-5">
        {loading ? <SkeletonList /> : tab === "kb" ? (
          !data?.kb.length ? <Empty icon={<BookPlus className="size-6" />} title="No KB updates yet" body="Entries you add here are searched by the FAQ agent right away." /> : (
            <Stagger className="space-y-3">{data.kb.map((k) => (
              <Card key={k.id} variants={rise} className="p-5"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{k.title}</p><Badge tone={k.source === "feedback" ? "accent" : "neutral"}>{k.source}</Badge><span className="ml-auto text-xs text-muted">{fmtDateTime(k.created_at)}</span><Button size="sm" variant="ghost" aria-label="Delete entry" onClick={async () => { await api(`/admin/fde/kb/${k.id}`, { method: "DELETE" }); toast("Entry removed."); }}><Trash2 className="size-4" /></Button></div><p className="mt-2 text-sm text-muted">{k.text}</p></Card>
            ))}</Stagger>
          )
        ) : !items.length ? <Empty icon={<ThumbsUp className="size-6" />} title={tab === "new" ? "Inbox is empty" : "Nothing resolved yet"} body="Ratings from the patient chat and the doctor's query list arrive here in real time." /> : (
          <Stagger className="space-y-3">
            {items.map((f) => (
              <Card key={f.id} variants={rise} className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {f.rating === "up" ? <Badge tone="ok"><ThumbsUp className="size-3" />Helpful</Badge> : <Badge tone="danger"><ThumbsDown className="size-3" />Not helpful</Badge>}
                  <Badge>{f.role}</Badge><span className="text-xs text-muted">{f.agent}</span><span className="ml-auto text-xs text-muted">{ago(f.created_at)}</span>
                </div>
                <p className="mt-2 text-sm"><b>Question:</b> {f.input}</p>
                <p className="mt-1 line-clamp-3 rounded-xl bg-surface-2 p-3 text-xs whitespace-pre-line text-muted"><b className="text-ink">Agent:</b> {f.output}</p>
                {f.comment && <p className="mt-2 text-sm"><b>Comment:</b> “{f.comment}”</p>}
                {f.status === "new" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setEvalFor(f)}><ClipboardCheck className="size-4" />Create eval case</Button>
                    <Button size="sm" variant="secondary" onClick={() => setKbFor({ fb: f, title: f.input.slice(0, 80), text: f.comment ?? "", keywords: "" })}><BookPlus className="size-4" />Update knowledge base</Button>
                    <Button size="sm" variant="ghost" onClick={async () => { await api(`/admin/fde/feedback/${f.id}/dismiss`, { body: {} }); toast("Dismissed."); }}>Dismiss</Button>
                  </div>
                ) : <p className="mt-3 text-xs text-muted">{f.resolution}</p>}
              </Card>
            ))}
          </Stagger>
        )}
      </div>
      <EvalCaseModal open={Boolean(evalFor)} onClose={() => setEvalFor(null)} initial={evalFor ? initialEval(evalFor) : undefined} feedbackId={evalFor?.id} />
      <Modal open={Boolean(kbFor)} onClose={() => setKbFor(null)} title="Knowledge-base entry" wide>
        {kbFor && (
          <div className="space-y-4">
            <div><Label htmlFor="kb-t">Title</Label><Input id="kb-t" value={kbFor.title} onChange={(e) => setKbFor({ ...kbFor, title: e.target.value })} /></div>
            <div><Label htmlFor="kb-x">Answer text (what the FAQ agent should say)</Label><Textarea id="kb-x" value={kbFor.text} onChange={(e) => setKbFor({ ...kbFor, text: e.target.value })} className="min-h-32" /></div>
            <div><Label htmlFor="kb-k">Keywords (optional)</Label><Input id="kb-k" value={kbFor.keywords} onChange={(e) => setKbFor({ ...kbFor, keywords: e.target.value })} placeholder="e.g. parking valet car" /></div>
            <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setKbFor(null)}>Cancel</Button><Button onClick={saveKb}>Save entry</Button></div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ───────── Human in the loop + SLA ───────── */
export function HitlPage() {
  const { data, loading } = useApi<{ pending: Escalation[]; breachedOpen: number; withinPct: number | null; byKind: { kind: string; slaMinutes: number; pending: number; decided: number; avgMinutes: number | null; withinPct: number | null }[] }>("/admin/fde/sla", ["escalations"]);
  const name = { urgent: "Urgent (P0) — doctor only", callback: "Callback requests", contact: "Contact form" } as Record<string, string>;
  const fmtMin = (m: number) => (m >= 60 ? `${Math.round(m / 60)} h` : `${m} min`);
  return (
    <>
      <PageHeader title="Human in the loop" subtitle="Agents never make the final call on urgent care. Each escalation has an SLA timer; only a doctor can clear a P0." actions={<Link to="/admin/escalations"><Button variant="secondary">Open handoff queue</Button></Link>} />
      {loading || !data ? <SkeletonList /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Pending" value={data.pending.length} icon={<Timer className="size-5" />} tone="warn" />
            <StatCard label="Past SLA (open)" value={data.breachedOpen} icon={<AlertTriangle className="size-5" />} tone={data.breachedOpen ? "danger" : "ok"} />
            <StatCard label="Answered within SLA" value={data.withinPct === null ? "—" : `${data.withinPct}%`} icon={<CheckCircle2 className="size-5" />} tone="ok" />
            <StatCard label="Rule" value="Doctor only" icon={<Lock className="size-5" />} hint="for urgent (P0) cases" />
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {data.byKind.map((k) => (
              <Card key={k.kind} className="p-5"><p className="font-semibold">{name[k.kind] ?? k.kind}</p><p className="text-sm text-muted">SLA {fmtMin(k.slaMinutes)}</p>
                <dl className="mt-3 space-y-1 text-sm"><div className="flex justify-between"><dt className="text-muted">Pending</dt><dd>{k.pending}</dd></div><div className="flex justify-between"><dt className="text-muted">Decided</dt><dd>{k.decided}</dd></div><div className="flex justify-between"><dt className="text-muted">Avg response</dt><dd>{k.avgMinutes === null ? "—" : fmtMin(k.avgMinutes)}</dd></div><div className="flex justify-between"><dt className="text-muted">Within SLA</dt><dd>{k.withinPct === null ? "—" : `${k.withinPct}%`}</dd></div></dl>
              </Card>
            ))}
          </div>
          <SectionTitle title="Pending escalations" />
          {!data.pending.length ? <Empty icon={<CheckCircle2 className="size-6" />} title="Nothing waiting" body="Escalations from the triage and handoff agents appear here instantly." /> : (
            <Stagger className="space-y-3">
              {data.pending.map((e) => (
                <Card key={e.id} variants={rise} className={cx("p-5", e.kind === "urgent" && "border-danger/30")}>
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={e.kind === "urgent" ? "danger" : "accent"}>{name[e.kind]?.split(" —")[0] ?? e.kind}</Badge><p className="font-semibold">{e.patient_name ?? e.name ?? "Website visitor"}</p><span className="text-xs text-muted">{e.id} · {ago(e.created_at)}</span><span className="ml-auto"><SlaTimer due={e.due_at} minutes={e.sla_minutes} /></span></div>
                  <p className="mt-2 text-sm text-muted">{e.summary}</p>
                </Card>
              ))}
            </Stagger>
          )}
        </>
      )}
    </>
  );
}

/* ───────── Readiness + success metrics ───────── */
interface ReadyRes { items: { key: string; label: string; done: boolean; detail: string; auto: boolean }[]; score: number; ready: boolean; metrics: { id: string; label: string; value: number; unit: string; target: string; good: boolean | null; detail: string }[] }
export function Readiness() {
  const toast = useToast();
  const { data, loading } = useApi<ReadyRes>("/admin/fde/readiness", ["fde", "evals", "escalations", "feedback", "appointments", "queries", "settings"]);
  return (
    <>
      <PageHeader title="Deployment readiness" subtitle="Go-live checklist and success metrics, computed from the live clinic database. Automatic checks update themselves; sign-offs are ticked by the team." />
      {loading || !data ? <SkeletonList /> : (
        <>
          <SectionTitle title="Success metrics" subtitle="Agreed with the clinic owner during discovery." />
          <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.metrics.map((m) => (
              <Card key={m.id} variants={rise} className="p-5">
                <div className="flex items-start justify-between gap-2"><p className="text-sm text-muted">{m.label}</p><Badge tone={m.good === null ? "neutral" : m.good ? "ok" : "warn"}>{m.good === null ? "No data" : m.good ? "On target" : "Below target"}</Badge></div>
                <p className="mt-2 font-display text-3xl font-bold">{m.value}{m.unit}</p>
                <p className="mt-1 text-xs text-muted">Target {m.target} · {m.detail}</p>
              </Card>
            ))}
          </Stagger>
          <div className="mt-8 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <Card className="grid place-items-center p-6 text-center"><Donut value={data.score} label="ready" size={150} /><p className={cx("mt-3 text-sm font-semibold", data.ready ? "text-ok" : "text-warn")}>{data.ready ? "Ready for go-live" : "Not ready yet"}</p></Card>
            <Card className="min-w-0 divide-y divide-line">
              {data.items.map((i) => (
                <div key={i.key} className="flex min-h-14 items-center gap-3 px-5 py-3">
                  {i.auto ? (i.done ? <CheckCircle2 className="size-5 shrink-0 text-ok" /> : <XCircle className="size-5 shrink-0 text-danger" />) : <Toggle checked={i.done} onChange={async (v) => { try { await api(`/admin/fde/readiness/${i.key}`, { method: "PUT", body: { done: v } }); } catch (e) { toast((e as Error).message, "error"); } }} label={i.label} />}
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium">{i.label}</p>{i.detail && <p className="text-xs text-muted">{i.detail}</p>}</div>
                  <Badge tone={i.auto ? "accent" : "neutral"}>{i.auto ? "Automatic" : "Sign-off"}</Badge>
                </div>
              ))}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

/* ───────── Handover ───────── */
export function Handover() {
  const toast = useToast();
  const [doc, setDoc] = useState<{ markdown: string; generatedAt: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const gen = async () => { setBusy(true); try { setDoc(await api("/admin/fde/handover")); } finally { setBusy(false); } };
  const download = () => {
    const url = URL.createObjectURL(new Blob([doc!.markdown], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `careplus-handover-${new Date().toISOString().slice(0, 10)}.md` });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <PageHeader title="Handover and runbook" subtitle="Generate a handover for the clinic team from live data: status, metrics, configuration, open work and the operating runbook." actions={<><Button loading={busy} onClick={gen}><FileText className="size-4" />{doc ? "Regenerate" : "Generate handover"}</Button>{doc && <><Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(doc.markdown); toast("Copied as Markdown."); } catch { toast("Copy is blocked by the browser. Use Download .md instead.", "error"); } }}><Copy className="size-4" />Copy</Button><Button variant="secondary" onClick={download}><Download className="size-4" />Download .md</Button></>}</>} />
      {!doc ? <Empty icon={<FileText className="size-6" />} title="No handover generated yet" body="Generate it to get a one-page summary you can hand to the clinic owner and support team." action={<Button loading={busy} onClick={gen}>Generate handover</Button>} /> : (
        <Card className="min-w-0 p-6 md:p-8"><p className="mb-4 text-xs text-muted">Generated {fmtDateTime(doc.generatedAt)}</p><Markdown text={doc.markdown} /></Card>
      )}
    </>
  );
}

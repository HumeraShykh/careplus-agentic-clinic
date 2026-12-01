import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CalendarDays, CheckCircle2, ClipboardList, Clock, FlaskConical, LayoutDashboard, MessageSquareWarning, Plus, ThumbsDown, ThumbsUp, Trash2, Users } from "lucide-react";
import { SlaTimer } from "../components/Sla.tsx";
import { useEffect, useState } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { TraceSteps } from "../components/ChatAssistant.tsx";
import { DashboardShell, type NavItem } from "../components/Layout.tsx";
import { Badge, Button, Card, cx, Empty, ErrorNote, Input, Label, Modal, PageHeader, rise, Select, SkeletonList, Stagger, StatCard, statusLabel, statusTone, Tabs, Textarea, useToast } from "../components/ui.tsx";
import { api, ago, fmtDateTime } from "../lib/api.ts";
import { useApi } from "../lib/live.tsx";
import type { Appt, DoctorT, Escalation, Lab, Query, SlotT } from "../lib/types.ts";
import { prettyDate, prettyTime } from "../shared/time.ts";
import type { DayKey, DoctorShift } from "../types/clinic.ts";

const LAB_TESTS = ["CBC", "Fasting glucose", "Lipid profile", "HbA1c", "Thyroid (TSH)", "Vitamin D", "Urine routine", "ECG"];

function useNav(): NavItem[] {
  const q = useApi<Query[]>("/doctor/queries", ["queries", "escalations"]);
  const e = useApi<Escalation[]>("/doctor/escalations", ["escalations"]);
  const open = (q.data ?? []).filter((x) => x.status === "open" || x.status === "urgent").length;
  const urgent = (e.data ?? []).filter((x) => x.status === "pending").length;
  return [
    { to: "/doctor", label: "Today", icon: LayoutDashboard, end: true },
    { to: "/doctor/appointments", label: "Appointments", icon: CalendarDays },
    { to: "/doctor/queries", label: "Patient queries", icon: MessageSquareWarning, badge: open + urgent },
    { to: "/doctor/availability", label: "Availability", icon: Clock },
    { to: "/doctor/labs", label: "Lab reports", icon: FlaskConical },
  ];
}

export default function DoctorApp() {
  const nav = useNav();
  return (
    <DashboardShell nav={nav} title="Doctor workspace">
      <Routes>
        <Route index element={<Today />} />
        <Route path="appointments" element={<AllAppointments />} />
        <Route path="queries" element={<Queries />} />
        <Route path="availability" element={<Availability />} />
        <Route path="labs" element={<Labs />} />
        <Route path="*" element={<Empty title="Page not found" action={<Link to="/doctor" className="text-brand">Back to today</Link>} />} />
      </Routes>
    </DashboardShell>
  );
}

interface Overview { doctor: DoctorT; today: string; stats: { today: number; completedToday: number; upcoming: number; openQueries: number; urgent: number }; todays: Appt[]; nextSlot: { date: string; time: string } | null }

function Today() {
  const { data, loading, error } = useApi<Overview>("/doctor/overview", ["appointments", "queries", "escalations", "availability"]);
  const [done, setDone] = useState<Appt | null>(null);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  return (
    <>
      <PageHeader title={data ? `Good day, ${data.doctor.name}` : "Today"} subtitle={data ? `${data.doctor.specialty} · ${prettyDate(data.today)}` : undefined} />
      {data && data.stats.urgent > 0 && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-danger/30 bg-danger-soft p-4">
          <AlertTriangle className="size-5 text-danger" />
          <p className="flex-1 text-sm font-medium text-danger">{data.stats.urgent} urgent case{data.stats.urgent > 1 ? "s" : ""} flagged by the triage agent need your review.</p>
          <Link to="/doctor/queries"><Button size="sm" variant="danger">Review now</Button></Link>
        </motion.div>
      )}
      <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Today's patients" value={loading ? "…" : data!.stats.today} icon={<Users className="size-5" />} />
        <StatCard label="Completed today" value={loading ? "…" : data!.stats.completedToday} icon={<CheckCircle2 className="size-5" />} tone="ok" />
        <StatCard label="Upcoming bookings" value={loading ? "…" : data!.stats.upcoming} icon={<CalendarDays className="size-5" />} tone="accent" />
        <StatCard label="Open queries" value={loading ? "…" : data!.stats.openQueries + data!.stats.urgent} icon={<MessageSquareWarning className="size-5" />} tone={data?.stats.urgent ? "danger" : "warn"} />
      </Stagger>
      <Card className="mt-6 p-6">
        <div className="mb-4 flex items-center justify-between"><h2 className="font-bold">Today's schedule</h2>{data?.nextSlot && <span className="text-xs text-muted">Next free slot: {prettyDate(data.nextSlot.date)}, {prettyTime(data.nextSlot.time)}</span>}</div>
        {loading ? <SkeletonList /> : !data!.todays.length ? <Empty icon={<CalendarDays className="size-6" />} title="No appointments today" body="New bookings will appear here instantly." /> : (
          <Stagger className="relative space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[39px] before:w-px before:bg-line">
            {data!.todays.map((a) => <ApptRow key={a.id} a={a} onComplete={() => setDone(a)} />)}
          </Stagger>
        )}
      </Card>
      <CompleteModal appt={done} onClose={() => setDone(null)} />
    </>
  );
}

function ApptRow({ a, onComplete }: { a: Appt; onComplete: () => void }) {
  return (
    <motion.div variants={rise} layout className="relative flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface p-4">
      <span className="z-10 w-14 rounded-lg bg-brand-soft py-1 text-center text-xs font-semibold text-brand-strong">{prettyTime(a.time)}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{a.patient_name}{a.source === "assistant" && <Badge tone="accent" className="ml-2">Booked by assistant</Badge>}</p>
        <p className="truncate text-sm text-muted">{a.reason || "No reason given"} · {a.id}</p>
      </div>
      <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
      {a.status === "booked" && <Button size="sm" onClick={onComplete}><ClipboardList className="size-4" />Complete visit</Button>}
      {a.status === "completed" && <Button size="sm" variant="secondary" onClick={onComplete}>Edit notes</Button>}
    </motion.div>
  );
}

function CompleteModal({ appt, onClose }: { appt: Appt | null; onClose: () => void }) {
  const toast = useToast();
  const [notes, setNotes] = useState("");
  const [rx, setRx] = useState("");
  const [tests, setTests] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setNotes(appt?.notes ?? "");
    setRx(appt?.prescription ?? "");
    setTests([]);
  }, [appt]);
  const editing = appt?.status === "completed";
  const save = async () => {
    setBusy(true);
    try {
      if (editing) await api(`/doctor/appointments/${appt!.id}/notes`, { method: "PUT", body: { notes, prescription: rx } });
      else await api(`/doctor/appointments/${appt!.id}/complete`, { body: { notes, prescription: rx, labTests: tests } });
      toast(editing ? "Notes updated." : "Consultation completed. Invoice sent to the patient portal.");
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(appt)} onClose={onClose} title={editing ? "Edit consultation notes" : "Complete consultation"} wide>
      {appt && (
        <div className="space-y-4">
          <p className="text-sm text-muted">{appt.patient_name} · {prettyDate(appt.date)} at {prettyTime(appt.time)} · {appt.reason || "No reason given"}</p>
          <div><Label htmlFor="notes">Clinical notes</Label><Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Findings, assessment and plan" /></div>
          <div><Label htmlFor="rx">Prescription</Label><Textarea id="rx" value={rx} onChange={(e) => setRx(e.target.value)} placeholder="Medicine, dose, frequency, duration" /></div>
          {!editing && (
            <div>
              <Label>Order lab tests (optional)</Label>
              <div className="flex flex-wrap gap-2">
                {LAB_TESTS.map((t) => (
                  <button key={t} type="button" onClick={() => setTests((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}
                    className={cx("rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer", tests.includes(t) ? "border-brand bg-brand text-white dark:text-[#04201d]" : "border-line hover:border-brand/50")}>{t}</button>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>{editing ? "Save notes" : "Mark as completed"}</Button></div>
        </div>
      )}
    </Modal>
  );
}

function AllAppointments() {
  const [status, setStatus] = useState<"booked" | "completed" | "cancelled" | "">("booked");
  const [date, setDate] = useState("");
  const { data, loading } = useApi<Appt[]>(`/doctor/appointments?status=${status}&date=${date}`, ["appointments"]);
  const [done, setDone] = useState<Appt | null>(null);
  const byDate = (data ?? []).reduce<Record<string, Appt[]>>((m, a) => ((m[a.date] ??= []).push(a), m), {});
  return (
    <>
      <PageHeader title="Appointments" subtitle="Every slot booked with you — from the portal, the assistant or reception." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs tabs={[{ id: "booked", label: "Booked" }, { id: "completed", label: "Completed" }, { id: "cancelled", label: "Cancelled" }, { id: "", label: "All" }]} value={status} onChange={setStatus} />
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-auto" aria-label="Filter by date" />
        {date && <Button size="sm" variant="ghost" onClick={() => setDate("")}>Clear date</Button>}
      </div>
      {loading ? <SkeletonList /> : !data?.length ? <Empty icon={<CalendarDays className="size-6" />} title="No appointments match" /> : (
        <div className="space-y-6">
          {Object.entries(byDate).map(([d, list]) => (
            <div key={d}>
              <p className="mb-2 text-sm font-semibold text-muted">{prettyDate(d)} · {list.length} patient{list.length > 1 ? "s" : ""}</p>
              <Stagger className="space-y-2">{list.map((a) => <ApptRow key={a.id} a={a} onComplete={() => setDone(a)} />)}</Stagger>
            </div>
          ))}
        </div>
      )}
      <CompleteModal appt={done} onClose={() => setDone(null)} />
    </>
  );
}

function Queries() {
  const toast = useToast();
  const q = useApi<Query[]>("/doctor/queries", ["queries", "escalations"]);
  const e = useApi<Escalation[]>("/doctor/escalations", ["escalations"]);
  const [reply, setReply] = useState<Query | null>(null);
  const [text, setText] = useState("");
  const [decide, setDecide] = useState<{ esc: Escalation; decision: "approve_clinic" | "send_er" } | null>(null);
  const [note, setNote] = useState("");
  const [trace, setTrace] = useState<{ steps: any[]; path: string[] } | null>(null);
  const [tab, setTab] = useState<"open" | "all">("open");
  const pending = (e.data ?? []).filter((x) => x.status === "pending");
  const list = (q.data ?? []).filter((x) => tab === "all" || x.status === "open" || x.status === "urgent");
  return (
    <>
      <PageHeader title="Patient queries" subtitle="Messages routed to you by the triage agent, with urgent cases first. Only a doctor can clear an urgent case." />
      <h2 className="mb-3 flex items-center gap-2 font-bold"><AlertTriangle className="size-4 text-danger" />Urgent cases awaiting review <Badge tone={pending.length ? "danger" : "ok"}>{pending.length}</Badge></h2>
      {e.loading ? <SkeletonList rows={1} /> : !pending.length ? <p className="mb-8 rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No urgent cases. New red-flag messages appear here instantly.</p> : (
        <Stagger className="mb-8 space-y-3">
          {pending.map((x) => (
            <Card key={x.id} variants={rise} className="border-danger/30 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">{x.patient_name ?? x.name ?? "Website visitor"} <span className="text-sm font-normal text-muted">· {x.patient_phone ?? x.phone ?? "no phone"} · {ago(x.created_at)}</span><SlaTimer due={x.due_at} minutes={x.sla_minutes} /></p>
                  <p className="mt-1 text-sm text-muted">{x.summary}</p>
                  <p className="mt-1 text-xs text-muted">Ticket {x.id} · Patient was shown Rescue 1122 / Edhi 115</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => { setDecide({ esc: x, decision: "approve_clinic" }); setNote(""); }}>Approve clinic visit</Button>
                  <Button size="sm" variant="danger" onClick={() => { setDecide({ esc: x, decision: "send_er" }); setNote(""); }}>Send to ER</Button>
                </div>
              </div>
            </Card>
          ))}
        </Stagger>
      )}
      <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Queries and triage notes</h2><Tabs tabs={[{ id: "open", label: "Needs attention" }, { id: "all", label: "All" }]} value={tab} onChange={setTab} /></div>
      {q.loading ? <SkeletonList /> : !list.length ? <Empty icon={<MessageSquareWarning className="size-6" />} title="Nothing waiting" body="Patient questions routed to your specialty will appear here." /> : (
        <Stagger className="space-y-3">
          {list.map((x) => (
            <Card key={x.id} variants={rise} className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{x.patient_name ?? "Website visitor"}{x.patient_age ? <span className="font-normal text-muted"> · {x.patient_age} y</span> : null}</p>
                <Badge tone={statusTone(x.risk)}>{statusLabel(x.risk)}</Badge>
                <Badge tone={statusTone(x.status)}>{statusLabel(x.status)}</Badge>
                <span className="ml-auto text-xs text-muted">{fmtDateTime(x.created_at)}</span>
              </div>
              <p className="mt-2 text-sm">“{x.text}”</p>
              {x.reply && <p className="mt-2 rounded-xl bg-surface-2 p-3 text-xs whitespace-pre-line text-muted"><b className="text-ink">{x.agent}:</b> {x.reply}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {x.status !== "resolved" && <Button size="sm" onClick={() => { setReply(x); setText(""); }}>Reply and resolve</Button>}
                <Button size="sm" variant="ghost" onClick={async () => setTrace(await fetchTrace(x.id))}>View agent trace</Button>
                {x.reply && <RateAnswer queryId={x.id} />}
              </div>
            </Card>
          ))}
        </Stagger>
      )}
      <Modal open={Boolean(reply)} onClose={() => setReply(null)} title="Reply to patient">
        <p className="text-sm text-muted">“{reply?.text}”</p>
        <Textarea className="mt-3" value={text} onChange={(e) => setText(e.target.value)} placeholder="Your advice or next step (shown in the patient's history)" />
        <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setReply(null)}>Cancel</Button><Button disabled={text.trim().length < 2} onClick={async () => { await api(`/doctor/queries/${reply!.id}/reply`, { body: { reply: text } }); toast("Reply saved and query resolved."); setReply(null); }}>Send reply</Button></div>
      </Modal>
      <Modal open={Boolean(decide)} onClose={() => setDecide(null)} title={decide?.decision === "send_er" ? "Send patient to emergency" : "Approve clinic visit"}>
        <p className="text-sm text-muted">{decide?.esc.summary}</p>
        <Label htmlFor="dnote"><span className="mt-4 block">Decision note</span></Label>
        <Textarea id="dnote" value={note} onChange={(e) => setNote(e.target.value)} placeholder={decide?.decision === "send_er" ? "e.g. Called patient, advised immediate ER visit" : "e.g. Stable on call, book next available slot"} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDecide(null)}>Cancel</Button>
          <Button variant={decide?.decision === "send_er" ? "danger" : "primary"} onClick={async () => { try { await api(`/escalations/${decide!.esc.id}/decide`, { body: { decision: decide!.decision, note } }); toast("Decision recorded in the audit log."); setDecide(null); } catch (err) { toast((err as Error).message, "error"); } }}>Confirm decision</Button>
        </div>
      </Modal>
      <Modal open={Boolean(trace)} onClose={() => setTrace(null)} title="Agent trace" wide>
        {trace && (trace.steps.length ? <TraceSteps steps={trace.steps} path={trace.path} /> : <p className="text-sm text-muted">No trace recorded for this query.</p>)}
      </Modal>
    </>
  );
}

/** Feedback flywheel: the doctor rates the agent's answer; thumbs-down lands in the admin feedback inbox. */
function RateAnswer({ queryId }: { queryId: string }) {
  const toast = useToast();
  const [rated, setRated] = useState<"up" | "down" | null>(null);
  const [ask, setAsk] = useState(false);
  const [comment, setComment] = useState("");
  const send = async (rating: "up" | "down", c?: string) => {
    try {
      await api("/feedback", { body: { queryId, rating, comment: c } });
      setRated(rating);
      toast(rating === "up" ? "Thanks — marked as a good answer." : "Feedback sent to the clinic admin.");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };
  return (
    <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted">
      Agent answer:
      <button aria-label="Good answer" onClick={() => send("up")} className={cx("hit grid size-9 place-items-center rounded-lg hover:bg-surface-2 cursor-pointer", rated === "up" && "text-ok")}><ThumbsUp className="size-4" /></button>
      <button aria-label="Needs improvement" onClick={() => setAsk(true)} className={cx("hit grid size-9 place-items-center rounded-lg hover:bg-surface-2 cursor-pointer", rated === "down" && "text-danger")}><ThumbsDown className="size-4" /></button>
      <Modal open={ask} onClose={() => setAsk(false)} title="What should the agent have said?">
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. Should have suggested a pediatrician, not a general physician" />
        <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setAsk(false)}>Cancel</Button><Button onClick={async () => { await send("down", comment); setAsk(false); setComment(""); }}>Send feedback</Button></div>
      </Modal>
    </span>
  );
}

async function fetchTrace(queryId: string) {
  try {
    return await api<{ steps: any[]; path: string[] }>(`/doctor/queries/${queryId}/trace`);
  } catch {
    return { steps: [], path: [] };
  }
}

const DAYS: { key: DayKey; label: string }[] = [
  { key: "mon", label: "Monday" }, { key: "tue", label: "Tuesday" }, { key: "wed", label: "Wednesday" }, { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" }, { key: "sat", label: "Saturday" }, { key: "sun", label: "Sunday" },
];
const TIMES = Array.from({ length: 30 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

function Availability() {
  const toast = useToast();
  const [date, setDate] = useState("");
  const { data, loading, reload } = useApi<{ shifts: DoctorShift[]; date: string; dates: string[]; blockedDay: boolean; slots: SlotT[] }>(`/doctor/availability${date ? `?date=${date}` : ""}`, ["appointments", "availability"]);
  const [shifts, setShifts] = useState<DoctorShift[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setShifts(data.shifts); }, [data?.shifts]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = data?.date ?? "";
  const setRange = (day: DayKey, idx: number, k: "open" | "close", v: string) =>
    setShifts((s) => s.map((x) => (x.day === day ? { ...x, ranges: x.ranges.map((r, i) => (i === idx ? { ...r, [k]: v } : r)) } : x)));
  const addRange = (day: DayKey) =>
    setShifts((s) => (s.some((x) => x.day === day) ? s.map((x) => (x.day === day ? { ...x, ranges: [...x.ranges, { open: "17:00", close: "20:00" }] } : x)) : [...s, { day, ranges: [{ open: "09:00", close: "13:00" }] }]));
  const removeRange = (day: DayKey, idx: number) =>
    setShifts((s) => s.map((x) => (x.day === day ? { ...x, ranges: x.ranges.filter((_, i) => i !== idx) } : x)).filter((x) => x.ranges.length));
  const toggle = async (time: string, blocked: boolean) => {
    try {
      await api("/doctor/block", { body: { date: cur, time, blocked } });
      toast(blocked ? `${time === "*" ? "Day" : prettyTime(time)} marked unavailable.` : `${time === "*" ? "Day" : prettyTime(time)} reopened for booking.`, "info");
      reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };
  return (
    <>
      <PageHeader title="Availability" subtitle="Changes here update the slots patients can book immediately." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-bold">Weekly schedule</h2>
          <p className="mt-1 text-sm text-muted">Set your regular clinic sessions.</p>
          {loading && !shifts.length ? <div className="mt-4"><SkeletonList /></div> : (
            <div className="mt-4 space-y-3">
              {DAYS.map((d) => {
                const s = shifts.find((x) => x.day === d.key);
                return (
                  <div key={d.key} className="rounded-xl border border-line p-3">
                    <div className="flex items-center justify-between"><p className="text-sm font-semibold">{d.label}</p><Button size="sm" variant="ghost" onClick={() => addRange(d.key)}><Plus className="size-4" />Add session</Button></div>
                    <AnimatePresence initial={false}>
                      {s?.ranges.map((r, i) => (
                        <motion.div key={i} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2 flex items-center gap-2">
                          <Select value={r.open} onChange={(e) => setRange(d.key, i, "open", e.target.value)} aria-label="Start">{TIMES.map((t) => <option key={t} value={t}>{prettyTime(t)}</option>)}</Select>
                          <span className="text-muted">–</span>
                          <Select value={r.close} onChange={(e) => setRange(d.key, i, "close", e.target.value)} aria-label="End">{TIMES.map((t) => <option key={t} value={t}>{prettyTime(t)}</option>)}</Select>
                          <button onClick={() => removeRange(d.key, i)} aria-label="Remove session" className="hit rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger cursor-pointer"><Trash2 className="size-4" /></button>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                    {!s && <p className="mt-1 text-xs text-muted">Not in clinic</p>}
                  </div>
                );
              })}
              <Button loading={busy} onClick={async () => { setBusy(true); try { await api("/doctor/shifts", { method: "PUT", body: { shifts } }); toast("Weekly schedule saved."); reload(); } catch (e) { toast((e as Error).message, "error"); } finally { setBusy(false); } }}>Save weekly schedule</Button>
            </div>
          )}
        </Card>
        <Card className="h-fit p-6">
          <h2 className="font-bold">Block specific times</h2>
          <p className="mt-1 text-sm text-muted">Click a free slot to block it, or a blocked slot to reopen it.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Select value={cur} onChange={(e) => setDate(e.target.value)} className="w-auto" aria-label="Date">{(data?.dates ?? []).map((d) => <option key={d} value={d}>{prettyDate(d)}</option>)}</Select>
            {data && (data.blockedDay ? <Button size="sm" variant="soft" onClick={() => toggle("*", false)}>Reopen whole day</Button> : <Button size="sm" variant="danger" onClick={() => toggle("*", true)}>Mark day as leave</Button>)}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {data?.blockedDay ? <p className="col-span-full rounded-xl bg-warn-soft p-4 text-sm text-warn">You are marked as on leave for this day. Patients cannot book.</p> : !data?.slots.length ? <p className="col-span-full text-sm text-muted">No sessions on this day.</p> : data.slots.map((s) => (
              <button key={s.time} disabled={s.status === "booked" || s.status === "past"} onClick={() => toggle(s.time, s.status === "free")}
                className={cx("h-10 rounded-xl border text-xs font-medium transition", s.status === "free" && "border-line hover:border-danger hover:text-danger cursor-pointer", s.status === "blocked" && "border-warn/30 bg-warn-soft text-warn cursor-pointer", s.status === "booked" && "border-brand/30 bg-brand-soft text-brand-strong", s.status === "past" && "border-transparent bg-surface-2 text-muted/60")}>
                {prettyTime(s.time)}<span className="block text-[10px] font-normal opacity-80">{s.status}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

function Labs() {
  const toast = useToast();
  const { data, loading } = useApi<Lab[]>("/doctor/labs", ["labs"]);
  const [edit, setEdit] = useState<Lab | null>(null);
  const [form, setForm] = useState({ status: "Ready", summary: "" });
  return (
    <>
      <PageHeader title="Lab reports" subtitle="Release results to the patient portal with your summary." />
      {loading ? <SkeletonList /> : !data?.length ? <Empty icon={<FlaskConical className="size-6" />} title="No lab orders" /> : (
        <Stagger className="space-y-3">
          {data.map((l) => (
            <Card key={l.id} variants={rise} className="flex flex-wrap items-center gap-4 p-5">
              <div className="min-w-0 flex-1"><p className="font-semibold">{l.patient_name} · {l.tests.join(", ")}</p><p className="text-sm text-muted">{l.id} · {fmtDateTime(l.created_at)}{l.summary ? ` · ${l.summary}` : ""}</p></div>
              <Badge tone={statusTone(l.status)}>{l.status}</Badge>
              <Button size="sm" variant="secondary" onClick={() => { setEdit(l); setForm({ status: l.status === "Ready" ? "Ready" : "Ready", summary: l.summary ?? "" }); }}>Update</Button>
            </Card>
          ))}
        </Stagger>
      )}
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={`Update ${edit?.id ?? ""}`}>
        <div className="space-y-4">
          <div><Label htmlFor="ls">Status</Label><Select id="ls" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{["Sample collected", "Processing", "Ready"].map((s) => <option key={s}>{s}</option>)}</Select></div>
          <div><Label htmlFor="lsum">Summary for the patient</Label><Textarea id="lsum" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="e.g. All values within the normal range." /></div>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={async () => { await api(`/doctor/labs/${edit!.id}`, { method: "PUT", body: form }); toast("Report updated in the patient portal."); setEdit(null); }}>Save</Button></div>
        </div>
      </Modal>
    </>
  );
}

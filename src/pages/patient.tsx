import { motion } from "framer-motion";
import { Bot, CalendarClock, CalendarPlus, CreditCard, FileText, LayoutDashboard, Receipt, UserCog } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, Route, Routes, useNavigate } from "react-router-dom";
import { ChatPanel } from "../components/ChatAssistant.tsx";
import { DashboardShell, type NavItem } from "../components/Layout.tsx";
import { DoctorChooser, SlotPicker } from "../components/SlotPicker.tsx";
import { Badge, Button, Card, cx, Empty, ErrorNote, Input, Label, Modal, PageHeader, rise, Select, SkeletonList, Stagger, StatCard, statusLabel, statusTone, Stepper, Tabs, Textarea, useToast } from "../components/ui.tsx";
import { clinic, services } from "../data/clinic.ts";
import { useFlags } from "../lib/config.ts";
import { api, fmtDateTime, pkr } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { useApi } from "../lib/live.tsx";
import type { Appt, DoctorT, Invoice, Lab } from "../lib/types.ts";
import { karachiNow, prettyDate, prettyTime } from "../shared/time.ts";

const NAV: NavItem[] = [
  { to: "/patient", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/patient/book", label: "Book appointment", icon: CalendarPlus },
  { to: "/patient/appointments", label: "My appointments", icon: CalendarClock },
  { to: "/patient/assistant", label: "Virtual assistant", icon: Bot },
  { to: "/patient/labs", label: "Lab reports", icon: FileText },
  { to: "/patient/invoices", label: "Invoices", icon: Receipt },
  { to: "/patient/profile", label: "Profile", icon: UserCog },
];

export default function PatientApp() {
  return (
    <DashboardShell nav={NAV} title="Patient portal">
      <Routes>
        <Route index element={<Overview />} />
        <Route path="book" element={<Book />} />
        <Route path="appointments" element={<Appointments />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="labs" element={<Labs />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="profile" element={<Profile />} />
        <Route path="*" element={<Empty title="Page not found" action={<Link to="/patient" className="text-brand">Back to overview</Link>} />} />
      </Routes>
    </DashboardShell>
  );
}

const upcomingOf = (list: Appt[]) => {
  const now = karachiNow();
  return list.filter((a) => a.status === "booked" && (a.date > now.iso || (a.date === now.iso && a.time >= `${String(Math.floor(now.minutes / 60)).padStart(2, "0")}:${String(now.minutes % 60).padStart(2, "0")}`))).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
};

function Overview() {
  const { user } = useAuth();
  const nav = useNavigate();
  const appts = useApi<Appt[]>("/patient/appointments", ["appointments"]);
  const labs = useApi<Lab[]>("/patient/labs", ["labs"]);
  const inv = useApi<Invoice[]>("/patient/invoices", ["billing"]);
  const upcoming = upcomingOf(appts.data ?? []);
  const next = upcoming[0];
  const due = (inv.data ?? []).filter((i) => i.status === "unpaid").reduce((s, i) => s + i.total, 0);
  return (
    <>
      <PageHeader title={`Good to see you, ${user?.name.split(" ")[0]}`} subtitle="Here is a summary of your care at CarePlus." actions={<Button onClick={() => nav("/patient/book")}><CalendarPlus className="size-4" />Book appointment</Button>} />
      <Stagger className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Upcoming appointments" value={appts.loading ? "…" : upcoming.length} icon={<CalendarClock className="size-5" />} />
        <StatCard label="Reports ready" value={labs.loading ? "…" : (labs.data ?? []).filter((l) => l.status === "Ready").length} icon={<FileText className="size-5" />} tone="ok" />
        <StatCard label="Outstanding balance" value={inv.loading ? "…" : pkr(due)} icon={<CreditCard className="size-5" />} tone={due ? "warn" : "ok"} />
      </Stagger>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card initial="hidden" animate="show" variants={rise} className="p-6">
          <h2 className="font-bold">Next appointment</h2>
          {appts.loading ? <div className="mt-4"><SkeletonList rows={1} /></div> : next ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-soft p-5">
              <div>
                <p className="font-display text-xl font-bold">{prettyDate(next.date)} · {prettyTime(next.time)}</p>
                <p className="text-sm text-muted">{next.doctor_name} · {next.specialty}</p>
                <p className="mt-1 text-xs text-muted">Booking ID {next.id}</p>
              </div>
              <Button variant="secondary" onClick={() => nav("/patient/appointments")}>Manage</Button>
            </div>
          ) : <div className="mt-4"><Empty title="No upcoming appointments" body="Book a visit with one of our doctors in under a minute." action={<Button onClick={() => nav("/patient/book")}>Book now</Button>} /></div>}
        </Card>
        <Card initial="hidden" animate="show" variants={rise} className="p-6">
          <h2 className="font-bold">Quick actions</h2>
          <div className="mt-4 grid gap-2">
            {[["Ask the virtual assistant", "/patient/assistant", Bot], ["View lab reports", "/patient/labs", FileText], ["Pay an invoice", "/patient/invoices", Receipt], ["Update my profile", "/patient/profile", UserCog]].map(([l, to, I]) => {
              const Icon = I as typeof Bot;
              return <Link key={to as string} to={to as string} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-medium transition hover:border-brand/50 hover:bg-surface-2"><Icon className="size-4 text-brand" />{l as string}</Link>;
            })}
          </div>
        </Card>
      </div>
    </>
  );
}

function Book() {
  const toast = useToast();
  const nav = useNavigate();
  const flags = useFlags();
  const { data: clinicData } = useApi<{ bookingDates: string[] }>("/clinic", ["config", "settings"]);
  const docs = useApi<DoctorT[]>("/doctors", ["doctors", "appointments", "availability", "config"]);
  const [service, setService] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [slot, setSlot] = useState<{ date: string; time: string } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const list = (docs.data ?? []).filter((d) => !service || d.serviceId === service);
  const doctor = docs.data?.find((d) => d.id === doctorId);
  const fee = services.find((s) => s.id === doctor?.serviceId)?.feeLabel;
  const current = !doctorId ? 0 : !slot ? 1 : 2;
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const confirm = async () => {
    if (!slot || !doctorId) return;
    setBusy(true);
    try {
      const a = await api<Appt>("/patient/appointments", { body: { doctorId, ...slot, reason } });
      toast(`Appointment confirmed with ${a.doctor_name} on ${prettyDate(a.date)} at ${prettyTime(a.time)}. Booking ID ${a.id}.`);
      nav("/patient/appointments");
    } catch (e) {
      toast((e as Error).message, "error");
      setSlot(null);
    } finally {
      setBusy(false);
    }
  };
  if (flags && !flags.onlineBooking)
    return (
      <>
        <PageHeader title="Book an appointment" />
        <Empty icon={<CalendarClock className="size-6" />} title="Online booking is paused" body={`The clinic has temporarily paused online booking. Please call reception on ${clinic.phoneDisplay} and we will book you in.`} action={<a href={`tel:${clinic.phoneTel}`}><Button variant="secondary">Call reception</Button></a>} />
      </>
    );
  const summary = (
    <Card className="p-5 md:p-6 lg:sticky lg:top-24">
      <h2 className="font-bold">Booking summary</h2>
      <dl className="mt-4 divide-y divide-line text-sm">
        {[["Doctor", doctor?.name], ["Specialty", doctor?.specialty], ["Date", slot ? prettyDate(slot.date) : undefined], ["Time", slot ? prettyTime(slot.time) : undefined], ["Consultation fee", fee]].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{k}</dt><dd className={cx("min-w-0 truncate text-right", v ? "font-medium" : "text-muted")}>{v ?? "Not selected"}</dd></div>
        ))}
      </dl>
      <div className="mt-4"><Label htmlFor="reason">Reason for visit (optional)</Label><Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Annual checkup, follow-up on blood pressure" maxLength={300} /></div>
      <Button className="mt-4 w-full" size="lg" disabled={!slot} loading={busy} onClick={confirm}>Confirm appointment</Button>
      <p className="mt-3 text-xs text-muted">{slot ? "You can cancel free of charge up to 2 hours before your appointment." : !doctorId ? "Start by choosing a doctor." : "Now pick a free time."}</p>
    </Card>
  );
  return (
    <>
      <PageHeader title="Book an appointment" subtitle="Three quick steps. Free slots update live as other patients book." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <Stepper current={current} onStep={(i) => go(["step-doctor", "step-time", "step-confirm"][i])} steps={[
            { label: "Choose a doctor", hint: doctor?.name ?? "Any specialty", done: Boolean(doctorId) },
            { label: "Pick date and time", hint: slot ? `${prettyDate(slot.date)}, ${prettyTime(slot.time)}` : "Live availability", done: Boolean(slot) },
            { label: "Confirm", hint: "Review and book", done: false },
          ]} />
          <Card id="step-doctor" className="min-w-0 scroll-mt-24 p-5 md:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-bold">1. Choose a doctor</h2>
              <Select value={service} onChange={(e) => { setService(e.target.value); setDoctorId(""); setSlot(null); }} className="w-full sm:w-56" aria-label="Filter by service">
                <option value="">All services</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </div>
            {docs.loading ? <SkeletonList rows={3} /> : !list.length ? <Empty title="No doctors for this service" body="Try another service, or call reception." /> : <DoctorChooser doctors={list} value={doctorId} onChange={(id) => { setDoctorId(id); setSlot(null); setTimeout(() => go("step-time"), 80); }} />}
          </Card>
          <Card id="step-time" className={cx("min-w-0 scroll-mt-24 p-5 transition-opacity md:p-6", !doctorId && "opacity-60")}>
            <h2 className="mb-4 font-bold">2. Pick a date and time</h2>
            {doctorId && clinicData ? <SlotPicker doctorId={doctorId} dates={clinicData.bookingDates} value={slot} onChange={(v) => { setSlot(v); if (v && window.innerWidth < 1024) setTimeout(() => go("step-confirm"), 80); }} startDate={doctor?.nextAvailable?.date} /> : <p className="rounded-xl bg-surface-2 p-4 text-sm text-muted">Select a doctor first to see their free times.</p>}
          </Card>
        </div>
        <div id="step-confirm" className="min-w-0 scroll-mt-24">{summary}</div>
      </div>
    </>
  );
}

function Appointments() {
  const toast = useToast();
  const { data, loading, error } = useApi<Appt[]>("/patient/appointments", ["appointments"]);
  const { data: clinic } = useApi<{ bookingDates: string[] }>("/clinic");
  const [tab, setTab] = useState<"upcoming" | "past" | "cancelled">("upcoming");
  const [cancel, setCancel] = useState<Appt | null>(null);
  const [move, setMove] = useState<Appt | null>(null);
  const [view, setView] = useState<Appt | null>(null);
  const [slot, setSlot] = useState<{ date: string; time: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const all = data ?? [];
  const upcoming = upcomingOf(all);
  const groups = { upcoming, past: all.filter((a) => a.status === "completed" || (a.status === "booked" && !upcoming.includes(a))), cancelled: all.filter((a) => a.status === "cancelled") };
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast(msg);
      setCancel(null);
      setMove(null);
      setSlot(null);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader title="My appointments" subtitle="Reschedule or cancel upcoming visits and review past consultations." actions={<Link to="/patient/book"><Button><CalendarPlus className="size-4" />New appointment</Button></Link>} />
      <Tabs tabs={[{ id: "upcoming", label: "Upcoming", count: groups.upcoming.length }, { id: "past", label: "Past", count: groups.past.length }, { id: "cancelled", label: "Cancelled", count: groups.cancelled.length }]} value={tab} onChange={setTab} />
      <div className="mt-5">
        {error ? <ErrorNote>{error}</ErrorNote> : loading ? <SkeletonList /> : groups[tab].length === 0 ? <Empty icon={<CalendarClock className="size-6" />} title={`No ${tab} appointments`} /> : (
          <Stagger className="space-y-3">
            {groups[tab].map((a) => (
              <Card key={a.id} variants={rise} className="flex flex-wrap items-center gap-4 p-5">
                <div className="grid w-16 place-items-center rounded-xl bg-surface-2 py-2 text-center">
                  <span className="text-[11px] uppercase text-muted">{prettyDate(a.date).split(" ")[0]}</span>
                  <span className="font-display text-xl font-bold">{prettyDate(a.date).split(" ")[1]}</span>
                  <span className="text-[11px] text-muted">{prettyDate(a.date).split(" ")[2]}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{a.doctor_name} <span className="font-normal text-muted">· {a.specialty}</span></p>
                  <p className="text-sm text-muted">{prettyTime(a.time)} · {a.id}{a.reason ? ` · ${a.reason}` : ""}</p>
                </div>
                <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                {tab === "upcoming" && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => { setMove(a); setSlot(null); }}>Reschedule</Button>
                    <Button size="sm" variant="danger" onClick={() => setCancel(a)}>Cancel</Button>
                  </div>
                )}
                {a.status === "completed" && <Button size="sm" variant="soft" onClick={() => setView(a)}>View notes</Button>}
              </Card>
            ))}
          </Stagger>
        )}
      </div>
      <Modal open={Boolean(cancel)} onClose={() => setCancel(null)} title="Cancel appointment?">
        <p className="text-sm text-muted">Your appointment with <b className="text-ink">{cancel?.doctor_name}</b> on {cancel && `${prettyDate(cancel.date)} at ${prettyTime(cancel.time)}`} will be cancelled and the slot released.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setCancel(null)}>Keep appointment</Button><Button variant="danger" loading={busy} onClick={() => act(() => api(`/patient/appointments/${cancel!.id}/cancel`, { body: {} }), "Appointment cancelled.")}>Cancel appointment</Button></div>
      </Modal>
      <Modal open={Boolean(move)} onClose={() => setMove(null)} title={`Reschedule with ${move?.doctor_name ?? ""}`} wide>
        {move && clinic && <SlotPicker doctorId={move.doctor_id} dates={clinic.bookingDates} value={slot} onChange={setSlot} startDate={move.date} />}
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setMove(null)}>Close</Button><Button disabled={!slot} loading={busy} onClick={() => act(() => api(`/patient/appointments/${move!.id}/reschedule`, { body: slot }), `Rescheduled to ${slot && `${prettyDate(slot.date)} at ${prettyTime(slot.time)}`}.`)}>Confirm new time</Button></div>
      </Modal>
      <Modal open={Boolean(view)} onClose={() => setView(null)} title="Consultation summary">
        {view && (
          <div className="space-y-4 text-sm">
            <p className="text-muted">{view.doctor_name} · {prettyDate(view.date)} at {prettyTime(view.time)}</p>
            <div><p className="font-semibold">Doctor's notes</p><p className="mt-1 whitespace-pre-line text-muted">{view.notes || "No notes recorded."}</p></div>
            <div><p className="font-semibold">Prescription</p><p className="mt-1 whitespace-pre-line text-muted">{view.prescription || "No prescription."}</p></div>
          </div>
        )}
      </Modal>
    </>
  );
}

function Assistant() {
  return (
    <>
      <PageHeader title="Virtual assistant" subtitle="Book, reschedule, check fees or reports. Open “How this was answered” to see the agents and tools behind each reply." />
      <Card className="flex h-[calc(100vh-14rem)] min-h-[480px] flex-col overflow-hidden"><ChatPanel className="flex-1" /></Card>
    </>
  );
}

function Labs() {
  const { data, loading } = useApi<Lab[]>("/patient/labs", ["labs"]);
  const [view, setView] = useState<Lab | null>(null);
  return (
    <>
      <PageHeader title="Lab reports" subtitle="Results appear here as soon as the laboratory releases them." />
      {loading ? <SkeletonList /> : !data?.length ? <Empty icon={<FileText className="size-6" />} title="No lab reports yet" body="Tests ordered by your doctor will appear here." /> : (
        <Stagger className="grid gap-4 md:grid-cols-2">
          {data.map((l) => (
            <Card key={l.id} variants={rise} hover className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-semibold">{l.tests.join(", ")}</p><p className="text-xs text-muted">{l.id} · {fmtDateTime(l.created_at)}</p></div>
                <Badge tone={statusTone(l.status)}>{l.status}</Badge>
              </div>
              <p className="mt-3 text-sm text-muted">{l.summary ?? "Your sample is being processed. We will update this report when it is ready."}</p>
              <Button size="sm" variant="secondary" className="mt-4" disabled={l.status !== "Ready"} onClick={() => setView(l)}>View report</Button>
            </Card>
          ))}
        </Stagger>
      )}
      <Modal open={Boolean(view)} onClose={() => setView(null)} title={`Lab report ${view?.id ?? ""}`}>
        {view && (
          <div className="space-y-3 text-sm">
            <p><b>Tests:</b> {view.tests.join(", ")}</p>
            <p><b>Status:</b> {view.status}</p>
            <p><b>Doctor's summary:</b> {view.summary}</p>
            <p className="text-xs text-muted">Please discuss your results with your doctor. This summary is not a diagnosis.</p>
            <Button variant="secondary" onClick={() => window.print()}>Print</Button>
          </div>
        )}
      </Modal>
    </>
  );
}

function Invoices() {
  const toast = useToast();
  const { data, loading } = useApi<Invoice[]>("/patient/invoices", ["billing"]);
  const [pay, setPay] = useState<Invoice | null>(null);
  const [busy, setBusy] = useState(false);
  const due = useMemo(() => (data ?? []).filter((i) => i.status === "unpaid").reduce((s, i) => s + i.total, 0), [data]);
  return (
    <>
      <PageHeader title="Invoices" subtitle={`Outstanding balance: ${pkr(due)}`} />
      {loading ? <SkeletonList /> : !data?.length ? <Empty icon={<Receipt className="size-6" />} title="No invoices yet" /> : (
        <Stagger className="space-y-3">
          {data.map((i) => (
            <Card key={i.id} variants={rise} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-semibold">{i.id}</p><p className="text-xs text-muted">{fmtDateTime(i.created_at)}{i.appointment_id ? ` · Visit ${i.appointment_id}` : ""}</p></div>
                <div className="flex items-center gap-3"><span className="font-display text-lg font-bold">{pkr(i.total)}</span><Badge tone={statusTone(i.status)}>{statusLabel(i.status)}</Badge>{i.status === "unpaid" && <Button size="sm" onClick={() => setPay(i)}>Pay now</Button>}</div>
              </div>
              <div className="mt-3 divide-y divide-line rounded-xl bg-surface-2 text-sm">
                {i.items.map((x) => <div key={x.item} className="flex justify-between px-4 py-2"><span className="text-muted">{x.item}</span><span>{pkr(x.amount)}</span></div>)}
              </div>
            </Card>
          ))}
        </Stagger>
      )}
      <Modal open={Boolean(pay)} onClose={() => setPay(null)} title="Pay invoice">
        <p className="text-sm text-muted">This is a demonstration payment — no card is charged.</p>
        <div className="mt-4 rounded-xl bg-surface-2 p-4 text-sm"><div className="flex justify-between"><span>{pay?.id}</span><b>{pay && pkr(pay.total)}</b></div></div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPay(null)}>Cancel</Button>
          <Button loading={busy} onClick={async () => { setBusy(true); try { await api(`/patient/invoices/${pay!.id}/pay`, { body: {} }); toast("Payment received. Thank you."); setPay(null); } catch (e) { toast((e as Error).message, "error"); } finally { setBusy(false); } }}><CreditCard className="size-4" />Pay {pay && pkr(pay.total)}</Button>
        </div>
      </Modal>
    </>
  );
}

function Profile() {
  const toast = useToast();
  const { user, refresh } = useAuth();
  const [form, setForm] = useState({ name: user?.name ?? "", phone: user?.phone ?? "", age: String(user?.age ?? "") });
  const [busy, setBusy] = useState(false);
  const history = useApi<{ id: string; text: string; intent: string; status: string; created_at: number }[]>("/patient/queries", ["queries"]);
  return (
    <>
      <PageHeader title="Profile" subtitle="Keep your contact details up to date so our team can reach you." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api("/patient/profile", { method: "PUT", body: form }); await refresh(); toast("Profile updated."); } catch (err) { toast((err as Error).message, "error"); } finally { setBusy(false); } }}>
            <div><Label htmlFor="p-name">Full name</Label><Input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div><Label htmlFor="p-email">Email</Label><Input id="p-email" value={user?.email ?? ""} disabled /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label htmlFor="p-phone">Mobile</Label><Input id="p-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><Label htmlFor="p-age">Age</Label><Input id="p-age" type="number" min={0} max={120} value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} /></div>
            </div>
            <Button type="submit" loading={busy}>Save changes</Button>
          </form>
        </Card>
        <Card className="p-6">
          <h2 className="font-bold">Recent assistant conversations</h2>
          <div className="mt-4 space-y-2">
            {history.loading ? <SkeletonList rows={2} /> : !history.data?.length ? <p className="text-sm text-muted">No conversations yet.</p> : history.data.slice(0, 8).map((q) => (
              <motion.div key={q.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                <span className="truncate">{q.text}</span><span className="shrink-0 text-xs text-muted">{fmtDateTime(q.created_at)}</span>
              </motion.div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

/**
 * Clinic domain service — the ONLY place that reads/writes clinic data.
 * Used by the REST API, the MCP tools and therefore the agents (one source of truth).
 */
import { services } from "../../src/data/clinic.ts";
import { effectiveFlags, serviceEnabled } from "./settings.ts";
import { labPackages } from "../../src/data/kb/index.ts";
import { addDays, dayKeyOf, fromMin, karachiNow, toMin } from "../../src/shared/time.ts";
import type { DoctorShift } from "../../src/types/clinic.ts";
import { clinicConfig, type Flags } from "../config/clinicConfig.ts";
import { db, json, newId } from "../db.ts";
import { emit } from "./events.ts";

export interface DoctorRec {
  id: string;
  name: string;
  specialty: string;
  serviceId: string;
  credentials: string;
  years: number;
  languages: string[];
  bio: string;
  avatar: string;
  active: boolean;
  shifts: DoctorShift[];
}

export interface Appointment {
  id: string;
  patient_id: string;
  doctor_id: string;
  date: string;
  time: string;
  reason: string | null;
  status: "booked" | "completed" | "cancelled";
  source: string;
  notes: string | null;
  prescription: string | null;
  created_at: number;
  updated_at: number;
  patient_name?: string;
  patient_phone?: string;
  doctor_name?: string;
  specialty?: string;
}

export class ClinicError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/* ───────── settings / feature flags ───────── */
export function getFlags(): Flags {
  const row = db().get<{ value: string }>("SELECT value FROM settings WHERE key = 'flags'");
  return { ...clinicConfig.defaultFlags, ...json<Partial<Flags>>(row?.value, {}) };
}
export function setFlags(patch: Partial<Flags>): Flags {
  const next = { ...getFlags(), ...patch };
  db().run("INSERT INTO settings (key, value) VALUES ('flags', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(next));
  emit("settings");
  return next;
}
export function getRedFlags(): string[] {
  const row = db().get<{ value: string }>("SELECT value FROM settings WHERE key = 'redFlags'");
  return json<string[]>(row?.value, clinicConfig.redFlags);
}
export function setRedFlags(list: string[]) {
  db().run("INSERT INTO settings (key, value) VALUES ('redFlags', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(list));
  emit("settings");
}

/* ───────── doctors ───────── */
const toDoctor = (r: Record<string, unknown>): DoctorRec => ({
  id: String(r.id),
  name: String(r.name),
  specialty: String(r.specialty),
  serviceId: String(r.service_id),
  credentials: String(r.credentials ?? ""),
  years: Number(r.years ?? 0),
  languages: json<string[]>(r.languages, []),
  bio: String(r.bio ?? ""),
  avatar: String(r.avatar ?? "ayesha"),
  active: Number(r.active) === 1,
  shifts: json<DoctorShift[]>(r.shifts, []),
});

export function listDoctors(opts: { includeInactive?: boolean; serviceId?: string; q?: string } = {}): DoctorRec[] {
  let list = db().all("SELECT * FROM doctors ORDER BY name").map(toDoctor);
  if (!opts.includeInactive) list = list.filter((d) => d.active && serviceEnabled(d.serviceId));
  if (opts.serviceId) list = list.filter((d) => d.serviceId === opts.serviceId);
  if (opts.q) {
    const q = opts.q.toLowerCase();
    list = list.filter((d) => `${d.name} ${d.specialty} ${d.serviceId}`.toLowerCase().includes(q));
  }
  return list;
}
export function getDoctor(id: string): DoctorRec | undefined {
  const r = db().get("SELECT * FROM doctors WHERE id = ?", id);
  return r ? toDoctor(r) : undefined;
}
export function saveDoctor(d: Partial<DoctorRec> & { name: string; specialty: string; serviceId: string }): DoctorRec {
  const id = d.id ?? `dr-${d.name.toLowerCase().replace(/^dr\.?\s*/, "").replace(/[^a-z]+/g, "-").replace(/(^-|-$)/g, "")}`;
  const existing = getDoctor(id);
  const rec: DoctorRec = {
    id,
    name: d.name,
    specialty: d.specialty,
    serviceId: d.serviceId,
    credentials: d.credentials ?? existing?.credentials ?? "",
    years: d.years ?? existing?.years ?? 0,
    languages: d.languages ?? existing?.languages ?? ["English", "Urdu"],
    bio: d.bio ?? existing?.bio ?? "",
    avatar: d.avatar ?? existing?.avatar ?? "ayesha",
    active: d.active ?? existing?.active ?? true,
    shifts: d.shifts ?? existing?.shifts ?? [],
  };
  db().run(
    `INSERT INTO doctors (id, name, specialty, service_id, credentials, years, languages, bio, avatar, active, shifts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, specialty=excluded.specialty, service_id=excluded.service_id,
       credentials=excluded.credentials, years=excluded.years, languages=excluded.languages, bio=excluded.bio,
       avatar=excluded.avatar, active=excluded.active, shifts=excluded.shifts`,
    rec.id, rec.name, rec.specialty, rec.serviceId, rec.credentials, rec.years, JSON.stringify(rec.languages), rec.bio, rec.avatar, rec.active ? 1 : 0, JSON.stringify(rec.shifts),
  );
  emit("doctors");
  return rec;
}
export function deleteDoctor(id: string) {
  const busy = db().get<{ n: number }>("SELECT COUNT(*) n FROM appointments WHERE doctor_id = ? AND status = 'booked'", id);
  if (busy && busy.n > 0) {
    // keep history intact: deactivate instead of hard delete
    db().run("UPDATE doctors SET active = 0 WHERE id = ?", id);
    emit("doctors");
    return { deactivated: true };
  }
  db().run("DELETE FROM doctors WHERE id = ?", id);
  emit("doctors");
  return { deleted: true };
}

/* ───────── availability & slots ───────── */
export interface Slot {
  time: string;
  status: "free" | "booked" | "blocked" | "past";
}

export function slotsFor(doctorId: string, date: string): Slot[] {
  const doctor = getDoctor(doctorId);
  if (!doctor || !doctor.active) return [];
  const shift = doctor.shifts.find((s) => s.day === dayKeyOf(date));
  if (!shift) return [];
  const blocked = db().all<{ time: string }>("SELECT time FROM blocked_slots WHERE doctor_id = ? AND date = ?", doctorId, date).map((b) => b.time);
  if (blocked.includes("*")) return [];
  const booked = new Set(
    db().all<{ time: string }>("SELECT time FROM appointments WHERE doctor_id = ? AND date = ? AND status = 'booked'", doctorId, date).map((r) => r.time),
  );
  const now = karachiNow();
  const out: Slot[] = [];
  for (const r of shift.ranges)
    for (let m = toMin(r.open); m + clinicConfig.slotMinutes <= toMin(r.close); m += clinicConfig.slotMinutes) {
      const time = fromMin(m);
      const past = date < now.iso || (date === now.iso && m <= now.minutes);
      out.push({ time, status: past ? "past" : booked.has(time) ? "booked" : blocked.includes(time) ? "blocked" : "free" });
    }
  return out;
}

export function bookingDates(): string[] {
  const t = karachiNow().iso;
  return Array.from({ length: clinicConfig.bookingWindowDays }, (_, i) => addDays(t, i));
}

export function nextFreeSlot(doctorId: string, from?: string): { date: string; time: string } | null {
  for (const d of bookingDates()) {
    if (from && d < from) continue;
    const s = slotsFor(doctorId, d).find((x) => x.status === "free");
    if (s) return { date: d, time: s.time };
  }
  return null;
}

export function freeSlots(doctorId: string, date?: string, limit = 8): { date: string; times: string[] } | null {
  for (const d of bookingDates()) {
    if (date && d < date) continue;
    const times = slotsFor(doctorId, d).filter((s) => s.status === "free").map((s) => s.time);
    if (times.length) return { date: d, times: times.slice(0, limit) };
  }
  return null;
}

export function setBlocked(doctorId: string, date: string, time: string, blocked: boolean) {
  if (blocked) db().run("INSERT OR IGNORE INTO blocked_slots (doctor_id, date, time) VALUES (?, ?, ?)", doctorId, date, time);
  else db().run("DELETE FROM blocked_slots WHERE doctor_id = ? AND date = ? AND time = ?", doctorId, date, time);
  emit("availability");
}

export function setShifts(doctorId: string, shifts: DoctorShift[]) {
  const d = getDoctor(doctorId);
  if (!d) throw new ClinicError("Doctor not found", 404);
  for (const s of shifts) for (const r of s.ranges) if (toMin(r.open) >= toMin(r.close)) throw new ClinicError("Each shift must end after it starts.");
  saveDoctor({ ...d, shifts });
  emit("availability");
}

/* ───────── appointments ───────── */
const APPT_SELECT = `SELECT a.*, u.name patient_name, u.phone patient_phone, d.name doctor_name, d.specialty specialty
  FROM appointments a JOIN users u ON u.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id`;

export function listAppointments(f: { patientId?: string; doctorId?: string; date?: string; status?: string } = {}): Appointment[] {
  const where: string[] = [];
  const p: unknown[] = [];
  if (f.patientId) (where.push("a.patient_id = ?"), p.push(f.patientId));
  if (f.doctorId) (where.push("a.doctor_id = ?"), p.push(f.doctorId));
  if (f.date) (where.push("a.date = ?"), p.push(f.date));
  if (f.status) (where.push("a.status = ?"), p.push(f.status));
  return db().all<Appointment>(`${APPT_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY a.date, a.time`, ...p);
}
export function getAppointment(id: string): Appointment | undefined {
  return db().get<Appointment>(`${APPT_SELECT} WHERE a.id = ?`, id);
}

export function bookAppointment(a: { patientId: string; doctorId: string; date: string; time: string; reason?: string; source?: string }): Appointment {
  if (!effectiveFlags(getFlags(), a.patientId).onlineBooking) throw new ClinicError("Online booking is temporarily paused. Please call reception.", 423);
  const doc = getDoctor(a.doctorId);
  if (doc && !serviceEnabled(doc.serviceId)) throw new ClinicError("This service is not available for online booking at the moment.", 423);
  const slot = slotsFor(a.doctorId, a.date).find((s) => s.time === a.time);
  if (!slot) throw new ClinicError("That time is outside the doctor's schedule.");
  if (slot.status === "past") throw new ClinicError("That time has already passed.");
  if (slot.status !== "free") throw new ClinicError("Sorry, that slot was just taken. Please choose another time.", 409);
  const clash = db().get("SELECT id FROM appointments WHERE patient_id = ? AND date = ? AND time = ? AND status = 'booked'", a.patientId, a.date, a.time);
  if (clash) throw new ClinicError("You already have an appointment at this time.", 409);
  const id = newId("CP");
  const now = Date.now();
  db().run(
    "INSERT INTO appointments (id, patient_id, doctor_id, date, time, reason, status, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?, ?, ?)",
    id, a.patientId, a.doctorId, a.date, a.time, a.reason ?? null, a.source ?? "portal", now, now,
  );
  emit("appointments");
  return getAppointment(id)!;
}

export function cancelAppointment(id: string, byPatientId?: string): Appointment {
  const a = getAppointment(id);
  if (!a) throw new ClinicError("Appointment not found.", 404);
  if (byPatientId && a.patient_id !== byPatientId) throw new ClinicError("Appointment not found.", 404);
  if (a.status !== "booked") throw new ClinicError("Only upcoming appointments can be cancelled.");
  db().run("UPDATE appointments SET status = 'cancelled', updated_at = ? WHERE id = ?", Date.now(), id);
  emit("appointments");
  return getAppointment(id)!;
}

export function rescheduleAppointment(id: string, date: string, time: string, byPatientId?: string): Appointment {
  const a = getAppointment(id);
  if (!a || (byPatientId && a.patient_id !== byPatientId)) throw new ClinicError("Appointment not found.", 404);
  if (a.status !== "booked") throw new ClinicError("Only upcoming appointments can be rescheduled.");
  const slot = slotsFor(a.doctor_id, date).find((s) => s.time === time);
  if (!slot || slot.status !== "free") throw new ClinicError("That slot is not available.", 409);
  db().run("UPDATE appointments SET date = ?, time = ?, updated_at = ? WHERE id = ?", date, time, Date.now(), id);
  emit("appointments");
  return getAppointment(id)!;
}

/** Doctor completes a consultation → notes, prescription, optional lab order, and an invoice. */
export function completeAppointment(id: string, doctorId: string, body: { notes?: string; prescription?: string; labTests?: string[] }) {
  const a = getAppointment(id);
  if (!a || a.doctor_id !== doctorId) throw new ClinicError("Appointment not found.", 404);
  if (a.status === "cancelled") throw new ClinicError("This appointment was cancelled.");
  const doctor = getDoctor(doctorId)!;
  db().tx(() => {
    db().run("UPDATE appointments SET status = 'completed', notes = ?, prescription = ?, updated_at = ? WHERE id = ?", body.notes ?? null, body.prescription ?? null, Date.now(), id);
    const svc = services.find((s) => s.id === doctor.serviceId);
    const consult = parsePkr(svc?.fees[0]?.amount ?? "PKR 2,500");
    const items = [{ item: `${svc?.name ?? doctor.specialty} consultation — ${doctor.name}`, amount: consult }];
    const tests = (body.labTests ?? []).filter(Boolean);
    for (const t of tests) items.push({ item: `Lab: ${t}`, amount: labPrice(t) });
    if (!db().get("SELECT id FROM invoices WHERE appointment_id = ?", id))
      db().run("INSERT INTO invoices (id, patient_id, appointment_id, items, total, status, created_at) VALUES (?, ?, ?, ?, ?, 'unpaid', ?)",
        newId("INV"), a.patient_id, id, JSON.stringify(items), items.reduce((s, i) => s + i.amount, 0), Date.now());
    if (tests.length)
      db().run("INSERT INTO lab_reports (id, patient_id, appointment_id, tests, status, summary, created_at) VALUES (?, ?, ?, ?, 'Sample collected', NULL, ?)",
        newId("LAB"), a.patient_id, id, JSON.stringify(tests), Date.now());
  });
  emit("appointments");
  emit("billing");
  emit("labs");
  return getAppointment(id)!;
}

export function updateNotes(id: string, doctorId: string, notes: string, prescription: string) {
  const a = getAppointment(id);
  if (!a || a.doctor_id !== doctorId) throw new ClinicError("Appointment not found.", 404);
  db().run("UPDATE appointments SET notes = ?, prescription = ?, updated_at = ? WHERE id = ?", notes, prescription, Date.now(), id);
  emit("appointments");
  return getAppointment(id)!;
}

/* ───────── billing & labs ───────── */
export const parsePkr = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
const LAB_PRICES: Record<string, number> = { cbc: 800, "fasting glucose": 450, "lipid profile": 1600, hba1c: 1800, "thyroid (tsh)": 1500, "vitamin d": 3200, "urine routine": 500, ecg: 1200 };
export const labPrice = (t: string) => LAB_PRICES[t.toLowerCase()] ?? 1000;
export const LAB_TESTS = ["CBC", "Fasting glucose", "Lipid profile", "HbA1c", "Thyroid (TSH)", "Vitamin D", "Urine routine", "ECG"];

export function listInvoices(patientId?: string) {
  return db()
    .all(`SELECT i.*, u.name patient_name FROM invoices i JOIN users u ON u.id = i.patient_id ${patientId ? "WHERE i.patient_id = ?" : ""} ORDER BY i.created_at DESC`, ...(patientId ? [patientId] : []))
    .map((r) => ({ ...r, items: json(r.items, []) }));
}
export function payInvoice(id: string, patientId: string) {
  const inv = db().get<{ patient_id: string; status: string }>("SELECT patient_id, status FROM invoices WHERE id = ?", id);
  if (!inv || inv.patient_id !== patientId) throw new ClinicError("Invoice not found.", 404);
  db().run("UPDATE invoices SET status = 'paid' WHERE id = ?", id);
  emit("billing");
}
export function listLabReports(patientId?: string) {
  return db()
    .all(`SELECT l.*, u.name patient_name FROM lab_reports l JOIN users u ON u.id = l.patient_id ${patientId ? "WHERE l.patient_id = ?" : ""} ORDER BY l.created_at DESC`, ...(patientId ? [patientId] : []))
    .map((r) => ({ ...r, tests: json(r.tests, []) }));
}
export function getLabReport(id: string) {
  const r = db().get("SELECT * FROM lab_reports WHERE id = ?", id.toUpperCase());
  return r ? ({ ...r, tests: json<string[]>(r.tests, []) } as { id: string; patient_id: string; tests: string[]; status: string; summary: string | null }) : null;
}
export function updateLabReport(id: string, status: string, summary: string) {
  db().run("UPDATE lab_reports SET status = ?, summary = ? WHERE id = ?", status, summary, id);
  emit("labs");
}

export function quoteFees(text: string) {
  const t = text.toLowerCase();
  const rows: { item: string; amount: string }[] = [];
  for (const s of services) {
    const hitSvc = t.includes(s.id) || t.includes(s.name.toLowerCase()) || (s.id === "dental" && /dentist|teeth|tooth/.test(t)) || (s.id === "dermatology" && /skin/.test(t)) || (s.id === "pediatrics" && /child|kid|baby/.test(t));
    for (const f of s.fees) if (hitSvc || t.includes(f.item.toLowerCase())) rows.push({ item: `${s.name} · ${f.item}`, amount: f.amount });
  }
  const pk = labPackages.filter((p) => p.keywords.some((k) => t.includes(k)) || t.includes(p.name.toLowerCase()));
  for (const p of pk.length ? pk : /package/.test(t) ? labPackages : []) rows.push({ item: `${p.name} (${p.tests.join(", ")})`, amount: p.amount });
  if (!rows.length) for (const s of services) rows.push({ item: `${s.name} consultation`, amount: s.fees[0]?.amount ?? s.feeLabel });
  return rows.slice(0, 8);
}

/* ───────── queries, escalations (HITL) ───────── */
export function createEscalation(e: { kind: "urgent" | "callback" | "contact"; patientId?: string | null; queryId?: string | null; name?: string; phone?: string; risk?: string; summary: string }) {
  const id = newId(e.kind === "urgent" ? "P0" : "ESC");
  db().run(
    "INSERT INTO escalations (id, kind, query_id, patient_id, name, phone, risk, summary, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
    id, e.kind, e.queryId ?? null, e.patientId ?? null, e.name ?? null, e.phone ?? null, e.risk ?? null, e.summary, Date.now(),
  );
  emit("escalations");
  return id;
}
export function listEscalations(f: { kind?: string; status?: string } = {}) {
  const where: string[] = [];
  const p: unknown[] = [];
  if (f.kind) (where.push("e.kind = ?"), p.push(f.kind));
  if (f.status) (where.push("e.status = ?"), p.push(f.status));
  return db().all(
    `SELECT e.*, u.name patient_name, u.phone patient_phone FROM escalations e LEFT JOIN users u ON u.id = e.patient_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY CASE e.status WHEN 'pending' THEN 0 ELSE 1 END, CASE e.kind WHEN 'urgent' THEN 0 ELSE 1 END, e.created_at DESC`,
    ...p,
  ).map(withSla);
}
/** SLA timer for the human-in-the-loop queue: due time, breach flag and response time. */
export function withSla<T extends Record<string, unknown>>(e: T) {
  const mins = clinicConfig.slaMinutes[String(e.kind)] ?? 1440;
  const created = Number(e.created_at);
  const due = created + mins * 60000;
  const end = e.decided_at ? Number(e.decided_at) : Date.now();
  return { ...e, sla_minutes: mins, due_at: due, breached: end > due, response_ms: e.decided_at ? Number(e.decided_at) - created : null };
}
export function decideEscalation(id: string, by: { role: string; name: string }, decision: string, note: string) {
  const e = db().get<{ kind: string; status: string; query_id: string | null }>("SELECT kind, status, query_id FROM escalations WHERE id = ?", id);
  if (!e) throw new ClinicError("Escalation not found.", 404);
  // Human-in-the-loop rule: only a doctor can clear an urgent (P0) case.
  if (e.kind === "urgent" && by.role !== "doctor") throw new ClinicError("Only a doctor can clear an urgent case.", 403);
  const status = decision === "send_er" ? "sent_er" : decision === "approve_clinic" ? "approved_clinic" : "resolved";
  db().run("UPDATE escalations SET status = ?, decided_by = ?, decision_note = ?, decided_at = ? WHERE id = ?", status, by.name, note, Date.now(), id);
  if (e.query_id) db().run("UPDATE queries SET status = 'resolved' WHERE id = ?", e.query_id);
  emit("escalations");
  emit("queries");
}

export function listQueries(f: { doctorId?: string; serviceId?: string; patientId?: string } = {}) {
  if (f.patientId) return db().all("SELECT * FROM queries WHERE patient_id = ? ORDER BY created_at DESC", f.patientId);
  if (f.doctorId)
    return db().all(
      `SELECT q.*, u.name patient_name, u.age patient_age FROM queries q LEFT JOIN users u ON u.id = q.patient_id
       WHERE q.doctor_id = ? OR q.service_id = ? OR q.risk = 'escalate' ORDER BY CASE q.risk WHEN 'escalate' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, q.created_at DESC LIMIT 100`,
      f.doctorId, f.serviceId ?? "",
    );
  return db().all("SELECT q.*, u.name patient_name FROM queries q LEFT JOIN users u ON u.id = q.patient_id ORDER BY q.created_at DESC LIMIT 200");
}
export function setQueryStatus(id: string, status: string, reply?: string) {
  db().run("UPDATE queries SET status = ?, reply = COALESCE(?, reply) WHERE id = ?", status, reply ?? null, id);
  emit("queries");
}

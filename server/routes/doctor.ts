/** Doctor workspace routes. A doctor user is linked to a doctor record (users.doctor_id). */
import { Router } from "express";
import { karachiNow } from "../../src/shared/time.ts";
import { db } from "../db.ts";
import { requireRole } from "../lib/auth.ts";
import * as C from "../lib/clinic.ts";

export const doctorRoutes = Router();
doctorRoutes.use(requireRole("doctor"));
const me = (req: { user?: { doctor_id: string | null } | null }) => {
  const d = req.user?.doctor_id ? C.getDoctor(req.user.doctor_id) : undefined;
  if (!d) throw new C.ClinicError("Your account is not linked to a doctor profile.", 403);
  return d;
};

doctorRoutes.get("/overview", (req, res) => {
  const d = me(req);
  const today = karachiNow().iso;
  const all = C.listAppointments({ doctorId: d.id });
  const todays = all.filter((a) => a.date === today && a.status !== "cancelled");
  const upcoming = all.filter((a) => a.date >= today && a.status === "booked");
  const queries = C.listQueries({ doctorId: d.id, serviceId: d.serviceId }) as { status: string }[];
  const urgent = C.listEscalations({ kind: "urgent", status: "pending" });
  res.json({
    doctor: d, today,
    stats: { today: todays.length, completedToday: todays.filter((a) => a.status === "completed").length, upcoming: upcoming.length, openQueries: queries.filter((q) => q.status !== "resolved" && q.status !== "answered").length, urgent: urgent.length },
    todays, nextSlot: C.nextFreeSlot(d.id),
  });
});
doctorRoutes.get("/appointments", (req, res) => {
  const d = me(req);
  res.json(C.listAppointments({ doctorId: d.id, date: (req.query.date as string) || undefined, status: (req.query.status as string) || undefined }));
});
doctorRoutes.post("/appointments/:id/complete", (req, res) => {
  const d = me(req);
  const labTests = Array.isArray(req.body?.labTests) ? req.body.labTests.map(String).slice(0, 8) : [];
  res.json(C.completeAppointment(req.params.id, d.id, { notes: String(req.body?.notes ?? "").slice(0, 2000), prescription: String(req.body?.prescription ?? "").slice(0, 2000), labTests }));
});
doctorRoutes.put("/appointments/:id/notes", (req, res) => {
  const d = me(req);
  res.json(C.updateNotes(req.params.id, d.id, String(req.body?.notes ?? "").slice(0, 2000), String(req.body?.prescription ?? "").slice(0, 2000)));
});
doctorRoutes.get("/queries", (req, res) => {
  const d = me(req);
  res.json(C.listQueries({ doctorId: d.id, serviceId: d.serviceId }));
});
doctorRoutes.post("/queries/:id/reply", (req, res) => {
  me(req);
  C.setQueryStatus(req.params.id, "resolved", `Doctor's reply: ${String(req.body?.reply ?? "").slice(0, 1000)}`);
  res.json({ ok: true });
});
doctorRoutes.get("/queries/:id/trace", (req, res) => {
  const t = db().get<{ steps: string; path: string }>("SELECT steps, path FROM traces WHERE query_id = ?", req.params.id);
  res.json({ steps: JSON.parse(t?.steps ?? "[]"), path: JSON.parse(t?.path ?? "[]") });
});
doctorRoutes.get("/escalations", (_req, res) => res.json(C.listEscalations({ kind: "urgent" })));
doctorRoutes.get("/availability", (req, res) => {
  const d = me(req);
  const date = (req.query.date as string) || C.bookingDates().find((x) => C.slotsFor(d.id, x).length) || C.bookingDates()[0];
  const blockedDay = Boolean(db().get("SELECT 1 FROM blocked_slots WHERE doctor_id = ? AND date = ? AND time = '*'", d.id, date));
  res.json({ shifts: d.shifts, date, dates: C.bookingDates(), blockedDay, slots: blockedDay ? [] : C.slotsFor(d.id, date) });
});
doctorRoutes.put("/shifts", (req, res) => {
  const d = me(req);
  C.setShifts(d.id, Array.isArray(req.body?.shifts) ? req.body.shifts : []);
  res.json(C.getDoctor(d.id));
});
doctorRoutes.post("/block", (req, res) => {
  const d = me(req);
  const { date, time, blocked } = req.body ?? {};
  if (!date || !time) return res.status(400).json({ error: "date and time are required" });
  C.setBlocked(d.id, date, time, Boolean(blocked));
  res.json({ ok: true });
});
doctorRoutes.get("/labs", (req, res) => {
  const d = me(req);
  res.json(db().all(`SELECT l.*, u.name patient_name FROM lab_reports l JOIN users u ON u.id = l.patient_id LEFT JOIN appointments a ON a.id = l.appointment_id
    WHERE a.doctor_id = ? OR l.appointment_id IS NULL ORDER BY l.created_at DESC`, d.id).map((r) => ({ ...r, tests: JSON.parse(String(r.tests)) })));
});
doctorRoutes.put("/labs/:id", (req, res) => {
  me(req);
  C.updateLabReport(req.params.id, String(req.body?.status ?? "Ready"), String(req.body?.summary ?? "").slice(0, 1000));
  res.json({ ok: true });
});

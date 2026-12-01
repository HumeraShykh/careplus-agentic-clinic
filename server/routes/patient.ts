/** Patient portal routes. */
import { Router } from "express";
import { db } from "../db.ts";
import { requireRole } from "../lib/auth.ts";
import * as C from "../lib/clinic.ts";
import { emit } from "../lib/events.ts";

export const patientRoutes = Router();
patientRoutes.use(requireRole("patient"));

patientRoutes.get("/appointments", (req, res) => res.json(C.listAppointments({ patientId: req.user!.id }).reverse()));
patientRoutes.post("/appointments", (req, res) => {
  const { doctorId, date, time, reason } = req.body ?? {};
  if (!doctorId || !date || !time) return res.status(400).json({ error: "Choose a doctor, date and time." });
  res.json(C.bookAppointment({ patientId: req.user!.id, doctorId, date, time, reason: typeof reason === "string" ? reason.slice(0, 300) : undefined, source: "portal" }));
});
patientRoutes.post("/appointments/:id/cancel", (req, res) => res.json(C.cancelAppointment(req.params.id, req.user!.id)));
patientRoutes.post("/appointments/:id/reschedule", (req, res) => res.json(C.rescheduleAppointment(req.params.id, req.body?.date, req.body?.time, req.user!.id)));
patientRoutes.get("/labs", (req, res) => res.json(C.listLabReports(req.user!.id)));
patientRoutes.get("/invoices", (req, res) => res.json(C.listInvoices(req.user!.id)));
patientRoutes.post("/invoices/:id/pay", (req, res) => (C.payInvoice(req.params.id, req.user!.id), res.json({ ok: true })));
patientRoutes.get("/queries", (req, res) => res.json(C.listQueries({ patientId: req.user!.id })));
patientRoutes.get("/profile", (req, res) => res.json(req.user));
patientRoutes.put("/profile", (req, res) => {
  const name = String(req.body?.name ?? "").trim().slice(0, 80);
  if (name.length < 2) return res.status(400).json({ error: "Please enter your full name." });
  db().run("UPDATE users SET name = ?, phone = ?, age = ? WHERE id = ?", name, String(req.body?.phone ?? "").slice(0, 30) || null, Number(req.body?.age) || null, req.user!.id);
  emit("patients");
  res.json(db().get("SELECT id, role, name, email, phone, age FROM users WHERE id = ?", req.user!.id));
});

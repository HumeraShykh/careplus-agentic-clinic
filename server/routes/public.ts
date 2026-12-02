/** Public + auth + assistant routes. */
import { Router } from "express";
import { clinic, faqs, hours, services, testimonials } from "../../src/data/clinic.ts";
import { runAssistant } from "../agents/runner.ts";
import { clinicConfig } from "../config/clinicConfig.ts";
import { db, newId } from "../db.ts";
import { createSession, hashPassword, verifyPassword, type User } from "../lib/auth.ts";
import * as C from "../lib/clinic.ts";
import { emit } from "../lib/events.ts";
import { addFeedback } from "../lib/fde.ts";
import { effectiveFlags, getClinicSettings, serviceEnabled } from "../lib/settings.ts";

export const publicRoutes = Router();
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

publicRoutes.get("/health", (_req, res) => res.json({ ok: true, service: "careplus-api", time: new Date().toISOString() }));

publicRoutes.get("/clinic", (_req, res) =>
  res.json({ clinic, hours, services: services.filter((s) => serviceEnabled(s.id)), languages: getClinicSettings().languages, faqs, testimonials, emergency: clinicConfig.emergencyNumbers, slotMinutes: clinicConfig.slotMinutes, flags: C.getFlags(), bookingDates: C.bookingDates() }));

publicRoutes.get("/doctors", (req, res) =>
  res.json(C.listDoctors({ serviceId: str(req.query.service) || undefined, q: str(req.query.q) || undefined }).map((d) => ({ ...d, nextAvailable: C.nextFreeSlot(d.id) }))));

publicRoutes.get("/doctors/:id/slots", (req, res) => {
  const d = C.getDoctor(req.params.id);
  if (!d) return res.status(404).json({ error: "Doctor not found" });
  const date = str(req.query.date) || C.bookingDates()[0];
  res.json({ doctorId: d.id, date, slots: C.slotsFor(d.id, date) });
});

publicRoutes.post("/contact", (req, res) => {
  const name = str(req.body?.name, 80), phone = str(req.body?.phone, 30), message = str(req.body?.message, 1000);
  if (!name || !phone || message.length < 5) return res.status(400).json({ error: "Please enter your name, phone and a short message." });
  const id = C.createEscalation({ kind: "contact", name, phone, summary: `${str(req.body?.subject, 60) || "General"}: ${message}`, patientId: req.user?.role === "patient" ? req.user.id : null });
  res.json({ ok: true, ticketId: id });
});

/* ── auth ── */
const publicUser = (u: User) => ({ id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone, age: u.age, doctorId: u.doctor_id });

publicRoutes.post("/auth/login", (req, res) => {
  const email = str(req.body?.email, 120).toLowerCase();
  const row = db().get<User & { password_hash: string }>("SELECT * FROM users WHERE email = ?", email);
  if (!row || !verifyPassword(str(req.body?.password, 200), row.password_hash)) return res.status(401).json({ error: "Incorrect email or password." });
  res.json({ token: createSession(row.id), user: publicUser(row) });
});

publicRoutes.post("/auth/register", (req, res) => {
  const name = str(req.body?.name, 80), email = str(req.body?.email, 120).toLowerCase(), password = str(req.body?.password, 200), phone = str(req.body?.phone, 30);
  if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) return res.status(400).json({ error: "Enter your name, a valid email and a password of at least 8 characters." });
  if (db().get("SELECT id FROM users WHERE email = ?", email)) return res.status(409).json({ error: "An account with this email already exists." });
  const id = newId("u");
  db().run("INSERT INTO users (id, role, name, email, password_hash, phone, age, doctor_id, created_at) VALUES (?, 'patient', ?, ?, ?, ?, ?, NULL, ?)",
    id, name, email, hashPassword(password), phone || null, Number(req.body?.age) || null, Date.now());
  emit("patients");
  const u = db().get<User>("SELECT * FROM users WHERE id = ?", id)!;
  res.json({ token: createSession(id), user: publicUser(u) });
});

publicRoutes.post("/auth/logout", (req, res) => {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) db().run("DELETE FROM sessions WHERE token = ?", h.slice(7));
  res.json({ ok: true });
});

publicRoutes.get("/auth/me", (req, res) => (req.user ? res.json({ user: publicUser(req.user) }) : res.status(401).json({ error: "Not signed in" })));

/* ── assistant (multi-agent) ── */
publicRoutes.post("/assistant/chat", async (req, res, next) => {
  try {
    const message = str(req.body?.message, 1000);
    if (!message) return res.status(400).json({ error: "Please type a message." });
    const sessionId = str(req.body?.sessionId, 64) || newId("SESSION");
    const u = req.user;
    const result = await runAssistant(message, { user: u ? { id: u.id, role: u.role, name: u.name, phone: u.phone } : null, sessionId });
    emit("queries");
    emit("traces");
    res.json(result);
  } catch (e) {
    next(e);
  }
});

/** Feature flags evaluated for one session/user (staged rollout). */
publicRoutes.get("/flags", (req, res) => res.json(effectiveFlags(C.getFlags(), req.user?.id ?? (str(req.query.sid, 60) || "anonymous"))));

/** Feedback flywheel: thumbs up/down on any agent answer (patients in chat, doctors on routed queries). */
const feedback = (req: import("express").Request, res: import("express").Response) => {
  const rating = req.body?.value === "up" || req.body?.rating === "up" ? "up" : "down";
  const id = addFeedback({ traceId: str(req.body?.traceId, 40) || undefined, queryId: str(req.body?.queryId, 40) || undefined, userId: req.user?.id ?? null, role: req.user?.role ?? "visitor", rating, comment: str(req.body?.comment, 500) || undefined });
  res.json({ ok: true, id });
};
publicRoutes.post("/assistant/feedback", feedback);
publicRoutes.post("/feedback", feedback);

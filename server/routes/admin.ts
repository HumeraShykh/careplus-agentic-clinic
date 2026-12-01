/** Admin console routes + the shared escalation decision endpoint. */
import { Router } from "express";
import { analyticsSnapshot } from "../agents/analytics.ts";
import { runEvals } from "../agents/evals.ts";
import { agents } from "../agents/registry.ts";
import { llmAvailable } from "../agents/llm.ts";
import { clinicConfig } from "../config/clinicConfig.ts";
import { db, json } from "../db.ts";
import { requireRole } from "../lib/auth.ts";
import * as C from "../lib/clinic.ts";
import { clientCount, emit } from "../lib/events.ts";
import { callMcp, listMcpTools } from "../mcp/client.ts";

export const escalationRoutes = Router();
escalationRoutes.post("/:id/decide", requireRole("doctor", "admin"), (req, res) => {
  C.decideEscalation(String(req.params.id), { role: req.user!.role, name: req.user!.name }, String(req.body?.decision ?? "resolve"), String(req.body?.note ?? "").slice(0, 500));
  res.json({ ok: true });
});

export const adminRoutes = Router();
adminRoutes.use(requireRole("admin"));

adminRoutes.get("/overview", (_req, res) => {
  const a = analyticsSnapshot();
  res.json({ ...a, pendingEscalations: C.listEscalations({ status: "pending" }).length, liveClients: clientCount() });
});
adminRoutes.get("/analytics", (_req, res) => res.json(analyticsSnapshot()));

adminRoutes.get("/doctors", (_req, res) => res.json(C.listDoctors({ includeInactive: true }).map((d) => ({ ...d, upcoming: C.listAppointments({ doctorId: d.id, status: "booked" }).length }))));
adminRoutes.post("/doctors", (req, res) => {
  const b = req.body ?? {};
  if (!b.name || !b.specialty || !b.serviceId) return res.status(400).json({ error: "Name, specialty and service are required." });
  if (!b.id && C.listDoctors({ includeInactive: true }).some((d) => d.name.toLowerCase() === String(b.name).toLowerCase())) return res.status(409).json({ error: "A doctor with this name already exists." });
  res.json(C.saveDoctor({ ...b, shifts: Array.isArray(b.shifts) && b.shifts.length ? b.shifts : [{ day: "mon", ranges: [{ open: "09:00", close: "13:00" }] }, { day: "wed", ranges: [{ open: "09:00", close: "13:00" }] }] }));
});
adminRoutes.put("/doctors/:id", (req, res) => {
  const d = C.getDoctor(req.params.id);
  if (!d) return res.status(404).json({ error: "Doctor not found" });
  res.json(C.saveDoctor({ ...d, ...req.body, id: d.id }));
});
adminRoutes.delete("/doctors/:id", (req, res) => res.json(C.deleteDoctor(req.params.id)));

adminRoutes.get("/appointments", (req, res) => res.json(C.listAppointments({ status: (req.query.status as string) || undefined, doctorId: (req.query.doctorId as string) || undefined, date: (req.query.date as string) || undefined }).reverse()));
adminRoutes.post("/appointments/:id/cancel", (req, res) => res.json(C.cancelAppointment(req.params.id)));
adminRoutes.get("/patients", (_req, res) =>
  res.json(db().all(`SELECT u.id, u.name, u.email, u.phone, u.age, u.created_at, (SELECT COUNT(*) FROM appointments a WHERE a.patient_id = u.id) visits FROM users u WHERE role = 'patient' ORDER BY u.name`)));
adminRoutes.get("/escalations", (_req, res) => res.json(C.listEscalations()));
adminRoutes.get("/queries", (_req, res) => res.json(C.listQueries()));

adminRoutes.get("/traces", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  res.json(db().all("SELECT t.id, t.input, t.output, t.intent, t.lang, t.agent, t.path, t.flags, t.ms, t.mode, t.feedback, t.created_at, u.name user_name FROM traces t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.created_at DESC LIMIT ?", limit)
    .map((t) => ({ ...t, path: json(t.path, []), flags: json(t.flags, {}) })));
});
adminRoutes.get("/traces/:id", (req, res) => {
  const t = db().get("SELECT * FROM traces WHERE id = ?", req.params.id);
  if (!t) return res.status(404).json({ error: "Trace not found" });
  res.json({ ...t, path: json(t.path, []), steps: json(t.steps, []), flags: json(t.flags, {}) });
});

adminRoutes.get("/agents", (_req, res) => {
  const counts = Object.fromEntries(db().all<{ agent: string; n: number }>("SELECT agent, COUNT(*) n FROM traces GROUP BY agent").map((r) => [r.agent, r.n]));
  res.json(agents.map((a) => ({ name: a.name, role: a.role, instructions: a.instructions, tools: a.tools, handoffs: a.handoffs, runs: counts[a.name] ?? 0 })));
});

adminRoutes.get("/settings", (_req, res) => res.json({ flags: C.getFlags(), redFlags: C.getRedFlags(), config: clinicConfig, llmAvailable: llmAvailable() }));
adminRoutes.put("/settings", (req, res) => {
  const f = req.body?.flags ?? {};
  const allowed = Object.keys(clinicConfig.defaultFlags);
  const patch = Object.fromEntries(Object.entries(f).filter(([k]) => allowed.includes(k)));
  if ("assistantRolloutPercent" in patch) patch.assistantRolloutPercent = Math.max(0, Math.min(100, Number(patch.assistantRolloutPercent) || 0));
  const flags = C.setFlags(patch);
  if (Array.isArray(req.body?.redFlags)) C.setRedFlags(req.body.redFlags.map((s: unknown) => String(s).toLowerCase().trim()).filter(Boolean));
  res.json({ flags, redFlags: C.getRedFlags() });
});

adminRoutes.get("/evals", (_req, res) => res.json(db().all<{ summary: string }>("SELECT summary FROM eval_runs ORDER BY created_at DESC LIMIT 10").map((r) => json(r.summary, {}))));
adminRoutes.post("/evals/run", async (_req, res) => {
  const s = await runEvals({ save: true });
  emit("evals");
  res.json(s);
});

adminRoutes.get("/mcp/tools", async (_req, res) => {
  const tools = await listMcpTools();
  const stats = Object.fromEntries(db().all<{ tool: string; n: number; ok: number; avg: number }>("SELECT tool, COUNT(*) n, SUM(ok) ok, AVG(ms) avg FROM mcp_calls GROUP BY tool").map((r) => [r.tool, r]));
  res.json(tools.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, calls: stats[t.name]?.n ?? 0, okRate: stats[t.name] ? Math.round((stats[t.name].ok / stats[t.name].n) * 100) : null, avgMs: stats[t.name] ? Math.round(stats[t.name].avg) : null })));
});
adminRoutes.get("/mcp/calls", (_req, res) => res.json(db().all("SELECT * FROM mcp_calls ORDER BY id DESC LIMIT 100").map((c) => ({ ...c, args: json(c.args, {}), result: json(c.result, null) }))));
adminRoutes.post("/mcp/call", async (req, res) => {
  const r = await callMcp(String(req.body?.tool ?? ""), req.body?.args ?? {}, "admin-console");
  emit("mcp");
  res.json(r);
});

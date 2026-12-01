/** FDE Workspace API (admin only): discovery, live config, flags + rollout, evals, observability, feedback, HITL SLA, readiness, metrics, handover. */
import { Router } from "express";
import { runEvals } from "../agents/evals.ts";
import { agents } from "../agents/registry.ts";
import { db, json } from "../db.ts";
import { requireRole } from "../lib/auth.ts";
import * as C from "../lib/clinic.ts";
import { emit } from "../lib/events.ts";
import * as F from "../lib/fde.ts";
import { BOOL_FLAGS, LOCKED_AGENTS, TOGGLEABLE_AGENTS, getClinicSettings, getRollout, resetClinicSettings, saveClinicSettings, setRollout } from "../lib/settings.ts";
import { services } from "../../src/data/clinic.ts";

export const fdeRoutes = Router();
fdeRoutes.use(requireRole("admin"));
const s = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* Discovery */
fdeRoutes.get("/discovery", (_req, res) => res.json(F.listDiscovery()));
fdeRoutes.post("/discovery", (req, res) => res.json({ id: F.saveDiscovery({ id: s(req.body?.id, 40) || undefined, kind: s(req.body?.kind, 20), data: req.body?.data }) }));
fdeRoutes.delete("/discovery/:id", (req, res) => (F.deleteDiscovery(String(req.params.id)), res.json({ ok: true })));

/* Live clinic configuration */
fdeRoutes.get("/config", (_req, res) =>
  res.json({ settings: getClinicSettings(), services: services.map((x) => ({ id: x.id, name: x.name })), toggleableAgents: TOGGLEABLE_AGENTS, lockedAgents: LOCKED_AGENTS, redFlags: C.getRedFlags() }));
fdeRoutes.put("/config", (req, res) => {
  const b = req.body ?? {};
  const patch: Record<string, unknown> = {};
  for (const k of ["name", "tagline", "phone", "email"]) if (typeof b[k] === "string") patch[k] = s(b[k], 160);
  if (b.bookingWindowDays !== undefined) patch.bookingWindowDays = Number(b.bookingWindowDays);
  for (const k of ["hours", "fees", "services", "languages", "agents"]) if (b[k] && typeof b[k] === "object") patch[k] = b[k];
  if (Array.isArray(b.redFlags)) C.setRedFlags(b.redFlags.map((x: unknown) => String(x).toLowerCase().trim()).filter(Boolean).slice(0, 200));
  res.json(saveClinicSettings(patch));
});
fdeRoutes.post("/config/reset", (_req, res) => res.json(resetClinicSettings()));

/* Feature flags + staged rollout */
fdeRoutes.get("/flags", (_req, res) => {
  const flags = C.getFlags();
  res.json({ flags, rollout: getRollout(flags), keys: BOOL_FLAGS });
});
fdeRoutes.put("/flags", (req, res) => {
  const patch: Record<string, unknown> = {};
  for (const k of BOOL_FLAGS) if (typeof req.body?.flags?.[k] === "boolean") patch[k] = req.body.flags[k];
  const r = req.body?.rollout ?? {};
  if (r.aiAssistant !== undefined) patch.assistantRolloutPercent = Math.max(0, Math.min(100, Math.round(Number(r.aiAssistant) || 0)));
  const flags = C.setFlags(patch);
  const rollout = setRollout(r, flags);
  emit("config");
  res.json({ flags, rollout, keys: BOOL_FLAGS });
});

/* Evals: history, run, custom cases */
fdeRoutes.get("/evals", (_req, res) => {
  const runs = db().all<{ summary: string }>("SELECT summary FROM eval_runs ORDER BY created_at DESC LIMIT 30").map((r) => json<Record<string, unknown>>(r.summary, {}));
  res.json({ runs, custom: F.listCustomEvals(), categories: F.EVAL_CATEGORIES, intents: ["greeting", "triage", "booking", "schedule", "billing", "lab", "faq", "handoff"], agents: agents.map((a) => a.name) });
});
fdeRoutes.post("/evals/run", async (_req, res) => {
  const out = await runEvals({ save: true });
  emit("evals");
  res.json(out);
});
fdeRoutes.post("/evals/cases", (req, res) => {
  const id = F.addCustomEval({ category: s(req.body?.category, 20), input: s(req.body?.input), expect: req.body?.expect ?? {}, source: s(req.body?.source, 40) || "admin" });
  if (req.body?.feedbackId) F.resolveFeedback(s(req.body.feedbackId, 40), "eval", `Converted to eval ${id}`);
  res.json({ id });
});
fdeRoutes.delete("/evals/cases/:id", (req, res) => (F.deleteCustomEval(String(req.params.id)), res.json({ ok: true })));

/* Observability */
const PRICE_PER_1K = 0.0006; // USD, blended estimate for a small hosted LLM (rules mode costs nothing)
fdeRoutes.get("/traces", (req, res) => {
  const where: string[] = [];
  const p: unknown[] = [];
  const add = (sql: string, v: unknown) => (where.push(sql), p.push(v));
  if (s(req.query.agent)) add("t.agent = ?", s(req.query.agent));
  if (s(req.query.intent)) add("t.intent = ?", s(req.query.intent));
  if (s(req.query.q)) add("(t.input LIKE ? OR t.output LIKE ?)", `%${s(req.query.q, 80)}%`), p.push(`%${s(req.query.q, 80)}%`);
  if (s(req.query.feedback)) add("t.feedback = ?", s(req.query.feedback));
  const hours = Number(req.query.hours) || 0;
  if (hours) add("t.created_at >= ?", Date.now() - hours * 3600000);
  const rows = db().all<Record<string, unknown>>(`SELECT t.*, u.name user_name FROM traces t LEFT JOIN users u ON u.id = t.user_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY t.created_at DESC LIMIT 300`, ...p);
  let list = rows.map((t) => {
    const steps = json<{ kind: string; tool?: string; ok?: boolean; detail: string; agent: string }[]>(t.steps, []);
    const flags = json<{ criticScore?: number; risk?: string; guardrail?: string[] }>(t.flags, {});
    const toolCalls = steps.filter((x) => x.kind === "action").length;
    const errors = steps.filter((x) => x.kind === "observation" && x.ok === false).length;
    const chars = String(t.input).length + String(t.output).length + steps.reduce((n, x) => n + x.detail.length, 0) + 600; // + system prompt
    const tokens = Math.ceil(chars / 4);
    return { id: t.id, query_id: t.query_id, input: t.input, output: t.output, intent: t.intent, lang: t.lang, agent: t.agent, path: json<string[]>(t.path, []), ms: t.ms, mode: t.mode, feedback: t.feedback, created_at: t.created_at, user_name: t.user_name,
      risk: flags.risk ?? "low", critic: flags.criticScore ?? null, guardrail: flags.guardrail ?? [], toolCalls, errors, tokens, costUsd: Math.round(tokens * PRICE_PER_1K * 1000) / 1e6 };
  });
  if (s(req.query.risk)) list = list.filter((t) => t.risk === s(req.query.risk));
  if (req.query.errors === "1") list = list.filter((t) => t.errors > 0);
  const lat = list.map((t) => Number(t.ms)).sort((a, b) => a - b);
  const pct = (q: number) => (lat.length ? lat[Math.min(lat.length - 1, Math.floor(q * lat.length))] : 0);
  const byAgent: Record<string, { runs: number; ms: number; errors: number }> = {};
  for (const t of list) {
    const a = (byAgent[String(t.agent)] ??= { runs: 0, ms: 0, errors: 0 });
    a.runs++, (a.ms += Number(t.ms)), (a.errors += t.errors ? 1 : 0);
  }
  res.json({
    items: list.slice(0, 150),
    summary: { count: list.length, p50: pct(0.5), p95: pct(0.95), toolCalls: list.reduce((n, t) => n + t.toolCalls, 0), errorRate: list.length ? Math.round((list.filter((t) => t.errors).length / list.length) * 100) : 0,
      tokens: list.reduce((n, t) => n + t.tokens, 0), costUsd: Math.round(list.reduce((n, t) => n + t.costUsd, 0) * 10000) / 10000,
      byAgent: Object.entries(byAgent).map(([agent, v]) => ({ agent, runs: v.runs, avgMs: Math.round(v.ms / v.runs), errors: v.errors })).sort((a, b) => b.runs - a.runs) },
    agents: agents.map((a) => a.name),
  });
});

/* Feedback flywheel */
fdeRoutes.get("/feedback", (_req, res) => res.json({ items: F.listFeedback(), kb: F.listKb() }));
fdeRoutes.post("/feedback/:id/dismiss", (req, res) => (F.resolveFeedback(String(req.params.id), "dismissed", s(req.body?.note) || "Dismissed"), res.json({ ok: true })));
fdeRoutes.post("/kb", (req, res) => {
  const id = F.addKb({ title: s(req.body?.title, 120), text: s(req.body?.text, 1500), keywords: s(req.body?.keywords, 300), source: req.body?.feedbackId ? "feedback" : "admin" });
  if (req.body?.feedbackId) F.resolveFeedback(s(req.body.feedbackId, 40), "kb", `Knowledge base updated (${id})`);
  res.json({ id });
});
fdeRoutes.delete("/kb/:id", (req, res) => (F.deleteKb(String(req.params.id)), res.json({ ok: true })));

/* HITL SLA, readiness, metrics, handover */
fdeRoutes.get("/sla", (_req, res) => res.json(F.slaSummary()));
fdeRoutes.get("/readiness", (_req, res) => res.json({ ...F.readiness(), ...F.successMetrics() }));
fdeRoutes.put("/readiness/:key", (req, res) => (F.setReadiness(String(req.params.key), Boolean(req.body?.done), s(req.body?.note, 200)), res.json({ ok: true })));
fdeRoutes.get("/handover", (_req, res) => res.json(F.handover()));

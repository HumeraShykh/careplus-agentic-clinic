/**
 * Runner: the agent loop (OpenAI Agents SDK style).
 *   input guardrail → memory → planner → [agent → tool calls → handoff]* (max turns) → output guardrail → critic → memory → trace
 */
import { getFlags, getRedFlags } from "../lib/clinic.ts";
import { agentEnabled, effectiveFlags, languageEnabled } from "../lib/settings.ts";
import { db, newId } from "../db.ts";
import { critic, type CriticReport } from "./critic.ts";
import { inputGuardrail, outputGuardrail } from "./guardrails.ts";
import { detectLang } from "./language.ts";
import { loadMemory, memoryAgent, memoryKey, saveMemory } from "./memory.ts";
import { agentByName } from "./registry.ts";
import { INTENT_AGENT } from "./router.ts";
import { intelligentPlan, isEmergency, reviewPublicReply } from "./intelligence.ts";
import { clinicConfig } from "../config/clinicConfig.ts";
import type { Artifact, Ctx, Intent, Risk, SessionUser, Step } from "./types.ts";

export interface ChatResult {
  traceId: string;
  queryId: string;
  reply: string;
  lang: string;
  intent: Intent;
  risk: Risk;
  path: string[];
  steps: Step[];
  artifacts: Artifact[];
  guardrail: string[];
  critic: CriticReport | null;
  ticketId?: string;
  booked?: string;
  ms: number;
  mode: "rules" | "llm";
}

const MAX_TURNS = 6;

export async function runAssistant(message: string, opts: { user: SessionUser | null; sessionId: string; persist?: boolean; forceRules?: boolean }): Promise<ChatResult> {
  const t0 = performance.now();
  // Feature flags evaluated per session (staged rollout: stable hash bucket < rollout %)
  const flags = effectiveFlags(getFlags(), opts.user?.id ?? opts.sessionId);
  if (opts.forceRules) flags.llmMode = false;
  const redFlags = [...clinicConfig.redFlags, ...getRedFlags()];
  const emergency = isEmergency(message, redFlags);
  const lang = detectLang(message);
  const ctx: Ctx = {
    input: message, raw: message, full: message, lang, user: opts.user, sessionId: opts.sessionId, flags, steps: [], artifacts: [],
    memory: { turns: 0 }, risk: "low", intent: "faq", blocked: false, grounded: false, mode: "rules", queryId: newId("Q"),
  };
  const key = memoryKey(ctx);
  ctx.memory = loadMemory(key);
  const path: string[] = [];
  const texts: string[] = [];
  let guard: string[] = [];
  let report: CriticReport | null = null;

  const SUPPORT = ["Guardrail Agent", "Memory Agent", "Critic Agent"];
  const mainAgent = () => [...path].reverse().find((a) => !SUPPORT.includes(a)) ?? "Supervisor Agent";
  const finish = (reply: string): ChatResult => {
    const ms = Math.round(performance.now() - t0);
    ctx.steps.push({ agent: mainAgent(), kind: "final", detail: reply.slice(0, 200) });
    const res: ChatResult = { traceId: newId("TR"), queryId: ctx.queryId!, reply, lang, intent: ctx.intent, risk: ctx.risk, path, steps: ctx.steps, artifacts: ctx.artifacts, guardrail: guard, critic: report, ticketId: ctx.ticketId, booked: ctx.booked, ms, mode: ctx.mode };
    if (opts.persist !== false) {
      saveMemory(key, ctx.memory);
      db().run("INSERT INTO traces (id, query_id, user_id, input, output, intent, lang, agent, path, steps, flags, ms, mode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        res.traceId, ctx.queryId, opts.user?.id ?? null, ctx.full, reply, ctx.intent, lang, mainAgent(), JSON.stringify(path), JSON.stringify(ctx.steps),
        JSON.stringify({ guardrail: guard, criticScore: report?.score, risk: ctx.risk, booked: ctx.booked, ticket: ctx.ticketId }), ms, ctx.mode, Date.now());
    }
    return res;
  };

  // Rollout flag: a percentage of sessions get the assistant (canary release)
  if (!flags.aiAssistant && !emergency) {
    path.push("Supervisor Agent");
    ctx.steps.push({ agent: "Supervisor Agent", kind: "thought", detail: "Assistant disabled for this session by feature flag." });
    return finish("The virtual assistant is not available right now. Please use the patient portal or call reception during clinic hours.");
  }

  // 1 · Input guardrail (tripwire)
  const g = inputGuardrail(message, lang, Boolean(ctx.memory.offered));
  guard = [...g.flags];
  ctx.input = g.text;
  ctx.full = g.text;
  ctx.steps.push({ agent: "Guardrail Agent", kind: "guardrail", detail: g.ok ? `Input passed${g.flags.length ? ` (${g.flags.join(", ")})` : ""}.` : `Input tripwire: ${g.flags.join(", ")}.` });
  path.push("Guardrail Agent");
  if (!g.ok && !emergency) return finish(g.message!);

  // Client configuration: languages the clinic has enabled for the assistant
  if (!languageEnabled(lang) && !emergency) {
    ctx.steps.push({ agent: "Guardrail Agent", kind: "guardrail", detail: `Language "${lang}" is turned off in the clinic configuration.` });
    guard.push("language_disabled");
    return finish("Sorry, this clinic's assistant currently accepts messages in English only. Please write your question in English, or call reception.");
  }

  // 2 · Memory
  await memoryAgent.run(ctx);
  path.push("Memory Agent");

  // 3 · Plan (Supervisor + Planner)
  const steps = await intelligentPlan(ctx, redFlags, opts.forceRules);
  ctx.intent = steps[0].intent;
  path.push("Supervisor Agent");
  ctx.steps.push({ agent: "Supervisor Agent", kind: "plan", detail: steps.length > 1 ? `Multi-intent plan: ${steps.map((s, i) => `${i + 1}. ${s.intent} ("${s.text}")`).join(" → ")}` : `Intent: ${ctx.intent} → ${INTENT_AGENT[ctx.intent]}` });

  // 4 · Agent loop with handoffs
  let turns = 0;
  for (const step of steps) {
    if (ctx.risk === "escalate") break;
    ctx.input = step.text;
    let current = INTENT_AGENT[step.intent];
    while (current && turns < MAX_TURNS) {
      turns++;
      if (!agentEnabled(current)) {
        const fallback = current === "Human Handoff Agent" ? null : "Human Handoff Agent";
        ctx.steps.push({ agent: "Supervisor Agent", kind: "handoff", detail: `${current} is switched off in the clinic configuration${fallback && agentEnabled(fallback) ? ` → ${fallback}` : ""}.` });
        if (!fallback || !agentEnabled(fallback)) {
          texts.push("This service is not available through the assistant right now. Please use the patient portal or call reception.");
          break;
        }
        current = fallback;
        continue;
      }
      const agent = agentByName(current)!;
      if (path[path.length - 1] !== current) path.push(current);
      const r = await agent.run(ctx);
      if (r.text) texts.push(r.text);
      if (ctx.blocked || !r.handoff) break;
      ctx.steps.push({ agent: current, kind: "handoff", detail: `${current} → ${r.handoff}` });
      current = r.handoff;
    }
  }
  ctx.input = ctx.full;
  if (ctx.memory.offered && ctx.booked) ctx.memory.offered = undefined;
  ctx.memory.lastIntent = ctx.intent;

  // 5 · Output guardrail
  const health = ctx.intent === "triage" || ctx.risk !== "low";
  const og = outputGuardrail(texts.join("\n\n"), lang, health);
  guard = [...guard, ...og.flags];
  ctx.steps.push({ agent: "Guardrail Agent", kind: "guardrail", detail: `Output check: ${og.flags.length ? og.flags.join(", ") : "clean"}.` });
  let reply = og.text;

  // 6 · Critic (feature-flagged)
  if (flags.criticAgent && agentEnabled("Critic Agent")) {
    const c = critic(ctx, reply, og.ok);
    reply = c.text;
    report = c.report;
    path.push("Critic Agent");
    ctx.steps.push({ agent: "Critic Agent", kind: "critic", detail: `Score ${Math.round(c.report.score * 100)}% — ${Object.entries(c.report.checks).map(([k, v]) => `${k} ${v ? "✓" : "✗"}`).join(", ")}${c.report.revised ? " · revised" : ""}` });
  }

  // The model reviews public administrative answers, never overrides an emergency or a completed write.
  const approved = flags.criticAgent && agentEnabled("Critic Agent") ? await reviewPublicReply(ctx, reply) : null;
  if (approved !== null) {
    ctx.steps.push({ agent: "Critic Agent", kind: "critic", detail: `LLM evidence review: ${approved ? "approved" : "rejected"}.` });
    if (!approved) { if (report) { report.checks.grounded = false; report.score = Object.values(report.checks).filter(Boolean).length / Object.keys(report.checks).length; report.revised = true; } reply = "I cannot verify that answer reliably. Please contact reception for confirmation."; ctx.artifacts = []; }
  }
  // Final safety validation runs AFTER any critic modification.
  if (ctx.risk !== "escalate") {
    const final = outputGuardrail(reply, lang, health);
    reply = final.text; guard = [...new Set([...guard, ...final.flags])];
  }

  // 7 · Persist the patient query so it appears on the doctor dashboard
  if (opts.persist !== false) {
    const status = ctx.risk === "escalate" ? "urgent" : ctx.intent === "triage" || ctx.intent === "handoff" ? "open" : "answered";
    db().run("INSERT INTO queries (id, patient_id, doctor_id, service_id, text, reply, agent, intent, risk, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ctx.queryId, opts.user?.role === "patient" ? opts.user.id : null, ctx.doctorId ?? null, ctx.serviceId ?? null, ctx.full, reply, mainAgent(), ctx.intent, ctx.risk, status, Date.now());
  }
  return finish(reply);
}

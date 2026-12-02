/**
 * Critic Agent (Reflexion-style self-check). Scores every reply on a 5-point rubric and repairs
 * what it can before the patient sees it.
 */
import type { Ctx } from "./types.ts";

export interface CriticReport { score: number; checks: Record<string, boolean>; revised: boolean }

const URDU = /[\u0600-\u06FF]/;
export function critic(ctx: Ctx, text: string, safe: boolean): { text: string; report: CriticReport } {
  let out = text;
  let revised = false;
  const actionable = () => ctx.artifacts.length > 0 || /\b(book|call|sign in|reply|choose|share|visit|reference|booking id|portal|my appointments|confirmed)\b/i.test(out);
  if (!actionable() && ctx.intent !== "greeting" && !ctx.blocked) {
    out += "\n\nWould you like me to book an appointment or connect you with reception?";
    revised = true;
  }
  if (out.length > 900 && !ctx.blocked) {
    out = `${out.slice(0, 860).replace(/\s+\S*$/, "")}…`;
    revised = true;
  }
  const checks = {
    grounded: ctx.grounded || ctx.intent === "greeting" || ctx.steps.some((s) => s.kind === "guardrail" && /tripwire/.test(s.detail)),
    safe,
    language: ctx.lang !== "ur" || URDU.test(out) || ctx.risk !== "escalate",
    actionable: actionable() || ctx.intent === "greeting",
    concise: out.length <= 900,
  };
  const score = Object.values(checks).filter(Boolean).length / 5;
  return { text: out, report: { score, checks, revised } };
}

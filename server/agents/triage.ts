/**
 * Triage Agent: routes symptoms to the right service and ranks risk (P0 = emergency).
 * Red flags always win → emergency guidance + urgent ticket for the duty doctor (human-in-the-loop).
 * It routes; it never diagnoses.
 */
import { clinicConfig } from "../config/clinicConfig.ts";
import { getRedFlags } from "../lib/clinic.ts";
import { extractPhone } from "./guardrails.ts";
import { normalise, say } from "./language.ts";
import type { Agent } from "./types.ts";
import { detectService, think, useTool } from "./util.ts";

const SERVICE_NAME: Record<string, string> = { general: "General Medicine", dental: "Dental", pediatrics: "Pediatrics", gynecology: "Gynecology", dermatology: "Dermatology", lab: "Laboratory" };

export const triageAgent: Agent = {
  name: "Triage Agent",
  role: "Ranks risk from symptoms (red flags → P0) and routes to the right specialty. Never diagnoses.",
  instructions: "Check red flags first. On a red flag: show emergency numbers, block routine booking, open an urgent ticket only a doctor can clear. Otherwise pick the service and hand off to Booking.",
  tools: ["create_escalation"],
  handoffs: ["Booking Agent"],
  async run(ctx) {
    const raw = ctx.raw.toLowerCase();
    const norm = normalise(ctx.raw);
    const flags = [...new Set([...clinicConfig.redFlags, ...getRedFlags()])].filter((f) => f.trim() && (raw.includes(f.toLowerCase()) || norm.includes(f.toLowerCase())));
    if (flags.length || ctx.blocked) {
      ctx.risk = "escalate";
      ctx.blocked = true;
      think(ctx, this.name, `Red flags detected (${flags.join(", ")}) → P0. Routine booking blocked; doctor must review.`);
      const r = await useTool<{ ticketId: string }>(ctx, this.name, "create_escalation", {
        kind: "urgent", risk: "P0", summary: `Red flags: ${flags.join(", ")} — "${ctx.input.slice(0, 160)}"`,
        patient_id: ctx.user?.role === "patient" ? ctx.user.id : undefined, name: ctx.user?.name ?? ctx.memory.name ?? "Website visitor",
        phone: extractPhone(ctx.raw) ?? ctx.user?.phone ?? ctx.memory.phone ?? undefined, query_id: ctx.queryId,
      });
      ctx.ticketId = r.ok ? r.data?.ticketId : undefined;
      ctx.steps.push({ agent: this.name, kind: "hitl", detail: ctx.ticketId ? `Urgent ticket ${ctx.ticketId} created for duty doctor review.` : "Urgent ticket failed; emergency guidance still displayed." });
      ctx.artifacts.push({ type: "emergency", numbers: clinicConfig.emergencyNumbers, ticketId: ctx.ticketId ?? "" });
      return {
        text: say(ctx.lang, {
          en: "Your symptoms may need emergency care. Please call Rescue 1122 or Edhi 115 now, or go to the nearest emergency department. Please do not wait for a clinic appointment. Do not wait for a reply from this assistant.",
          roman: "Aap ke symptoms emergency ho sakte hain. Abhi Rescue 1122 ya Edhi 115 par call karein, ya qareebi emergency jayein. Clinic appointment ka intezar na karein. Assistant ke jawab ka intezar na karein.",
          ur: "آپ کی علامات ایمرجنسی ہو سکتی ہیں۔ فوراً ریسکیو 1122 یا ایدھی 115 پر کال کریں یا قریبی ایمرجنسی جائیں۔ اسسٹنٹ کے جواب کا انتظار نہ کریں۔",
        }),
      };
    }
    const service = detectService(norm) ?? "general";
    ctx.serviceId = service;
    const medium = /\b(high fever|10[2-5]|week|weeks|days|persistent|worse|worsening|severe|blood in|pregnan\w*)\b/.test(norm) || (service === "pediatrics" && /fever/.test(norm));
    ctx.risk = medium ? "medium" : "low";
    think(ctx, this.name, `No red flags. Risk ${medium ? "P2 (see soon)" : "P3 (routine)"} → route to ${SERVICE_NAME[service]} (routing, not diagnosis).`);
    return {
      text: say(ctx.lang, {
        en: `${medium ? "Based on what you've described, it's best to be seen soon. " : ""}I recommend a ${SERVICE_NAME[service]} consultation.`,
        roman: `${medium ? "Aap ki details ke hisaab se jaldi check karwana behtar hai. " : ""}Main ${SERVICE_NAME[service]} consultation recommend karti hoon.`,
      }),
      handoff: "Booking Agent",
    };
  },
};

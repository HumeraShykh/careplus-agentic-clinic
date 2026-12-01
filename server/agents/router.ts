/**
 * Supervisor / Router Agent + Planner.
 * Classifies intent with transparent keyword scoring (rules-first reliability), and splits
 * multi-intent messages into an ordered plan (triage always first: safety before convenience).
 */
import { normalise } from "./language.ts";
import type { Agent, Ctx, Intent } from "./types.ts";
import { SYMPTOMS, parseTime } from "./util.ts";

const RULES: [Intent, RegExp, number][] = [
  ["booking", /\b(book\w*|appointment|slot|slots|available|availability|see (a |the )?(doctor|dr|dentist)|visit|consult\w*|reserve)\b/g, 1],
  ["schedule", /\b(my appointments?|my bookings?|cancel\w*|reschedul\w*|postpone|move my|change my|upcoming|cp-[a-z0-9]{4,5})\b/g, 1.6],
  ["billing", /\b(fee|fees|price|prices|cost|costs|charges?|invoice\w*|bills?|billing|pay|payment due|outstanding|package|how much)\b/g, 1],
  ["lab", /\b(lab reports?|reports?|results?|lab-[a-z0-9]{4,5})\b/g, 1.6],
  ["faq", /\b(timings?|hours|open|close|closed|address|location|where|parking|insurance|bring|payment methods?|privacy|languages?|vaccination schedule|services|weekend|sunday)\b/g, 1],
  ["handoff", /\b(human|real person|talk to (someone|a person|reception)|speak to|call me|call back|callback|complaint|receptionist|staff member)\b/g, 1.5],
  ["greeting", /^(hi|hello|hey|salam|assalam[ou] ?alaikum|aoa|good (morning|evening|afternoon)|thanks?|thank you|shukriya)\b/g, 0.5],
];

export function scoreIntents(text: string, redFlags: string[]): Record<Intent, number> {
  const t = normalise(text);
  const raw = text.toLowerCase();
  const s: Record<Intent, number> = { greeting: 0, triage: 0, booking: 0, schedule: 0, billing: 0, lab: 0, faq: 0, handoff: 0 };
  for (const [intent, re, w] of RULES) s[intent] += (t.match(re)?.length ?? 0) * w;
  if (SYMPTOMS.test(t)) s.triage += 1.2;
  if (redFlags.some((f) => raw.includes(f) || t.includes(f))) s.triage += 100;
  // "test price" style questions are billing, not lab results
  if (s.billing > 0 && /\b(test|tests)\b/.test(t) && s.lab > 0 && !/lab-\w+|result|report/.test(t)) s.lab = 0;
  return s;
}

export function classify(text: string, redFlags: string[], ctx?: Pick<Ctx, "memory">): { intent: Intent; scores: Record<Intent, number> } {
  const scores = scoreIntents(text, redFlags);
  // follow-up on offered slots: "10:20 please", "the first one", "yes book it"
  if (ctx?.memory.offered && (parseTime(text) || /\b(first|earliest|yes|ok|okay|confirm|book it|that one)\b/i.test(text)) && scores.triage < 100) scores.booking += 2;
  const ranked = (Object.entries(scores) as [Intent, number][]).sort((a, b) => b[1] - a[1]);
  const [best, score] = ranked[0];
  if (score <= 0) return { intent: "faq", scores };
  if (best === "greeting" && ranked[1][1] > 0) return { intent: ranked[1][0], scores };
  return { intent: best, scores };
}

export interface PlanStep { intent: Intent; text: string }

/** Planner: split "fees for dental and book Dr Hassan tomorrow" into ordered sub-tasks. */
export function plan(text: string, redFlags: string[], ctx?: Pick<Ctx, "memory">): PlanStep[] {
  const parts = text.split(/\s*(?:,|;|\band then\b|\bthen\b|\balso\b|\bplus\b|\band\b)\s*/i).map((p) => p.trim()).filter((p) => p.length > 2);
  const whole = classify(text, redFlags, ctx).intent;
  if (parts.length < 2) return [{ intent: whole, text }];
  const steps: PlanStep[] = [];
  for (const p of parts) {
    const { intent, scores } = classify(p, redFlags, ctx);
    if (Math.max(...Object.values(scores)) <= 0 || intent === "greeting") continue;
    const prev = steps.find((s) => s.intent === intent);
    if (prev) prev.text += ` ${p}`;
    else steps.push({ intent, text: p });
  }
  if (steps.length < 2) return [{ intent: whole, text }];
  // triage first; triage already hands off to Booking, so a separate booking step is merged into it
  const triage = steps.find((s) => s.intent === "triage");
  let ordered = steps;
  if (triage) {
    const booking = steps.find((s) => s.intent === "booking");
    if (booking) triage.text += ` ${booking.text}`;
    ordered = [triage, ...steps.filter((s) => s !== triage && s.intent !== "booking")];
  }
  return ordered.slice(0, 3);
}

export const INTENT_AGENT: Record<Intent, string> = {
  greeting: "Supervisor Agent",
  triage: "Triage Agent",
  booking: "Booking Agent",
  schedule: "Scheduler Agent",
  billing: "Billing Agent",
  lab: "Lab Reports Agent",
  faq: "FAQ Agent",
  handoff: "Human Handoff Agent",
};

export const supervisor: Agent = {
  name: "Supervisor Agent",
  role: "Classifies each request, builds a plan for multi-part messages and hands off to the right specialist.",
  instructions: "Score intents with rules first; triage always runs before booking; never answer clinical questions yourself.",
  tools: [],
  handoffs: Object.values(INTENT_AGENT).filter((n) => n !== "Supervisor Agent"),
  async run(ctx) {
    const name = ctx.memory.name ?? ctx.user?.name;
    return {
      text: `Hello${name ? ` ${name.split(" ")[0]}` : ""}, I'm the CarePlus virtual assistant. I can book or change appointments, suggest the right doctor for your symptoms, share fees and timings, and check lab reports. How can I help today?`,
    };
  },
};

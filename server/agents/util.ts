/** Shared helpers for agents: MCP tool calls with ReAct trace steps, and date/time/service parsing. */
import { addDays, dayKeyOf, karachiNow } from "../../src/shared/time.ts";
import { callMcp } from "../mcp/client.ts";
import type { Ctx } from "./types.ts";

/** ReAct: Action (MCP tools/call) → Observation, both recorded in the trace. */
export async function useTool<T = any>(ctx: Ctx, agent: string, tool: string, args: Record<string, unknown>) {
  ctx.steps.push({ agent, kind: "action", tool, detail: `MCP tools/call ${tool}(${JSON.stringify(args)})` });
  const r = await callMcp<T>(tool, args, `agent:${agent}`);
  const preview = JSON.stringify(r.ok ? r.data : { error: r.error });
  ctx.steps.push({ agent, kind: "observation", tool, ok: r.ok, ms: r.ms, detail: preview.length > 280 ? `${preview.slice(0, 280)}…` : preview });
  if (r.ok) ctx.grounded = true;
  return r;
}

export const think = (ctx: Ctx, agent: string, detail: string) => ctx.steps.push({ agent, kind: "thought", detail });

const DAYS: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const KEY_IDX: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function parseDate(text: string): string | undefined {
  const t = text.toLowerCase();
  const today = karachiNow().iso;
  const iso = t.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  if (/day after tomorrow/.test(t)) return addDays(today, 2);
  if (/\btomorrow\b/.test(t)) return addDays(today, 1);
  if (/\btoday\b|\btonight\b/.test(t)) return today;
  for (const [name, idx] of Object.entries(DAYS))
    if (new RegExp(`\\b(${name}|${name.slice(0, 3)})\\b`).test(t)) {
      for (let i = 0; i < 7; i++) if (KEY_IDX[dayKeyOf(addDays(today, i))] === idx) return addDays(today, /next/.test(t) && i === 0 ? 7 : i);
    }
  const dm = t.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
  if (dm) {
    const y = Number(today.slice(0, 4));
    const m = MONTHS.indexOf(dm[2]) + 1;
    let d = `${y}-${String(m).padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
    if (d < today) d = `${y + 1}${d.slice(4)}`;
    return d;
  }
  return undefined;
}

export function parseTime(text: string): string | undefined {
  const t = text.toLowerCase();
  const m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ?? t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (!m) return undefined;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export function partOfDay(text: string): "morning" | "afternoon" | "evening" | undefined {
  const t = text.toLowerCase();
  if (/\bmorning\b|subah/.test(t)) return "morning";
  if (/\bafternoon\b|dopahar/.test(t)) return "afternoon";
  if (/\bevening\b|\bnight\b|shaam/.test(t)) return "evening";
  return undefined;
}

const SERVICE_WORDS: [string, RegExp][] = [
  ["dental", /\b(dent(al|ist)|tooth|teeth|toothache|gum|gums|cavity|braces|filling|scaling)\b/],
  ["pediatrics", /\b(child|children|kid|kids|baby|infant|son|daughter|vaccin\w*|pediatric\w*|paediatric\w*)\b/],
  ["gynecology", /\b(pregnan\w*|period|periods|menstrual|gyn(a)?ecolog\w*|pcos|women'?s health|prenatal)\b/],
  ["dermatology", /\b(skin|acne|rash|eczema|hair ?fall|itch\w*|dermatolog\w*|pimples?|allergy on skin)\b/],
];
export function detectService(text: string): string | undefined {
  const t = text.toLowerCase();
  for (const [id, re] of SERVICE_WORDS) if (re.test(t)) return id;
  if (/\b(general|physician|checkup|check-up|fever|cough|cold|flu|blood pressure|bp|diabetes|sugar)\b/.test(t)) return "general";
  return undefined;
}

export const SYMPTOMS = /\b(fever|pain|ache|aches|cough|cold|flu|headache|migraine|vomit\w*|diarrh\w*|rash|itch\w*|sore throat|dizzy|dizziness|nausea|swelling|swollen|infection|bleeding|injury|burn|allergy|breath\w*|chest|sick|unwell|toothache|symptoms?|hurts?|feeling (unwell|sick|weak)|weak(ness)?|tired)\b/;

/**
 * Live client configuration (FDE "configure, don't rewrite").
 * Defaults come from src/data/clinic.ts + server/config/clinicConfig.ts. Admin edits are stored in the
 * settings table and applied in place, so every agent, API route and page sees them instantly — no code change.
 */
import { clinic, hours, services } from "../../src/data/clinic.ts";
import { knowledgeBase } from "../../src/data/kb/index.ts";
import { prettyTime } from "../../src/shared/time.ts";
import type { TimeRange } from "../../src/types/clinic.ts";
import { clinicConfig, type Flags } from "../config/clinicConfig.ts";
import { db, json, liveDb } from "../db.ts";
import { emit } from "./events.ts";

export type LangKey = "en" | "ur" | "roman";
export interface ClinicSettings {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  bookingWindowDays: number;
  hours: { key: string; ranges: TimeRange[] }[];
  fees: Record<string, string>;
  services: Record<string, boolean>;
  languages: Record<LangKey, boolean>;
  agents: Record<string, boolean>;
}

/** Agents an admin may switch off. Supervisor, Guardrail and Triage stay on: patient safety is not configurable. */
export const TOGGLEABLE_AGENTS = ["Booking Agent", "Scheduler Agent", "Billing Agent", "Lab Reports Agent", "FAQ Agent", "Human Handoff Agent", "Critic Agent"];
export const LOCKED_AGENTS = ["Supervisor Agent", "Guardrail Agent", "Triage Agent", "Memory Agent"];

const DEFAULTS: ClinicSettings = {
  name: clinic.name,
  tagline: clinic.tagline,
  phone: clinic.phoneDisplay,
  email: clinic.email,
  bookingWindowDays: clinicConfig.bookingWindowDays,
  hours: hours.map((h) => ({ key: h.key, ranges: h.ranges.map((r) => ({ ...r })) })),
  fees: Object.fromEntries(services.map((s) => [s.id, s.feeLabel])),
  services: Object.fromEntries(services.map((s) => [s.id, true])),
  languages: { en: true, ur: true, roman: true },
  agents: Object.fromEntries(TOGGLEABLE_AGENTS.map((a) => [a, true])),
};
const FEE_ROWS = Object.fromEntries(services.map((s) => [s.id, s.fees.map((f) => ({ ...f }))]));
const KB_HOURS = knowledgeBase.find((d) => d.id === "kb-hours")!;
const KB_FEES = knowledgeBase.find((d) => d.id === "kb-fees")!;
const KB_FEES_DEFAULT = KB_FEES.text;

export function getClinicSettings(): ClinicSettings {
  const saved = json<Partial<ClinicSettings>>(liveDb().get<{ value: string }>("SELECT value FROM settings WHERE key = 'clinicSettings'")?.value, {});
  return {
    ...DEFAULTS,
    ...saved,
    fees: { ...DEFAULTS.fees, ...saved.fees },
    services: { ...DEFAULTS.services, ...saved.services },
    languages: { ...DEFAULTS.languages, ...saved.languages },
    agents: { ...DEFAULTS.agents, ...saved.agents },
    hours: saved.hours?.length === 7 ? saved.hours : DEFAULTS.hours,
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function validateSettings(s: ClinicSettings): string | null {
  if (!s.name.trim() || s.name.length > 80) return "Clinic name is required (max 80 characters).";
  if (!/^[\d\s+()-]{7,20}$/.test(s.phone)) return "Enter a valid phone number.";
  if (!/^\S+@\S+\.\S+$/.test(s.email)) return "Enter a valid email address.";
  if (!(s.bookingWindowDays >= 1 && s.bookingWindowDays <= 60)) return "Booking window must be 1–60 days.";
  for (const h of s.hours) for (const r of h.ranges) if (!TIME.test(r.open) || !TIME.test(r.close) || r.open >= r.close) return `Check the hours for ${h.key}: opening must be before closing (HH:MM).`;
  if (!Object.values(s.services).some(Boolean)) return "At least one service must stay enabled.";
  if (!s.languages.en) return "English must stay enabled.";
  return null;
}

export function saveClinicSettings(patch: Partial<ClinicSettings>): ClinicSettings {
  const cur = getClinicSettings();
  const next = { ...cur, ...patch } as ClinicSettings;
  for (const k of ["fees", "services", "languages", "agents"] as const) next[k] = { ...cur[k], ...(patch[k] ?? {}) } as never;
  next.bookingWindowDays = Number(next.bookingWindowDays);
  const err = validateSettings(next);
  if (err) throw Object.assign(new Error(err), { status: 400 });
  liveDb().run("INSERT INTO settings (key, value) VALUES ('clinicSettings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(next));
  applyClinicSettings(next);
  emit("config");
  return next;
}
export function resetClinicSettings() {
  liveDb().run("DELETE FROM settings WHERE key = 'clinicSettings'");
  applyClinicSettings(DEFAULTS);
  emit("config");
  return DEFAULTS;
}

const fmtRanges = (r: TimeRange[]) => (r.length ? r.map((x) => `${prettyTime(x.open)}–${prettyTime(x.close)}`).join(" and ") : "closed");

/** Mutates the shared clinic objects in place so every module reading them sees the new values. */
export function applyClinicSettings(s: ClinicSettings = getClinicSettings()) {
  clinic.name = s.name;
  clinic.tagline = s.tagline;
  clinic.phoneDisplay = s.phone;
  clinic.phoneTel = `+92${s.phone.replace(/\D/g, "").replace(/^0/, "")}`;
  clinic.email = s.email;
  clinicConfig.name = s.name;
  clinicConfig.phone = s.phone;
  clinicConfig.email = s.email;
  clinicConfig.bookingWindowDays = s.bookingWindowDays;
  for (const h of hours) h.ranges = (s.hours.find((x) => x.key === h.key)?.ranges ?? h.ranges).map((r) => ({ ...r }));
  for (const sv of services) {
    sv.feeLabel = s.fees[sv.id] ?? sv.feeLabel;
    sv.fees = FEE_ROWS[sv.id].map((f, i) => (i === 0 ? { ...f, amount: s.fees[sv.id]?.replace(/^From\s+/i, "") ?? f.amount } : f));
  }
  KB_HOURS.text = `Clinic hours: ${hours.map((h) => `${h.label} ${fmtRanges(h.ranges)}`).join(". ")}. Doctors keep their own schedules within these hours; the patient portal shows live free slots.`;
  const changed = services.some((sv) => DEFAULTS.fees[sv.id] !== s.fees[sv.id]);
  KB_FEES.text = changed ? `Consultation fees: ${services.filter((sv) => s.services[sv.id]).map((sv) => `${sv.name} ${sv.feeLabel}`).join(". ")}. Lab tests are priced separately; ask the assistant for package prices.` : KB_FEES_DEFAULT;
  void import("../agents/retriever.ts").then((m) => m.rebuildIndex());
}

export const serviceEnabled = (id: string) => getClinicSettings().services[id] !== false;
export const agentEnabled = (name: string) => LOCKED_AGENTS.includes(name) || getClinicSettings().agents[name] !== false;
export const languageEnabled = (l: LangKey) => getClinicSettings().languages[l] !== false;

/* ───────── feature flags with staged rollout ───────── */
type BoolFlag = Exclude<keyof Flags, "assistantRolloutPercent">;
export const BOOL_FLAGS: BoolFlag[] = ["onlineBooking", "aiAssistant", "criticAgent", "labReportsPortal", "llmMode"];
export const bucket = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 100;

export function getRollout(flags: Flags): Record<BoolFlag, number> {
  const saved = json<Partial<Record<BoolFlag, number>>>(db().get<{ value: string }>("SELECT value FROM settings WHERE key = 'rollout'")?.value, {});
  const r = Object.fromEntries(BOOL_FLAGS.map((f) => [f, 100])) as Record<BoolFlag, number>;
  Object.assign(r, saved);
  r.aiAssistant = flags.assistantRolloutPercent; // legacy field stays the source of truth for the assistant
  return r;
}
export function setRollout(patch: Partial<Record<BoolFlag, number>>, flags: Flags) {
  const next = { ...getRollout(flags) };
  for (const [k, v] of Object.entries(patch)) if (BOOL_FLAGS.includes(k as BoolFlag)) next[k as BoolFlag] = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  db().run("INSERT INTO settings (key, value) VALUES ('rollout', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(next));
  return next;
}
/** A flag is ON for a session when it is enabled AND the session's stable hash bucket falls inside the rollout %. */
export function effectiveFlags(flags: Flags, sessionId: string): Flags {
  const r = getRollout(flags);
  const out = { ...flags };
  for (const f of BOOL_FLAGS) {
    const b = f === "aiAssistant" ? bucket(sessionId) : bucket(`${f}:${sessionId}`);
    out[f] = Boolean(flags[f]) && b < r[f];
  }
  return out;
}

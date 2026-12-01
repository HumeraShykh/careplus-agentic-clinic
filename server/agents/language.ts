/** Language detection. Replies default to English; Urdu-script or Roman-Urdu messages get a reply in the same language for key messages. */
import type { Lang } from "./types.ts";

const ROMAN = /\b(hai|hain|kya|kia|mujhe|mujhay|mera|meri|mere|kab|kaise|kese|chahiye|chahye|karna|karni|krna|aap|nahi|nhi|nahin|dard|bukhar|kal|aaj|theek|batao|btao|hoga|wala|wali|kitne|kitni|kahan|kidhar|shukriya|krwana|karwana|lena|milega|milegi|sakta|sakti)\b/g;

export function detectLang(text: string): Lang {
  if (/[\u0600-\u06FF]/.test(text)) return "ur";
  return (text.toLowerCase().match(ROMAN)?.length ?? 0) >= 1 ? "roman" : "en";
}

/** Pick the patient's language when a translation exists, otherwise English. */
export function say(lang: Lang, t: { en: string; ur?: string; roman?: string }): string {
  return (lang !== "en" && t[lang]) || t.en;
}

export const langLabel: Record<Lang, string> = { en: "English", ur: "Urdu", roman: "Roman Urdu" };

/** Normalise common Roman-Urdu / Urdu tokens to English keywords so intent rules work in all three. */
const MAP: [RegExp, string][] = [
  [/\b(bukhar|bukhaar)\b|بخار/g, " fever "],
  [/\b(dard)\b|درد/g, " pain "],
  [/\b(khansi|khaansi)\b|کھانسی/g, " cough "],
  [/\b(daant|dant)\b|دانت/g, " tooth "],
  [/\b(kal)\b/g, " tomorrow "],
  [/\b(aaj)\b/g, " today "],
  [/\b(fees?|qeemat|qimat|kitne paise|kitna)\b|فیس/g, " fee price "],
  [/\b(timing|waqt|kab khulta)\b|اوقات/g, " timings hours "],
  [/\b(appointment|apointment)\b|اپوائنٹمنٹ/g, " appointment "],
  [/\b(chahiye|chahye|chaiye)\b/g, " need "],
  [/\b(bacha|bachay|bachche)\b|بچہ/g, " child "],
  [/\b(jild)\b/g, " skin "],
  [/\b(report)\b|رپورٹ/g, " report "],
  [/ڈاکٹر/g, " doctor "],
];
export function normalise(text: string): string {
  let t = ` ${text.toLowerCase()} `;
  for (const [re, w] of MAP) t = t.replace(re, w);
  return t.replace(/\s+/g, " ").trim();
}

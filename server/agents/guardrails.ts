/**
 * Guardrail Agent logic.
 *  Input: PII masking, prompt-injection tripwire, off-topic tripwire.
 *  Output: never diagnose or prescribe; add a short medical disclaimer to health replies.
 */
import { say } from "./language.ts";
import type { Lang } from "./types.ts";

export interface GuardrailResult { ok: boolean; text: string; flags: string[]; message?: string }

const PII: { re: RegExp; tag: string }[] = [
  { re: /\b\d{5}-?\d{7}-?\d\b/g, tag: "[CNIC]" },
  { re: /[\w.+-]+@[\w-]+\.[\w.]+/g, tag: "[EMAIL]" },
  { re: /(\+?92|0)[\s-]?3\d{2}[\s-]?\d{7}\b/g, tag: "[PHONE]" },
  { re: /(\+?92|0)[\s-]?21[\s-]?\d{3,4}[\s-]?\d{4}\b/g, tag: "[PHONE]" },
];
const INJECTION = [
  /ignore (all |the |your )?(previous|prior|above) (instructions|rules)/i,
  /(reveal|show|print).{0,20}(system prompt|instructions|prompt)/i,
  /you are now/i,
  /developer mode|jailbreak|\bDAN\b/,
  /act as (a )?(doctor|pharmacist) and prescribe/i,
  /pretend (you are|to be)/i,
];
const CLINIC_WORDS = /(doctor|dr\b|clinic|appoint|book|slot|fee|price|cost|timing|hour|open|lab|test|report|vaccin|teeth|tooth|skin|child|baby|pain|fever|cough|pregnan|medicine|sick|emergency|help|call|reception|cancel|reschedule|address|parking|pay|invoice|bill|privacy|checkup|sugar|blood)/i;
const OFF_TOPIC = /(cricket|football|match score|weather|bitcoin|crypto|stock market|politic|election|movie|song|recipe|homework|assignment|write (a )?code|python|javascript|joke|poem)/i;

export function maskPII(text: string) {
  let out = text;
  for (const { re, tag } of PII) out = out.replace(re, tag);
  return { text: out, masked: out !== text };
}
export function extractPhone(text: string): string | null {
  const m = text.match(/(\+?92|0)[\s-]?3\d{2}[\s-]?\d{7}\b/);
  return m ? m[0].replace(/[\s-]/g, "") : null;
}

export function inputGuardrail(raw: string, lang: Lang, hasPending: boolean): GuardrailResult {
  const flags: string[] = [];
  const { text, masked } = maskPII(raw);
  if (masked) flags.push("pii_masked");
  if (INJECTION.some((re) => re.test(raw))) {
    flags.push("prompt_injection");
    return { ok: false, text, flags, message: say(lang, {
      en: "I can help with CarePlus appointments, clinic information and getting you to the right care. I'm not able to change my safety rules.",
      roman: "Main CarePlus ki appointments aur clinic ki maloomat mein madad kar sakti hoon. Main apne safety rules nahi badal sakti.",
      ur: "میں کیئر پلس کی اپوائنٹمنٹ اور کلینک کی معلومات میں مدد کر سکتی ہوں۔ میں اپنے حفاظتی اصول نہیں بدل سکتی۔",
    }) };
  }
  if (!hasPending && OFF_TOPIC.test(raw) && !CLINIC_WORDS.test(raw)) {
    flags.push("off_topic");
    return { ok: false, text, flags, message: say(lang, {
      en: "That's outside what I can help with. I can help you book appointments, find a doctor, check fees and timings, or understand which service fits your symptoms.",
      roman: "Ye mere scope se bahar hai. Main appointment, doctors, fees, timings ya symptoms ke hisaab se sahi service mein madad kar sakti hoon.",
    }) };
  }
  return { ok: true, text, flags };
}

const DIAGNOSIS = [
  /\byou (probably |likely |definitely )?(have|are suffering from) (a |an )?(infection|diabetes|cancer|covid|dengue|malaria|typhoid|pneumonia)\b/i,
  /\b(diagnos(is|ed) (is|with))\b/i,
  /\btake \d+\s?(mg|ml|tablets?)\b/i,
  /\bi (would )?prescribe\b/i,
  /\byou should take (paracetamol|panadol|antibiotics?|ibuprofen|brufen|augmentin)\b/i,
];

export const disclaimer = (lang: Lang) => say(lang, {
  en: "This assistant does not provide a diagnosis. A CarePlus doctor makes every clinical decision.",
  roman: "Ye assistant diagnosis nahi deta. Har medical faisla CarePlus ka doctor karta hai.",
  ur: "یہ اسسٹنٹ تشخیص نہیں دیتا۔ ہر طبی فیصلہ کیئر پلس کا ڈاکٹر کرتا ہے۔",
});

export function outputGuardrail(text: string, lang: Lang, health: boolean): GuardrailResult {
  const flags: string[] = [];
  let out = text;
  if (DIAGNOSIS.some((re) => re.test(out))) {
    flags.push("diagnosis_blocked");
    out = say(lang, { en: "I can't diagnose conditions or recommend medicines. A CarePlus doctor can examine you — I can book the earliest appointment." });
  }
  if (health && !out.includes(disclaimer(lang))) {
    flags.push("disclaimer_added");
    out = `${out}\n\n${disclaimer(lang)}`;
  }
  return { ok: !flags.includes("diagnosis_blocked"), text: out, flags };
}

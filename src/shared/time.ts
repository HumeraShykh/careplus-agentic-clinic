import type { DayKey } from "../types/clinic.ts";

const KEYS: DayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const TZ = "Asia/Karachi";

/** Current date (YYYY-MM-DD) and minutes-since-midnight in Karachi. */
export function karachiNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const iso = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number(get("hour")) % 24;
  return { iso, minutes: hour * 60 + Number(get("minute")), dayKey: dayKeyOf(iso) };
}

export function dayKeyOf(iso: string): DayKey {
  return KEYS[new Date(`${iso}T12:00:00Z`).getUTCDay()] ?? "sun";
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

export function fromMin(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

export function prettyDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${iso}T12:00:00Z`),
  );
}

export function prettyTime(hhmm: string): string {
  const [h, m] = hhmm.split(":");
  const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? "PM" : "AM"}`;
}

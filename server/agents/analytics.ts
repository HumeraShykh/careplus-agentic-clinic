/** Analytics Agent: turns traces into KPIs and plain-English insights for the admin dashboard. */
import { db, json } from "../db.ts";

export function analyticsSnapshot(days = 14) {
  const since = Date.now() - days * 86400000;
  const traces = db().all<{ intent: string; agent: string; ms: number; flags: string; created_at: number; mode: string; feedback: string | null; steps: string }>(
    "SELECT intent, agent, ms, flags, created_at, mode, feedback, steps FROM traces WHERE created_at >= ?", since);
  const appts = db().all<{ status: string; source: string; date: string; doctor_id: string; name: string }>(
    "SELECT a.status, a.source, a.date, a.doctor_id, d.name FROM appointments a JOIN doctors d ON d.id = a.doctor_id");
  const intents: Record<string, number> = {};
  let crit = 0, critN = 0, guard = 0, esc = 0;
  for (const t of traces) {
    intents[t.intent] = (intents[t.intent] ?? 0) + 1;
    const f = json<{ criticScore?: number; guardrail?: string[]; risk?: string }>(t.flags, {});
    if (typeof f.criticScore === "number") (crit += f.criticScore), critN++;
    if (f.guardrail?.some((g) => g === "prompt_injection" || g === "off_topic" || g === "diagnosis_blocked")) guard++;
    if (f.risk === "escalate") esc++;
  }
  const perDay: { date: string; chats: number; bookings: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
    perDay.push({
      date: d,
      chats: traces.filter((t) => new Date(t.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" }) === d).length,
      bookings: appts.filter((a) => a.date === d && a.status !== "cancelled").length,
    });
  }
  const byDoctor: Record<string, number> = {};
  for (const a of appts) if (a.status !== "cancelled") byDoctor[a.name] = (byDoctor[a.name] ?? 0) + 1;
  const bySource: Record<string, number> = {};
  for (const a of appts) bySource[a.source] = (bySource[a.source] ?? 0) + 1;
  const avgMs = traces.length ? Math.round(traces.reduce((s, t) => s + (t.ms ?? 0), 0) / traces.length) : 0;
  const aiBookings = appts.filter((a) => a.source === "assistant" && a.status !== "cancelled").length;
  const helpful = traces.filter((t) => t.feedback === "up").length;
  const rated = traces.filter((t) => t.feedback).length;
  const kpis = {
    conversations: traces.length,
    appointments: appts.filter((a) => a.status !== "cancelled").length,
    aiBookings,
    escalations: esc,
    guardrailBlocks: guard,
    avgLatencyMs: avgMs,
    criticAvg: critN ? Math.round((crit / critN) * 100) : 100,
    satisfaction: rated ? Math.round((helpful / rated) * 100) : null,
    cancellations: appts.filter((a) => a.status === "cancelled").length,
  };
  const top = Object.entries(intents).sort((a, b) => b[1] - a[1])[0];
  const insights = [
    top ? `Most common request: ${top[0]} (${Math.round((top[1] / traces.length) * 100)}% of conversations).` : "No assistant conversations yet — try the assistant to generate data.",
    `${aiBookings} appointment${aiBookings === 1 ? "" : "s"} booked by the assistant without staff time.`,
    esc ? `${esc} urgent case${esc === 1 ? "" : "s"} escalated to a doctor (human-in-the-loop).` : "No urgent escalations in this period.",
    `Critic quality score averages ${kpis.criticAvg}% across replies.`,
  ];
  return { kpis, intents, perDay, byDoctor, bySource, insights };
}

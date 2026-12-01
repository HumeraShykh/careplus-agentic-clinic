/** Memory Agent: short-term conversation memory per signed-in patient or guest session (persisted in SQLite). */
import { db, json } from "../db.ts";
import { extractPhone } from "./guardrails.ts";
import type { Agent, Ctx, Memory } from "./types.ts";

export const memoryKey = (ctx: Pick<Ctx, "user" | "sessionId">) => (ctx.user ? `user:${ctx.user.id}` : `session:${ctx.sessionId}`);

export function loadMemory(key: string): Memory {
  const row = db().get<{ data: string }>("SELECT data FROM memory WHERE key = ?", key);
  return json<Memory>(row?.data, { turns: 0 });
}

export function saveMemory(key: string, m: Memory) {
  db().run("INSERT INTO memory (key, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at", key, JSON.stringify(m), Date.now());
}

export const memoryAgent: Agent = {
  name: "Memory Agent",
  role: "Remembers the patient's name, phone, preferred doctor and offered slots across turns.",
  instructions: "Load memory before the run; extract stable facts; persist after the run. Never store clinical details beyond the session.",
  tools: [],
  handoffs: [],
  async run(ctx) {
    const m = ctx.memory;
    const name = ctx.raw.match(/\bmy name is ([a-z][a-z .'-]{1,40})/i)?.[1]?.trim();
    if (name) m.name = name;
    const phone = extractPhone(ctx.raw);
    if (phone) m.phone = phone;
    if (ctx.user) {
      m.name ??= ctx.user.name;
      if (ctx.user.phone) m.phone ??= ctx.user.phone;
    }
    m.turns += 1;
    ctx.steps.push({ agent: this.name, kind: "memory", detail: `turn ${m.turns}${m.name ? ` · name=${m.name}` : ""}${m.lastDoctorId ? ` · lastDoctor=${m.lastDoctorId}` : ""}${m.offered ? ` · offered ${m.offered.slots.length} slots on ${m.offered.date}` : ""}` });
    return { text: "" };
  },
};

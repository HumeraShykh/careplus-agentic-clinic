/** Tiny pub/sub used for Server-Sent Events → dashboards refresh instantly when data changes. */
import type { Response } from "express";

type Client = { res: Response; userId: string; role: string };
const clients = new Set<Client>();

export function addClient(c: Client) {
  clients.add(c);
  c.res.on("close", () => clients.delete(c));
}

/** Broadcast a change topic, e.g. "appointments", "escalations", "queries", "doctors", "settings". */
export function emit(topic: string) {
  const payload = `event: change\ndata: ${JSON.stringify({ topic, at: Date.now() })}\n\n`;
  for (const c of clients) c.res.write(payload);
}

export function clientCount() {
  return clients.size;
}

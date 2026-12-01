import type { Server } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/index.ts";

export async function startServer() {
  const dir = mkdtempSync(join(tmpdir(), "careplus-test-"));
  const app = createApp(join(dir, "test.db"));
  const server: Server = await new Promise((r) => {
    const s = app.listen(0, () => r(s));
  });
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  const api = async (path: string, opts: { method?: string; body?: unknown; token?: string } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    return { status: res.status, data: (await res.json().catch(() => null)) as any };
  };
  const login = async (email: string, password: string) => (await api("/api/auth/login", { body: { email, password } })).data.token as string;
  return { base, api, login, close: () => new Promise<void>((r) => server.close(() => r())) };
}

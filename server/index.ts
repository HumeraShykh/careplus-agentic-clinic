/**
 * CarePlus API server: REST API + SSE + MCP (Streamable HTTP at /mcp) + static frontend in production.
 * `createApp(dbPath)` is exported for tests.
 */
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type NextFunction, type Request, type Response } from "express";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb } from "./db.ts";
import { attachUser, userFromToken } from "./lib/auth.ts";
import { ClinicError } from "./lib/clinic.ts";
import { addClient } from "./lib/events.ts";
import { createMcpServer } from "./mcp/server.ts";
import { adminRoutes, escalationRoutes } from "./routes/admin.ts";
import { doctorRoutes } from "./routes/doctor.ts";
import { patientRoutes } from "./routes/patient.ts";
import { publicRoutes } from "./routes/public.ts";
import { fdeRoutes } from "./routes/fde.ts";
import { applyClinicSettings } from "./lib/settings.ts";
import { loadCustomKb } from "./lib/fde.ts";
import { isEmpty, seed } from "./seed.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function createApp(dbPath: string) {
  const d = openDb(dbPath);
  if (isEmpty(d)) seed(d);
  applyClinicSettings(); // live client configuration from the settings table
  loadCustomKb(); // admin-approved knowledge-base additions
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "200kb" }));
  app.use(attachUser);

  // Server-Sent Events: dashboards refetch instantly when data changes
  app.get("/api/events", (req, res) => {
    const u = userFromToken(typeof req.query.token === "string" ? req.query.token : undefined);
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no" });
    res.write(`event: ready\ndata: {}\n\n`);
    addClient({ res, userId: u?.id ?? "guest", role: u?.role ?? "guest" });
    const ping = setInterval(() => res.write(": ping\n\n"), 25000);
    res.on("close", () => clearInterval(ping));
  });

  app.use("/api", publicRoutes);
  app.use("/api/patient", patientRoutes);
  app.use("/api/doctor", doctorRoutes);
  app.use("/api/admin/fde", fdeRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/escalations", escalationRoutes);

  // MCP over Streamable HTTP (stateless): connect any MCP client to http://host:port/mcp
  app.post("/mcp", async (req, res) => {
    const server = createMcpServer(req.user?.role === "admin" ? "internal" : "public");
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
  app.all("/mcp", (_req, res) => res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Use POST for MCP requests." }, id: null }));

  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

  const dist = join(root, "dist");
  if (existsSync(join(dist, "index.html"))) {
    app.use(express.static(dist, { maxAge: "1h", index: false }));
    app.get(/^(?!\/api|\/mcp).*/, (_req, res) => res.sendFile(join(dist, "index.html")));
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ClinicError) return res.status(err.status).json({ error: err.message });
    const st = (err as { status?: number })?.status;
    if (typeof st === "number" && st >= 400 && st < 500) return res.status(st).json({ error: (err as Error).message });
    const msg = err instanceof Error ? err.message : String(err);
    if (/UNIQUE constraint/.test(msg)) return res.status(409).json({ error: "Sorry, that slot was just taken. Please choose another time." });
    console.error(err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });
  return app;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 47323);
  const dbPath = resolve(process.env.DB_PATH ?? join(root, "data", "careplus.db"));
  createApp(dbPath).listen(port, process.env.HOST ?? "127.0.0.1", () => {
    console.log(`CarePlus API on http://localhost:${port}  (MCP: http://localhost:${port}/mcp, db: ${dbPath})`);
  });
}

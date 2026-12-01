/**
 * MCP client layer used by the agents. Agents never touch the database directly:
 * every action is a tools/call through a real MCP client ↔ server pair (in-memory transport),
 * logged to mcp_calls and surfaced in the agent trace.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { db } from "../db.ts";
import { createMcpServer } from "./server.ts";

export interface McpResult<T = any> {
  ok: boolean;
  data: T;
  error?: string;
  ms: number;
}

let client: Client | null = null;
let connecting: Promise<Client> | null = null;

async function connect(): Promise<Client> {
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer();
  await server.connect(serverT);
  const c = new Client({ name: "careplus-agents", version: "2.0.0" });
  await c.connect(clientT);
  client = c;
  return c;
}

export async function mcpClient(): Promise<Client> {
  if (client) return client;
  connecting ??= connect();
  return connecting;
}

export async function listMcpTools() {
  const c = await mcpClient();
  return (await c.listTools()).tools;
}

export async function callMcp<T = any>(tool: string, args: Record<string, unknown>, source = "agent"): Promise<McpResult<T>> {
  const c = await mcpClient();
  const t0 = performance.now();
  let ok = true;
  let data: any = null;
  let error: string | undefined;
  try {
    const res: any = await c.callTool({ name: tool, arguments: args });
    const text = res.content?.[0]?.text ?? "null";
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
    if (res.isError) {
      ok = false;
      error = data?.error ?? "Tool error";
    }
  } catch (e) {
    ok = false;
    error = e instanceof Error ? e.message : String(e);
  }
  const ms = Math.round(performance.now() - t0);
  db().run("INSERT INTO mcp_calls (tool, args, result, ok, ms, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    tool, JSON.stringify(args), JSON.stringify(ok ? data : { error }).slice(0, 4000), ok ? 1 : 0, ms, source, Date.now());
  return { ok, data, error, ms };
}

/** Builds a real MCP server (official @modelcontextprotocol/sdk) exposing the clinic tools. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ClinicError } from "../lib/clinic.ts";
import { tools } from "./tools.ts";

export function createMcpServer() {
  const server = new McpServer({ name: "careplus-clinic", version: "2.0.0" });
  for (const t of tools) {
    server.registerTool(t.name, { title: t.title, description: t.description, inputSchema: t.shape }, async (args: Record<string, unknown>) => {
      try {
        const out = await t.run(args ?? {});
        return { content: [{ type: "text" as const, text: JSON.stringify(out) }] };
      } catch (e) {
        const msg = e instanceof ClinicError || e instanceof Error ? e.message : String(e);
        return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({ error: msg }) }] };
      }
    });
  }
  return server;
}

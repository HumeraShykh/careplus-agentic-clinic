/**
 * Stdio entry point for MCP hosts (Claude Desktop, Cursor). Usage: `npm run mcp`.
 * Uses the same SQLite file as the web app (DB_PATH, default ./data/careplus.db).
 * Note: stdout is reserved for the MCP protocol, so all logging goes to stderr.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { resolve } from "node:path";
import { openDb } from "../db.ts";
import { isEmpty, seed } from "../seed.ts";
import { createMcpServer } from "./server.ts";

const path = resolve(process.env.DB_PATH ?? new URL("../../data/careplus.db", import.meta.url).pathname);
const d = openDb(path);
if (isEmpty(d)) seed(d);
await createMcpServer("public").connect(new StdioServerTransport());
console.error(`CarePlus MCP server ready on stdio (db: ${path})`);

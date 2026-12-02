# MCP server

The clinic exposes its capabilities as Model Context Protocol tools (`server/mcp/tools.ts`):

`get_clinic_info`, `search_doctors`, `get_available_slots`, `book_appointment`, `list_appointments`, `cancel_appointment`, `reschedule_appointment`, `get_lab_report`, `get_invoice`, `quote_fees`, `search_knowledge_base`, `create_escalation`, `get_patient_profile`.

The server supports three transports. Internal agents and authenticated demo administrators have 13 tools; external unauthenticated HTTP and stdio expose five public read-only tools.

1. **In-process (agents)** — `server/mcp/client.ts` links an MCP `Client` to the server with `InMemoryTransport`. Every agent action is a real `tools/call`, logged in `mcp_calls` and visible in Admin → MCP tools.
2. **Streamable HTTP** — `POST http://localhost:47323/mcp` (dev/`npm start`) or `http://localhost:8080/mcp` (Docker). Stateless.
3. **stdio** — `npm run mcp`, for desktop MCP hosts.

## Claude Desktop
Edit `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "careplus-clinic": {
      "command": "/opt/homebrew/bin/node",
      "args": [
        "/Users/humerashaikh/Documents/MS/Autometa2/clinic-v2/node_modules/tsx/dist/cli.mjs",
        "/Users/humerashaikh/Documents/MS/Autometa2/clinic-v2/server/mcp/stdio.ts"
      ],
      "env": { "DB_PATH": "/Users/humerashaikh/Documents/MS/Autometa2/clinic-v2/data/careplus.db" }
    }
  }
}
```

Restart Claude Desktop and ask, for example, "Which dentist is free tomorrow?" or "What are your clinic hours?"

## Cursor
`~/.cursor/mcp.json` (or `.cursor/mcp.json` in the project). Either connect to the running app over HTTP:

```json
{ "mcpServers": { "careplus-clinic": { "url": "http://localhost:47323/mcp" } } }
```

or launch it over stdio with the same `command`/`args`/`env` as the Claude Desktop example.

Notes: the stdio server uses the same SQLite file as the web app, so changes are visible on the dashboards on their next refresh (live SSE pushes only come from the web server process). HTTP requires an authenticated demo admin bearer token for the full tool catalogue. Unauthenticated access is read-only. Stdio is read-only. This remains a local fictional-data demo.

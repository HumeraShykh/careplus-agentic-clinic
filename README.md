<div align="center">

# 🏥 CarePlus Family Clinic — V3 (Hybrid Agentic AI)

**A full-stack, multi-agent clinic platform with an MCP tool server and a Forward Deployed Engineering (FDE) workspace: configure, roll out, evaluate and hand over without rewriting code.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=nodedotjs&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-13%20tools-6E56CF)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/tests-33%20passing-brightgreen)
![Evals](https://img.shields.io/badge/evals-26%2F26-brightgreen)
![License](https://img.shields.io/badge/license-MIT-blue)

</div>

> **Note:** CarePlus is a **fictional** clinic built for the MS Agentic AI course. All names, phone numbers, fees and addresses are demo data. The assistant never diagnoses or prescribes.

---


## V3 quick start — macOS (Node 24+ recommended)

```bash
cp .env.example .env
chmod 600 .env
open -e .env
```
Paste your own key after `OPENAI_API_KEY=`; save. Never share or commit `.env`.

```bash
npm ci
npm run test:api-key
npm run dev
```
Open http://localhost:47322. Fresh database uses demo data and defaults to LLM enabled. Open the patient assistant and ask “What would dental scaling set me back?” Inspect the OpenAI-assisted trace and MCP `quote_fees` action. In an emergency, deterministic safety takes priority and the trace may correctly show rules/safety mode.

Run `npm test` and `npm run eval` for the offline baseline. `npm run eval:llm` explicitly enables paid model calls for the same scenarios (may consume API credits; per-query fallback is possible). Inspect traces to verify actual model usage.

**Boundaries:** this is a fictional academic clinic, not a clinically validated medical device or production deployment. Use invented data only. The model plans, while typed specialist components execute authorized tools. Appointment writes require patient intent and authentication; clinical decisions remain human. No private chain-of-thought is exposed: traces contain execution summaries.

## 📋 Table of contents

- [Overview](#-overview)
- [Key features](#-key-features)
- [Multi-agent architecture](#-multi-agent-architecture)
- [MCP tool server](#-mcp-tool-server)
- [FDE Workspace](#-fde-workspace)
- [Tech stack](#-tech-stack)
- [Project structure](#-project-structure)
- [Quick start](#-quick-start)
- [Environment variables](#-environment-variables)
- [Demo logins](#-demo-logins)
- [Testing & evaluation](#-testing--evaluation)
- [API overview](#-api-overview)
- [Screenshots](#-screenshots)
- [Roadmap](#-roadmap)
- [Author](#-author)
- [License](#-license)

---

## 🎯 Overview

### The problem
A small family clinic runs on phone calls, paper registers and WhatsApp messages. Patients wait on hold to book, doctors lose track of urgent queries, lab reports and invoices are handed over by hand, and the clinic owner has no visibility into no-shows, wait times or patient satisfaction. Off-the-shelf "chatbots" make this worse: they guess medical answers, ignore emergencies and can't be adapted to the clinic's own hours, fees and specialties.

### The solution
CarePlus V3 is an academic prototype that a Forward Deployed Engineer can ship into the clinic and adapt on site:

- **Role-based portals** for patients, doctors and administrators, synchronised live over Server-Sent Events (a booking shows up on the doctor's dashboard instantly).
- **A 12-agent assistant** (English, Urdu and Roman Urdu) that books, reschedules, answers billing/lab/FAQ questions, detects emergencies and escalates to a human, with guardrails, a critic, memory and a full ReAct trace for every reply.
- **A real MCP server** exposing 13 clinic tools internally; external unauthenticated MCP clients receive five public read-only tools.
- **An FDE Workspace** where discovery, live configuration, feature-flag rollouts, evals, observability, feedback, human-in-the-loop SLAs, go-live readiness and handover are real features, not slides.

---

## ✨ Key features

### 🧑‍🤝‍🧑 Patient
- Responsive **booking wizard** (service → doctor → date/slot → confirm) with live slot availability
- **My appointments**: cancel and reschedule
- **Virtual assistant** (chat) for booking, fees, lab reports, clinic info; emergency symptoms trigger an urgent escalation instead of a booking
- **Lab reports** and **invoices** (pay online) in the portal
- Editable **profile**

### 🩺 Doctor
- **Overview** dashboard with today's schedule
- **Appointments**: complete visits with notes, prescription and lab orders (generates the patient's invoice and lab order)
- **Patient queries**: reply to escalated chats, view the agent trace, and decide on **urgent cases** (approve clinic visit / send to ER). Only a doctor can clear a P0
- **Availability**: weekly shifts and blocked slots/days
- **Labs**: update and release lab results

### 🛠️ Admin
- **Overview & analytics** (KPIs and charts from real traces and appointments)
- Manage **doctors**, **patients**, **appointments** and **escalations**
- **Agents** page (each agent's role, tools and handoffs) and **How the agents work** flow page
- **MCP console**: browse tools, call them, inspect call logs
- **FDE Workspace** (9 modules, see below)

### 🌐 Public site
Home (services, doctors, gallery, contact form), **How the agents work**, the **FDE** overview page and **Login/Register**.

### Platform qualities
- Live updates via SSE (`/api/events`), with no polling
- App-wide **error boundary** with friendly retry
- Playwright **WebKit/Chromium smoke tests** across every route and role
- One-container **Docker** deployment with a health check and a persistent data volume

---

## 🤖 Multi-agent architecture

Twelve cooperating agents (`server/agents/registry.ts`). Every message runs through the pipeline in `server/agents/runner.ts`:

**Patient query → safety guardrails + memory → LLM Supervisor & Planner → specialist agents + authorized MCP tools → validation → response + trace**

| # | Agent | Responsibility |
|---|---|---|
| 1 | **Supervisor Agent** | Uses validated OpenAI plans (or offline fallback), decomposes requests and routes to specialists |
| 2 | **Guardrail Agent** | Masks personal data, blocks prompt injection/off-topic, stops any diagnosis or prescription |
| 3 | **Memory Agent** | Short-term conversation memory per user/session |
| 4 | **Triage Agent** | Risk assessment; emergencies show emergency numbers and open an urgent ticket |
| 5 | **Booking Agent** | Finds doctors and slots, books appointments |
| 6 | **Scheduler Agent** | Lists, cancels and reschedules appointments |
| 7 | **Billing Agent** | Fee quotes and invoices |
| 8 | **Lab Reports Agent** | Lab report status and results |
| 9 | **FAQ Agent** | Grounded RAG with optional LLM generation and review |
| 10 | **Human Handoff Agent** | Creates callback/contact escalations for staff |
| 11 | **Critic Agent** | Scores each reply (grounded, safe, language, actionable, concise) and repairs it once (Reflexion) |
| 12 | **Analytics Agent** | Turns traces into KPIs and insights for the admin dashboard |

```mermaid
flowchart TD
    U([Patient message]) --> GI[Guardrail Agent<br/>input check]
    GI -- tripwire --> SAFE([Safe refusal / emergency info])
    GI --> MEM[Memory Agent<br/>load context]
    MEM --> SUP{Supervisor Agent<br/>intent + plan}

    SUP -->|triage| TRI[Triage Agent]
    SUP -->|booking| BOOK[Booking Agent]
    SUP -->|schedule| SCH[Scheduler Agent]
    SUP -->|billing| BILL[Billing Agent]
    SUP -->|lab| LAB[Lab Reports Agent]
    SUP -->|faq| FAQ[FAQ Agent · RAG]
    SUP -->|handoff| HO[Human Handoff Agent]

    TRI -- low risk --> BOOK
    SCH --> BOOK
    BOOK -.-> HO
    LAB -.-> HO
    FAQ -.-> HO

    TRI & BOOK & SCH & BILL & LAB & FAQ & HO <--> MCP[(MCP server<br/>13 tools)]
    MCP <--> DB[(SQLite)]

    TRI & BOOK & SCH & BILL & LAB & FAQ & HO --> GO[Guardrail Agent<br/>output check]
    GO --> CR[Critic Agent<br/>score + repair]
    CR --> SAVE[Memory save + trace]
    SAVE --> R([Reply to patient])
    SAVE --> AN[Analytics Agent<br/>admin KPIs]
    HO --> DOC([Doctor / staff queue<br/>HITL with SLA timers])
```

Agents can be switched off in the live configuration; the Supervisor falls back gracefully. Every step is stored as a trace and shown to doctors and admins.

---

## 🔌 MCP tool server

Built with `@modelcontextprotocol/sdk` (`server/mcp/`). The same tool catalogue (`server/mcp/tools.ts`) is served three ways:

| Transport | How |
|---|---|
| In-process | Used by the agents themselves (`server/mcp/client.ts`) |
| **Streamable HTTP** | `POST /mcp` on the API server: `http://localhost:47323/mcp` (dev) or `http://localhost:8080/mcp` (Docker) |
| **stdio** | `npm run mcp` for Claude Desktop, Cursor or any MCP client |

**13 tools:** `get_clinic_info`, `search_doctors`, `get_available_slots`, `book_appointment`, `list_appointments`, `cancel_appointment`, `reschedule_appointment`, `get_lab_report`, `get_invoice`, `quote_fees`, `search_knowledge_base`, `create_escalation`, `get_patient_profile`.

Example client config (stdio):

```json
{
  "mcpServers": {
    "careplus": { "command": "npm", "args": ["run", "mcp"], "cwd": "/path/to/clinic-v2" }
  }
}
```

See [`docs/MCP.md`](docs/MCP.md) for details.

---

## 🧭 FDE Workspace

*Admin → FDE Workspace.* Forward Deployed Engineering practices implemented as working features and stored in the clinic database:

| Module | What it does |
|---|---|
| **Discovery** | Problem board (P0–P3, evidence, fix, status), stakeholder interviews and a current → target workflow map |
| **Configuration** | Edit clinic name, phone, hours, fees, specialties, assistant languages and agents on/off, applied **live** to the site, dashboards and agents (no redeploy) |
| **Feature flags** | `onlineBooking`, `aiAssistant`, `criticAgent`, `labReportsPortal`, `llmMode`, each with a **staged-rollout %** (stable hash bucket per user/session) |
| **Evals** | Run the eval suite from the UI, pass-rate history, results by category, add custom eval cases |
| **Observability** | Traces filtered by agent, intent, risk, time and errors; p50/p95 latency, MCP calls, token and cost estimate |
| **Feedback flywheel** | Patient 👍/👎 and doctor feedback → inbox → convert to an eval case or knowledge-base entry |
| **Human in the loop** | Escalation SLA timers (urgent 15 min, callback 4 h, contact 24 h) and response stats |
| **Readiness & metrics** | Go-live checklist (automatic checks + sign-offs) and success metrics: no-show rate, wait time, automation rate, CSAT |
| **Handover** | Generates a handover document + runbook (Markdown: copy or download) from live data |

---

## 🧱 Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, TypeScript 5.9, Tailwind CSS v4, Framer Motion, React Router 7, lucide-react |
| Backend | Node.js, Express 5, TypeScript via `tsx`, Server-Sent Events, Zod |
| Database | SQLite via the built-in `node:sqlite` (no native build step) |
| Agents | Custom multi-agent runtime: handoffs, tool calling, guardrails, memory, critic, ReAct traces, evals |
| Tools | Model Context Protocol (`@modelcontextprotocol/sdk`): in-process, stdio, Streamable HTTP |
| Optional LLM | OpenAI-compatible Chat Completions (`OPENAI_API_KEY`), used for planning, FAQ generation and public response review when the `llmMode` flag is on |
| Testing | `node:test` (API, agents, FDE), eval suite, Playwright (WebKit + Chromium) smoke tests |
| DevOps | Docker multi-stage build (`node:24-alpine`), Docker Compose, health check, named volume |

---

## 🗂️ Project structure

```
clinic-v2/
├── server/
│   ├── index.ts              # Express app: REST API, SSE (/api/events), MCP (/mcp), static frontend
│   ├── db.ts · seed.ts       # SQLite schema and demo data
│   ├── config/clinicConfig.ts# Client configuration + feature flags
│   ├── lib/                  # clinic domain (slots, bookings, billing, escalations), auth, events,
│   │                         # settings (live config + rollout), fde
│   ├── mcp/                  # tools.ts (13 tools), server.ts, client.ts, stdio.ts
│   ├── agents/               # runner, router (supervisor), triage, booking/scheduler, specialists,
│   │                         # memory, guardrails, critic, retriever (RAG), llm, evals, runEvals
│   └── routes/               # public, patient, doctor, admin, fde
├── src/
│   ├── pages/                # Home, Login, Fde, AgentsFlow, patient, doctor, admin, fde/*
│   ├── components/           # Layout, ChatAssistant, SlotPicker, Charts, Sla, ErrorBoundary, ui
│   ├── lib/                  # api, auth, live (SSE), config, theme, types
│   └── data/                 # clinic data and knowledge base
├── tests/
│   ├── api.test.ts · agents.test.ts · fde.test.ts
│   └── e2e/smoke.ts          # Playwright smoke test (every route, every role)
├── docs/                     # ARCHITECTURE, MCP, DEPLOYMENT, DISCOVERY
├── public/                   # images, favicon
├── Dockerfile · docker-compose.yml
├── .env.example
└── package.json
```

---

## 🚀 Quick start

**Requirements:** Node.js **22.13+** (tested on 24 and 25) and npm. Docker is optional.

### 1. Development

```bash
npm install
npm run dev
```

| Service | URL |
|---|---|
| Web app (Vite) | http://localhost:47322 |
| API | http://localhost:47323 |
| MCP (HTTP) | http://localhost:47323/mcp |

The SQLite database (`data/careplus.db`) is created and seeded automatically on first run. Reset demo data with `npm run seed`.

### 2. Production build (single port)

```bash
npm run build
npm start            # web + API + MCP on http://localhost:47323
```

### 3. Docker

```bash
docker compose up --build -d     # http://localhost:8080  ·  MCP: http://localhost:8080/mcp
docker compose ps                # should show careplus-clinic as "healthy"
docker compose down              # stop (data persists in the careplus-data volume)
```

The image builds the app and runs the test suite during the build, then serves the frontend, API and MCP endpoint from one container.

---

## ⚙️ Environment variables

All optional. Copy [`.env.example`](.env.example) for reference. The app does **not** auto-load `.env`, so export variables in your shell (Docker Compose reads `OPENAI_API_KEY` / `OPENAI_MODEL` from your shell).

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `47323` (`8080` in Docker) | API / production server port |
| `HOST` | `0.0.0.0` | Bind address |
| `DB_PATH` | `./data/careplus.db` | SQLite database file |
| `API_PORT` | `47323` | Dev only: where Vite proxies `/api` and `/mcp` |
| `OPENAI_API_KEY` | *(empty)* | Enables LLM Supervisor planning, FAQ generation and public-answer validation |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model used in LLM mode |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible endpoint |

**LLM mode:** without a key, every agent runs fully offline (deterministic rules + RAG). With a key, LLM mode is enabled by default on a fresh demo database. For an existing database, check Admin → FDE Workspace → Flags → LLM mode and set rollout to 100%.

---

## 🔑 Demo logins

| Role | Email | Password |
|---|---|---|
| Patient (Sana Ahmed) | `patient@careplus.demo` | `Patient@123` |
| Doctor (Dr. Ayesha Rahman) | `doctor@careplus.demo` | `Doctor@123` |
| Admin | `admin@careplus.demo` | `Admin@123` |

More: `bilal@careplus.demo`, `maria@careplus.demo` (`Patient@123`). Every other doctor signs in as `<firstname>@careplus.demo` / `Doctor@123` (e.g. `hassan@careplus.demo`).

### Try the end-to-end flow
1. Open two windows: **Doctor** (Appointments) and **Patient**.
2. As the patient, **Book appointment** with Dr. Ayesha Rahman. It appears on the doctor's dashboard instantly and the slot disappears for everyone else.
3. In the **Virtual assistant**, type `I have chest pain and feel breathless`. Triage shows emergency numbers, blocks routine booking and opens an urgent ticket.
4. The doctor resolves it under **Patient queries → Urgent cases**.
5. The doctor completes the visit with notes and lab tests, and the invoice and lab order appear in the patient portal.
6. As **Admin**, explore traces, the MCP console, analytics, evals and feature-flag rollouts.

---

## 🧪 Testing & evaluation

```bash
npm test                 # 34 node:test tests: API flows, agents, FDE workspace
npm run eval             # 26-case agent eval suite (routing, triage, safety, multi-intent, HITL …)
npx playwright install webkit   # once, for the browser smoke test
npm run test:e2e         # Playwright WebKit smoke test: every route × every role
E2E_BROWSER=chromium npm run test:e2e
E2E_BASE=http://localhost:8080 npm run test:e2e   # against a running deployment (e.g. Docker)
```

V3 verification: 34/34 automated tests passed using Node 22 native TypeScript stripping (including a mocked OpenAI integration test). Frontend and backend TypeScript checks passed. Live provider calls, browser smoke tests and Docker build still require local verification.
`npm run eval` uses `data/careplus.db` when present, so custom eval cases and live configuration are included, and each run is saved to the eval history.

---

## 📡 API overview

Auth: `POST /api/auth/login` returns a token, sent as `Authorization: Bearer <token>`.

| Area | Base path | Endpoints (highlights) |
|---|---|---|
| Public | `/api` | `GET /health`, `GET /clinic`, `GET /doctors`, `GET /doctors/:id/slots`, `POST /contact`, `POST /auth/login · register · logout`, `GET /auth/me`, `POST /assistant/chat`, `POST /assistant/feedback`, `GET /flags`, `POST /feedback` |
| Patient | `/api/patient` | `GET/POST /appointments`, `POST /appointments/:id/cancel · reschedule`, `GET /labs`, `GET /invoices`, `POST /invoices/:id/pay`, `GET /queries`, `GET/PUT /profile` |
| Doctor | `/api/doctor` | `GET /overview`, `GET /appointments`, `POST /appointments/:id/complete`, `PUT /appointments/:id/notes`, `GET /queries`, `POST /queries/:id/reply`, `GET /queries/:id/trace`, `GET /escalations`, `GET /availability`, `PUT /shifts`, `POST /block`, `GET /labs`, `PUT /labs/:id` |
| Admin | `/api/admin` | `GET /overview · analytics`, CRUD `/doctors`, `GET /appointments · patients · escalations · queries`, `GET /traces[/:id]`, `GET /agents`, `GET/PUT /settings`, `GET /evals`, `POST /evals/run`, `GET /mcp/tools · mcp/calls`, `POST /mcp/call` |
| FDE | `/api/admin/fde` | `discovery`, `config` (+ `/reset`), `flags`, `evals` (+ `/run`, `/cases`), `traces`, `feedback`, `kb`, `sla`, `readiness`, `handover` |
| Escalations | `/api/escalations` | `POST /:id/decide` (doctor/admin decision on an escalation) |
| Live | `/api/events` | Server-Sent Events stream (topic-based refresh) |
| MCP | `/mcp` | MCP Streamable HTTP (POST) |

---

## 🖼️ Screenshots

| Home | Patient booking | Doctor appointments |
|:---:|:---:|:---:|
| <img src="docs/screenshots/home.png" alt="Public landing page" width="100%"> | <img src="docs/screenshots/patient-booking.png" alt="Patient booking with live slots" width="100%"> | <img src="docs/screenshots/doctor-appointments.png" alt="Doctor appointments" width="100%"> |
| Public landing page | Three-step booking with live free slots | Doctor's booked patients, complete visit |

| Admin analytics | FDE Workspace | Agent trace |
|:---:|:---:|:---:|
| <img src="docs/screenshots/admin-analytics.png" alt="Admin analytics overview" width="100%"> | <img src="docs/screenshots/fde-workspace.png" alt="FDE Workspace home" width="100%"> | <img src="docs/screenshots/agent-trace.png" alt="Agent ReAct trace" width="100%"> |
| KPIs, 7-day chart and Analytics Agent insights | FDE modules with live success metrics | "I have fever, book tomorrow": Guardrail → Memory → Supervisor → Triage → Booking → Critic |

---

## 🗺️ Roadmap

- [ ] SMS/WhatsApp appointment reminders and a no-show prediction agent
- [ ] Voice assistant (Urdu/English speech in and out)
- [ ] Multi-clinic / multi-tenant configuration
- [ ] PostgreSQL option and cloud deployment templates
- [ ] OAuth/SSO and role-based audit log export
- [ ] LLM-as-judge evals and OpenTelemetry trace export
- [ ] CI pipeline (GitHub Actions) running tests, evals and the WebKit smoke test

---

## 👩‍💻 Author

**Humera Shaikh**, MS Agentic AI, Sukkur IBA University

Built as a Forward Deployed Engineering case study: discovery → configurable deployment → evaluation → human-in-the-loop → handover.

---

## 📄 License

Released under the [MIT License](LICENSE) © 2026 Humera Shaikh.

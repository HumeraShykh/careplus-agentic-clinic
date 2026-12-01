/** Core agent types (mirrors OpenAI Agents SDK concepts: Agent, tools, handoffs, guardrails, Runner). */
import type { Flags } from "../config/clinicConfig.ts";

export type Lang = "en" | "ur" | "roman";
export type Intent = "greeting" | "triage" | "booking" | "schedule" | "billing" | "lab" | "faq" | "handoff";
export type Risk = "low" | "medium" | "escalate";

export type StepKind = "thought" | "action" | "observation" | "handoff" | "guardrail" | "critic" | "memory" | "hitl" | "plan" | "final";
export interface Step {
  agent: string;
  kind: StepKind;
  detail: string;
  tool?: string;
  ms?: number;
  ok?: boolean;
}

export type Artifact =
  | { type: "slots"; doctorId: string; doctor: string; date: string; prettyDate: string; slots: string[]; canBook: boolean; appointmentId?: string }
  | { type: "booking"; id: string; doctor: string; when: string }
  | { type: "appointments"; items: { id: string; doctor: string; when: string; status: string }[] }
  | { type: "fees"; rows: { item: string; amount: string }[] }
  | { type: "lab"; items: { id: string; tests: string[]; status: string; summary: string | null }[] }
  | { type: "invoices"; items: { id: string; total: number; status: string }[]; outstanding: number }
  | { type: "emergency"; numbers: { label: string; tel: string }[]; ticketId: string }
  | { type: "ticket"; id: string; kind: string }
  | { type: "sources"; items: { id: string; title: string; score: number }[] }
  | { type: "signin" };

export interface SessionUser {
  id: string;
  role: string;
  name: string;
  phone: string | null;
}

export interface Memory {
  name?: string;
  phone?: string;
  lastDoctorId?: string;
  lastServiceId?: string;
  offered?: { doctorId: string; date: string; slots: string[] };
  turns: number;
  lastIntent?: string;
}

export interface Ctx {
  input: string; // PII-masked text the agents reason over
  raw: string; // original text (only used for tool arguments the patient explicitly gave)
  lang: Lang;
  user: SessionUser | null;
  sessionId: string;
  flags: Flags;
  steps: Step[];
  artifacts: Artifact[];
  memory: Memory;
  risk: Risk;
  intent: Intent;
  blocked: boolean; // set by triage on red flags: routine booking is not allowed
  grounded: boolean; // set when an answer is backed by a tool/KB observation
  doctorId?: string;
  serviceId?: string;
  ticketId?: string;
  queryId?: string;
  full: string; // whole message (multi-intent plans run on segments)
  booked?: string;
  mode: "rules" | "llm";
}

export interface AgentResult {
  text: string;
  handoff?: string; // name of the next agent (Agents SDK "handoff")
}

export interface Agent {
  name: string;
  role: string;
  instructions: string;
  tools: string[]; // MCP tools this agent may call
  handoffs: string[];
  run: (ctx: Ctx) => Promise<AgentResult>;
}

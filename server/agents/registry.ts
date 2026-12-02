/** Agent registry: every agent, its tools (MCP) and allowed handoffs — shown on the admin Agents page. */
import { bookingAgent, schedulerAgent } from "./booking.ts";
import { memoryAgent } from "./memory.ts";
import { supervisor } from "./router.ts";
import { billingAgent, faqAgent, handoffAgent, labAgent } from "./specialists.ts";
import { triageAgent } from "./triage.ts";
import type { Agent } from "./types.ts";

const passive = (name: string, role: string, instructions: string): Agent => ({ name, role, instructions, tools: [], handoffs: [], run: async () => ({ text: "" }) });

export const guardrailAgent = passive("Guardrail Agent", "Masks personal data, blocks prompt injection and off-topic requests, and stops any diagnosis or prescription in replies.", "Run on every input and output. Tripwires end the run safely.");
export const criticAgent = passive("Critic Agent", "Scores each reply (grounded, safe, language, actionable, concise) and repairs it before it is sent.", "Deterministic quality checks plus optional LLM evidence review for public administrative replies.");
export const analyticsAgent = passive("Analytics Agent", "Turns traces into KPIs and insights for the admin dashboard.", "Aggregate traces, appointments and escalations; report trends in plain English.");

export const agents: Agent[] = [supervisor, guardrailAgent, memoryAgent, triageAgent, bookingAgent, schedulerAgent, billingAgent, labAgent, faqAgent, handoffAgent, criticAgent, analyticsAgent];
export const agentByName = (n: string) => agents.find((a) => a.name === n);

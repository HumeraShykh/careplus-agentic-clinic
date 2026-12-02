import { llmComplete, llmAvailable, llmModel } from "./llm.ts";
if (!llmAvailable()) { console.error("Missing OPENAI_API_KEY in .env"); process.exit(1); }
const result = await llmComplete('Return JSON only: {"ok":true}', 'Connectivity check; no patient data.', true);
try { if (JSON.parse(result ?? "null")?.ok !== true) throw new Error(); console.log(`OpenAI connected: ${llmModel()}`); }
catch { console.error("OpenAI connectivity failed. Check API key, billing, network and model access."); process.exit(1); }

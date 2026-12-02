import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "../server/db.ts";
import { seed } from "../server/seed.ts";
import { runAssistant } from "../server/agents/runner.ts";

// No real provider calls, no paid tokens. Exercise the same HTTP/JSON contract using a stub.
test("LLM planner selects a specialist, performs a real MCP call and validates the response", async () => {
  seed(openDb(":memory:"));
  const original = globalThis.fetch; const old = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "mock-test-key";
  const msg = "What would a dental scaling set me back?";
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    const content = calls === 1 ? JSON.stringify({urgent:false,steps:[{intent:"billing",text:msg}]}) : JSON.stringify({approved:true});
    return new Response(JSON.stringify({choices:[{message:{content}}]}),{status:200});
  };
  try {
    const r = await runAssistant(msg,{user:null,sessionId:"mock-ai"});
    assert.equal(r.mode,"llm"); assert.equal(r.intent,"billing");
    assert.ok(r.steps.some(s=>s.tool === "quote_fees" && s.kind === "action"));
    assert.match(r.reply,/4,500/); assert.equal(calls,2);
    assert.ok(r.steps.some(s=>s.detail.includes("LLM evidence review: approved")));
    const e = await runAssistant("Chest pain and book an appointment",{user:null,sessionId:"mock-urgent"});
    assert.equal(e.risk,"escalate"); assert.equal(calls,2); assert.ok(!e.booked);
    globalThis.fetch = async () => new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({urgent:false,steps:[{intent:"booking",text:"invented confirmation at 10am"}]})}}]}));
    const f = await runAssistant("How much is dental scaling?",{user:null,sessionId:"mock-invalid"});
    assert.equal(f.mode,"rules"); assert.equal(f.intent,"billing");
    assert.ok(f.steps.some(s=>s.detail.includes("invalid plan")));
  } finally { globalThis.fetch = original; if (old === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = old; }
});

/** Server-only OpenAI gateway. Never sends keys to the browser or logs them. */
export const llmAvailable = () => Boolean(process.env.OPENAI_API_KEY?.trim());
export const llmModel = () => process.env.OPENAI_MODEL || "gpt-4o-mini";

export async function llmComplete(system: string, user: string, json = false): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return null;
  try {
    const res = await fetch(`${(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: llmModel(), temperature: 0, max_tokens: 650,
        ...(json ? { response_format: { type: "json_object" } } : {}),
        messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) { console.warn(`OpenAI request failed (HTTP ${res.status}); safe fallback used.`); return null; }
    const j = await res.json() as { choices?: { message?: { content?: string } }[] };
    return j.choices?.[0]?.message?.content?.trim() || null;
  } catch { console.warn("OpenAI unavailable; safe fallback used."); return null; }
}

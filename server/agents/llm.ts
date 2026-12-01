/**
 * Optional LLM mode. If the admin enables "LLM mode" AND OPENAI_API_KEY is set, the FAQ agent
 * rewrites its grounded answer with a model. Otherwise (or on any failure) the deterministic
 * rules answer is used, so the system always works offline.
 */
export const llmAvailable = () => Boolean(process.env.OPENAI_API_KEY);

export async function llmComplete(system: string, user: string): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL ?? "gpt-4o-mini", temperature: 0.2, max_tokens: 300, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return j.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

// One chat call to Cloudflare Workers AI. No Deno here, so the tests and the eval script can load it.

export const CHAT = "@cf/google/gemma-4-26b-a4b-it";

export type Message = { role: "system" | "user"; content: string };
export type ChatOptions = { account: string; token: string; maxTokens: number; schema?: object; timeoutMs: number; fetch?: typeof fetch };

/** The reply's text and what it cost. Throws on an HTTP error, a timeout, an empty reply or one cut off by the limit. */
export async function chat(messages: Message[], o: ChatOptions): Promise<{ text: string; inTokens: number; outTokens: number }> {
  const res = await (o.fetch ?? fetch)(`https://api.cloudflare.com/client/v4/accounts/${o.account}/ai/run/${CHAT}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${o.token}`, "content-type": "application/json" },
    body: JSON.stringify({
      messages, max_completion_tokens: o.maxTokens, temperature: 0, chat_template_kwargs: { enable_thinking: false },
      ...(o.schema ? { response_format: { type: "json_schema", json_schema: { name: "plan", schema: o.schema, strict: false } } } : {}),
    }),
    signal: AbortSignal.timeout(o.timeoutMs),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(`model ${res.status}`);
  const result = data.result ?? data;
  const choice = result.choices?.[0] ?? data.choices?.[0];
  const got = choice?.message?.content ?? result.response;
  // A schema reply may arrive already read into an object.
  const text = typeof got === "string" ? got : got && typeof got === "object" ? JSON.stringify(got) : "";
  if (!text.trim()) throw new Error("model: empty reply");
  if (choice?.finish_reason === "length") throw new Error("model: reply cut off");
  const usage = result.usage ?? data.usage;
  return { text, inTokens: Number(usage?.prompt_tokens) || 0, outTokens: Number(usage?.completion_tokens) || 0 };
}

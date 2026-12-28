// Food finder: turns "2 rotis, a bowl of dal and a banana" into foods from the gym's food table with grams.
//
//   POST { text: string }
//   -> { success: true, items: [{ asked, grams, food: Food | null, alternatives: Food[] }] }
//
// The model only reads the sentence and names each food with a weight. Every number the member sees comes from the
// `foods` table, looked up with the member's own session (row rules apply), never from the model.
// Signed-in users only. Secrets: CF_ACCOUNT_ID, CF_AI_TOKEN (Edge Function secrets only).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const DAILY_LIMIT = 40;
const MODEL = "@cf/ibm-granite/granite-4.0-h-micro";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

const SYSTEM = `You split a meal description into foods. Reply with ONLY a JSON array, no other text.
Each item: {"name": "<common English food name, singular, no brand>", "grams": <number>}.
Use typical cooked weights when the person gives a count or a bowl: 1 roti or chapati 40, 1 paratha 80, 1 cup cooked rice 150, 1 bowl dal 200, 1 bowl sabzi 150, 1 egg 50, 1 banana 120, 1 apple 150, 1 glass milk 250, 1 idli 40, 1 dosa 100, 1 slice bread 30, 1 tbsp ghee 14, 1 tsp sugar 4, 1 tbsp 15, 1 tsp 5, 1 cup 240, 1 scoop whey 30. If they give grams, use them. At most 10 items.`;

type Food = { id: string; name: string; aliases?: string[]; kcal: number; protein_g: number; carbs_g: number; fat_g: number };
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2)
  .map((w) => (w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.replace(/(ie)?s$/, (m) => (m === "ies" ? "y" : "")) : w));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ success: false, error: "Authentication required" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await db.auth.getUser();
    if (!user) return json({ success: false, error: "Invalid session" }, 401);

    const body = await req.json().catch(() => ({}));
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 300) : "";
    if (text.length < 2) return json({ success: false, error: "Describe what you ate" }, 400);

    const account = Deno.env.get("CF_ACCOUNT_ID");
    const token = Deno.env.get("CF_AI_TOKEN");
    if (!account || !token) return json({ success: false, error: "Food finder is not set up" }, 503);

    // Daily cap per member: each call is a paid model request. The count and the slot are taken in one locked step.
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: allowed } = await admin.rpc("take_ai_quota", { p_user: user.id, p_feature: "NUTRITION_REPORT", p_limit: DAILY_LIMIT });
    if (allowed !== true) return json({ success: false, error: "Daily limit reached. Add your foods by search instead, or try again tomorrow." }, 429);

    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "system", content: SYSTEM }, { role: "user", content: text }], max_tokens: 400, temperature: 0 }),
    });
    if (!res.ok) throw new Error(`model ${res.status}`);
    const out = await res.json();
    const raw = String(out?.result?.response ?? "");
    const match = raw.match(/\[[\s\S]*\]/);
    let asked: { name: string; grams: number }[] = [];
    try { asked = JSON.parse(match?.[0] ?? "[]"); } catch { asked = []; }
    // The model sometimes returns nothing useful: fall back to splitting the sentence on commas and "and".
    if (!Array.isArray(asked) || asked.length === 0) {
      asked = text.split(/,|\band\b|\+/i).map((p) => p.trim()).filter(Boolean).slice(0, 10)
        .map((p) => ({ name: p.replace(/^\d+(\.\d+)?\s*(x|pcs?|pieces?)?\s*/i, "") || p, grams: 100 }));
    }
    asked = asked
      .filter((a) => a && typeof a.name === "string" && Number(a.grams) > 0)
      .slice(0, 10)
      .map((a) => ({ name: a.name.slice(0, 60), grams: Math.min(3000, Math.max(1, Math.round(Number(a.grams)))) }));

    const items = [];
    for (const a of asked) {
      const ws = words(a.name);
      if (ws.length === 0) { items.push({ asked: a.name, grams: a.grams, food: null, alternatives: [] }); continue; }
      const { data } = await db.from("foods").select("id, name, aliases, kcal, protein_g, carbs_g, fat_g").eq("is_active", true)
        .or(ws.map((w) => { const c = w.replace(/[%,()]/g, ""); return `name.ilike.%${c}%,aliases.cs.{${c}}`; }).join(",")).limit(40);
      const scored = ((data ?? []) as Food[])
        .map((f) => { const n = `${f.name} ${(f.aliases ?? []).join(" ")}`.toLowerCase(); return { f, s: ws.filter((w) => n.includes(w)).length * 100 - f.name.length }; })
        .sort((x, y) => y.s - x.s);
      const top = scored.slice(0, 4).map((x) => x.f);
      items.push({ asked: a.name, grams: a.grams, food: top[0] ?? null, alternatives: top.slice(1) });
    }
    return json({ success: true, items });
  } catch (e) {
    console.error("food-finder:", e instanceof Error ? e.message : e);
    return json({ success: false, error: "The food finder could not answer. Try again." }, 502);
  }
});

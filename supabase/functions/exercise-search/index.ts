// Exercise search: suggests exercises for what a member types ("chest day lift", "pullup", "running").
//
//   POST { query: string }
//   -> { success: true, source: "ai" | "search", note?: string, items: [{ name, muscle_group, unit, exercise_id }] }
//
// Signed-in users only. The model only proposes names; shared and own exercises come from the `exercises` table with the
// member's own session (row rules apply). Without the AI secrets it falls back to a plain ILIKE search and says so.
// Secrets: CF_ACCOUNT_ID, CF_AI_TOKEN (Edge Function secrets only).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const DAILY_LIMIT = 100;
const MODEL = "@cf/ibm-granite/granite-4.0-h-micro";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

const SYSTEM = `You suggest gym exercises. Reply with ONLY a JSON array, no other text, at most 6 items.
Each item: {"name": "<common exercise name>", "muscle_group": "<Chest|Back|Legs|Shoulders|Arms|Glutes|Core|Cardio|Full body>", "unit": "<WEIGHT_REPS|TIME|DISTANCE>"}.
Use WEIGHT_REPS for lifts and bodyweight reps, TIME for holds like plank, DISTANCE for running, rowing, cycling or carries.`;

const UNITS = ["WEIGHT_REPS", "TIME", "DISTANCE"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ success: false, error: "Authentication required" }, 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await db.auth.getUser();
    if (!user) return json({ success: false, error: "Invalid session" }, 401);

    const body = await req.json().catch(() => ({}));
    const query = typeof body.query === "string" ? body.query.trim().slice(0, 80) : "";
    if (query.length < 2) return json({ success: false, error: "Type at least 2 letters" }, 400);
    const clean = query.replace(/[%,()_\\]/g, " ").trim();

    // Plain search over shared + own exercises (RLS limits rows).
    const { data: rows } = await db.from("exercises").select("id, name, muscle_group, unit")
      .or(`name.ilike.%${clean}%,muscle_group.ilike.%${clean}%`).order("name").limit(8);
    const found = (rows ?? []).map((r) => ({ name: r.name, muscle_group: r.muscle_group, unit: r.unit, exercise_id: r.id }));

    const account = Deno.env.get("CF_ACCOUNT_ID");
    const token = Deno.env.get("CF_AI_TOKEN");
    if (!account || !token) {
      return json({ success: true, source: "search", note: "Smart suggestions are not available right now. Showing matches from the exercise list.", items: found });
    }

    // Daily cap per member on the paid model call. Over it, the plain list search above still answers.
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: allowed } = await admin.rpc("take_ai_quota", { p_user: user.id, p_feature: "WORKOUT_PLAN", p_limit: DAILY_LIMIT });
    if (allowed !== true) {
      return json({ success: true, source: "search", note: "Smart suggestions are used up for today. Showing matches from the exercise list.", items: found });
    }

    let items = found;
    let source = "ai";
    let note: string | undefined;
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "system", content: SYSTEM }, { role: "user", content: query }], max_tokens: 300, temperature: 0 }),
      });
      if (!res.ok) throw new Error(`model ${res.status}`);
      const out = await res.json();
      const m = String(out?.result?.response ?? "").match(/\[[\s\S]*\]/);
      const arr = JSON.parse(m?.[0] ?? "[]");
      const have = new Set(found.map((f) => f.name.toLowerCase()));
      const extra = (Array.isArray(arr) ? arr : [])
        .filter((a) => a && typeof a.name === "string" && a.name.trim().length >= 2)
        .map((a) => ({ name: String(a.name).trim().slice(0, 60), muscle_group: typeof a.muscle_group === "string" ? a.muscle_group.slice(0, 30) : null, unit: UNITS.includes(a.unit) ? a.unit : "WEIGHT_REPS", exercise_id: null as string | null }))
        .filter((a) => !have.has(a.name.toLowerCase()))
        .slice(0, 6);
      items = [...found, ...extra].slice(0, 10);
    } catch (e) {
      console.error("exercise-search model:", e instanceof Error ? e.message : e);
      source = "search";
      note = "Smart suggestions did not answer. Showing matches from the exercise list.";
    }
    return json({ success: true, source, note, items });
  } catch (e) {
    console.error("exercise-search:", e instanceof Error ? e.message : e);
    return json({ success: false, error: "Search failed. Try again." }, 502);
  }
});

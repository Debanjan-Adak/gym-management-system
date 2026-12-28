// Any signed-in person reports a problem. The row is kept in public.feedback (server only); a copy, with the
// screenshot if one was sent, goes to the PRIVATE R2 bucket named in the secret R2_FEEDBACK_BUCKET.
// Without that secret, or when R2 fails, the row is still kept and the send succeeds. Nothing is ever written to
// the public image bucket. Who is sending comes from the verified JWT, never from the body.
// Several gyms share that one bucket: keys are feedback/<project ref>/<yyyy-mm-dd>/<id>.*, and the row and file say
// which gym. The ref comes from SUPABASE_URL and the name from the database, never from the sender.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";
import { AwsClient } from "https://esm.sh/aws4fetch@1.0.20";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

const MAX_SHOT = 1.5 * 1024 * 1024;
const ROLES = ["OWNER", "RECEPTIONIST", "TRAINER", "MEMBER"];

/** The type is read from the file's first bytes, not from what the sender says it is. */
function kindOf(b: Uint8Array): { ext: string; type: string } | null {
  const starts = (sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: "png", type: "image/png" };
  if (starts([0xff, 0xd8, 0xff])) return { ext: "jpg", type: "image/jpeg" };
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return { ext: "webp", type: "image/webp" };
  return null;
}

/** The image in a base64 data URL, or null when it is not one, is too big, or is not a PNG, JPEG or WebP. */
function readShot(value: unknown) {
  const match = typeof value === "string" ? /^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value) : null;
  if (!match || match[1].length > MAX_SHOT * 4 / 3 + 4) return null;
  try {
    const bytes = Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0));
    const kind = bytes.length <= MAX_SHOT ? kindOf(bytes) : null;
    return kind ? { bytes, ...kind } : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ success: false, error: "Authentication required" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ success: false, error: "Invalid session" }, 401);

    const body = await req.json().catch(() => ({}));
    const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const place = text(body.place);
    const details = text(body.details);
    const page = text(body.page).slice(0, 200) || null;
    const appVersion = text(body.app_version).slice(0, 40) || null;
    if (!place || [...place].length > 80) return json({ success: false, error: "Say where it happened, in 80 characters or fewer" }, 400);
    if (!details || [...details].length > 2000) return json({ success: false, error: "Say what happened, in 2000 characters or fewer" }, 400);
    const shot = body.screenshot ? readShot(body.screenshot) : null;
    if (body.screenshot && !shot) return json({ success: false, error: "The screenshot must be a PNG, JPEG or WebP up to 1.5 MB" }, 400);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: roleRows, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", user.id).eq("status", "ACTIVE");
    if (roleError) throw roleError;
    const held = new Set((roleRows ?? []).map((r) => String(r.role)));
    const role = ROLES.find((r) => held.has(r)) ?? null;

    const gymRef = new URL(url).hostname.split(".")[0];
    const { data: id, error: addError } = await admin.rpc("add_feedback", {
      p_user: user.id, p_role: role, p_gym_ref: gymRef, p_place: place, p_details: details, p_page: page, p_app_version: appVersion,
    });
    if (addError) throw addError;
    if (!id) return json({ success: false, error: "That is the most for one day. Try again tomorrow." }, 429);

    const accountId = Deno.env.get("R2_ACCOUNT_ID");
    const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
    const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
    const bucket = Deno.env.get("R2_FEEDBACK_BUCKET");
    if (accountId && accessKeyId && secretAccessKey && bucket && bucket !== Deno.env.get("R2_BUCKET")) {
      try {
        const r2 = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
        const put = async (key: string, data: BodyInit, type: string) => {
          const res = await r2.fetch(`https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`, {
            method: "PUT", headers: { "content-type": type }, body: data,
          });
          if (!res.ok) throw new Error(`R2 put failed: ${res.status}`);
        };
        // The row has the gym's name and the time it was saved; if it cannot be read the copy still goes, under the ref.
        const { data: row } = await admin.from("feedback").select("gym_name, created_at").eq("id", id).maybeSingle();
        const createdAt = row?.created_at ?? new Date().toISOString();
        const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(createdAt));
        const base = `feedback/${gymRef}/${day}/${id}`;
        let screenshotKey: string | null = null;
        if (shot) {
          screenshotKey = `${base}.${shot.ext}`;
          await put(screenshotKey, shot.bytes, shot.type);
        }
        const { data: profile } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
        const key = `${base}.json`;
        await put(key, JSON.stringify({
          id, gym_ref: gymRef, gym_name: row?.gym_name ?? null, user_id: user.id, user_name: profile?.full_name ?? null, role,
          created_at: createdAt, place, details, page, app_version: appVersion, screenshot_key: screenshotKey,
        }), "application/json");
        const { error: keyError } = await admin.from("feedback").update({ r2_key: key, screenshot_key: screenshotKey }).eq("id", id);
        if (keyError) throw keyError;
      } catch (e) {
        console.error("send-feedback: copy to storage failed", e instanceof Error ? e.message : "error");
      }
    }

    return json({ success: true, id });
  } catch (e) {
    console.error("send-feedback failed", (e as { code?: string })?.code ?? "error");
    return json({ success: false, error: "Couldn't send it. Try again." }, 500);
  }
});

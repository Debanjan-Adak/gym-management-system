// Image uploads to the public Cloudflare R2 bucket.
//
//   POST { kind, target_id?, content_type, size }      -> { success, key, upload_url }   (PUT the file to upload_url
//                                                          within 5 minutes with the same content-type)
//   POST { action: "delete", key }                     -> { success }
//
// kind            who may                                  key
// post            the post's author, owner, front desk     posts/<post id>/<uuid>.<ext>   (R2 deletes after 1 year)
// member          owner, front desk                        members/<member id>/<uuid>.<ext>
// branding        owner                                    branding/<uuid>.<ext>
// equipment       owner                                    equipment/<uuid>.<ext>
//
// The caller is taken from the verified JWT and roles are checked here (the service role bypasses RLS).
// Keys are built here, never taken from the client. R2 keys live only in Edge Function secrets.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";
import { AwsClient } from "https://esm.sh/aws4fetch@1.0.20";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: roleRows, error: roleError } = await admin.from("user_roles").select("role, status").eq("user_id", user.id);
    if (roleError) throw roleError;
    const roles = new Set((roleRows ?? []).filter((r) => r.status === "ACTIVE").map((r) => String(r.role)));
    if (roles.size === 0) return json({ success: false, error: "Insufficient permissions" }, 403);
    const isOwner = roles.has("OWNER");
    const isDesk = isOwner || roles.has("RECEPTIONIST");

    const accountId = Deno.env.get("R2_ACCOUNT_ID");
    const bucket = Deno.env.get("R2_BUCKET");
    const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
    const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
    if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
      return json({ success: false, error: "Image storage is not set up yet" }, 503);
    }
    const r2 = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
    const objectUrl = (key: string) => `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`;

    const body = await req.json().catch(() => ({}));

    /** May the caller write under this kind / target? */
    const allowed = async (kind: string, target: string | null): Promise<boolean> => {
      switch (kind) {
        case "post": {
          if (!target || !UUID.test(target)) return false;
          if (isDesk) return true;
          const { data } = await admin.from("gym_posts").select("created_by").eq("id", target).maybeSingle();
          return data?.created_by === user.id;
        }
        case "member":
          if (!target || !UUID.test(target)) return false;
          return isDesk;
        case "branding":
        case "equipment":
          return isOwner;
        default:
          return false;
      }
    };

    if (body.action === "delete") {
      const key = String(body.key ?? "");
      const m = key.match(/^(posts|members|branding|equipment)\/(?:([0-9a-f-]{36})\/)?[0-9a-f-]{36}\.(jpg|png|webp)$/i);
      if (!m) return json({ success: false, error: "Invalid key" }, 400);
      const kind = { posts: "post", members: "member", branding: "branding", equipment: "equipment" }[m[1]]!;
      if (!(await allowed(kind, m[2] ?? null))) return json({ success: false, error: "Insufficient permissions" }, 403);
      const res = await r2.fetch(objectUrl(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`R2 delete failed: ${res.status}`);
      return json({ success: true });
    }

    const kind = String(body.kind ?? "");
    const target = body.target_id ? String(body.target_id) : null;
    const contentType = String(body.content_type ?? "");
    const size = Number(body.size);
    const ext = TYPES[contentType];
    if (!ext) return json({ success: false, error: "Only JPEG, PNG or WebP photos" }, 400);
    if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES) return json({ success: false, error: "Photo must be under 5 MB" }, 400);
    if (!(await allowed(kind, target))) return json({ success: false, error: "Insufficient permissions" }, 403);

    const prefix = { post: `posts/${target}`, member: `members/${target}`, branding: "branding", equipment: "equipment" }[kind]!;
    const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
    // content-type and content-length are part of the signature (allHeaders), so R2 refuses a file whose type or size
    // differs from what was checked above. The browser sets both itself from the Blob it sends.
    const signed = await r2.sign(
      new Request(`${objectUrl(key)}?X-Amz-Expires=300`, { method: "PUT", headers: { "content-type": contentType, "content-length": String(size) } }),
      { aws: { signQuery: true, allHeaders: true } },
    );
    return json({ success: true, key, upload_url: signed.url });
  } catch (e) {
    console.error("media-upload:", e instanceof Error ? e.message : e);
    return json({ success: false, error: "Upload could not be prepared" }, 500);
  }
});

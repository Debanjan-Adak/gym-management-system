// Sets a one-time temporary password for a person who cannot log in, while backend email is off (GitHub issue #7).
// Owner: any member, trainer or receptionist (never another owner, never themselves).
// Receptionist (runs accounts day to day): members only.
// The actor comes from the verified JWT, never from the body. Every reset is written to audit_logs.
// The password is returned once, to be read out to the person, and is never stored or logged.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: corsHeaders });

// No 0/O, 1/l/I: the password is read out loud or copied by hand.
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGIT = "23456789";
const ALL = LOWER + UPPER + DIGIT;

function pick(set: string, n: number): string[] {
  const out: string[] = [];
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  for (const v of buf) out.push(set[v % set.length]);
  return out;
}

/** 12 characters in three groups of four ("Kx7m-p2Qr-9tZa"), always with a lower, an upper and a digit. */
function tempPassword(): string {
  const chars = [...pick(LOWER, 1), ...pick(UPPER, 1), ...pick(DIGIT, 1), ...pick(ALL, 9)];
  const order = new Uint32Array(chars.length);
  crypto.getRandomValues(order);
  const shuffled = chars.map((c, i) => [order[i], c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c).join("");
  return `${shuffled.slice(0, 4)}-${shuffled.slice(4, 8)}-${shuffled.slice(8, 12)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ success: false, error: "Authentication required" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ success: false, error: "Invalid session" }, 401);

    const admin = createClient(url, serviceKey);

    const { data: mine, error: mineError } = await admin
      .from("user_roles").select("role").eq("user_id", user.id).eq("status", "ACTIVE");
    if (mineError) throw mineError;
    const myRoles = new Set((mine ?? []).map((r) => String(r.role)));
    const isOwner = myRoles.has("OWNER");
    if (!isOwner && !myRoles.has("RECEPTIONIST")) return json({ success: false, error: "Insufficient permissions" }, 403);

    const body = await req.json().catch(() => ({}));

    // The front desk has no staff screens, so it gets the trainer list (name and id only) from here.
    if (body.list === "trainers") {
      const { data: tr, error: trError } = await admin
        .from("user_roles").select("user_id").eq("role", "TRAINER").eq("status", "ACTIVE");
      if (trError) throw trError;
      const ids = [...new Set((tr ?? []).map((r) => String(r.user_id)))];
      if (!ids.length) return json({ success: true, trainers: [] });
      const { data: people, error: peopleError } = await admin.from("profiles").select("id, full_name").in("id", ids);
      if (peopleError) throw peopleError;
      const trainers = (people ?? [])
        .map((p) => ({ user_id: p.id, full_name: p.full_name }))
        .sort((a, b) => String(a.full_name ?? "").localeCompare(String(b.full_name ?? "")));
      return json({ success: true, trainers });
    }

    const target = String(body.user_id ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(target)) return json({ success: false, error: "A person is required" }, 400);
    if (target === user.id) return json({ success: false, error: "Use Change password for your own account" }, 400);

    const { data: theirs, error: theirsError } = await admin.from("user_roles").select("role").eq("user_id", target);
    if (theirsError) throw theirsError;
    const theirRoles = new Set((theirs ?? []).map((r) => String(r.role)));
    if (!theirRoles.size) return json({ success: false, error: "No such person" }, 404);
    if (theirRoles.has("OWNER")) return json({ success: false, error: "An owner's password can't be reset here" }, 403);
    // The front desk handles member accounts. A trainer's or receptionist's password is the owner's call.
    const deskMayReset = [...theirRoles].every((r) => r === "MEMBER");
    if (!isOwner && !deskMayReset) return json({ success: false, error: "Only the owner can reset a staff password" }, 403);

    // Recorded before the change (old hash kept for the sign-in hint, password marked temporary, audit row written
    // in one transaction): a reset that cannot be recorded does not happen.
    const { error: noteError } = await admin.rpc("note_staff_password_reset", {
      p_target: target,
      p_actor: user.id,
      p_role: isOwner ? "OWNER" : "RECEPTIONIST",
    });
    if (noteError) {
      console.error("note_staff_password_reset failed", noteError.code);
      return json({ success: false, error: "The reset could not be recorded, so the password was not changed. Try again." }, 500);
    }

    const password = tempPassword();
    const { error: updateError } = await admin.auth.admin.updateUserById(target, { password });
    if (updateError) throw updateError;

    return json({ success: true, password });
  } catch (e) {
    console.error("staff-set-password failed", e instanceof Error ? e.message : e);
    return json({ success: false, error: "Couldn't set a password. Try again." }, 500);
  }
});

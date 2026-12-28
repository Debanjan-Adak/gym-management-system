// The owner adds a receptionist or another owner. The login gets a temporary password, shown once, and marked
// temporary the same way staff-set-password does it, so the person must change it.
// The actor comes from the verified JWT, never from the body. The password is never stored or logged.
// The audit entry (STAFF_ACCOUNT_CREATED) is written by the database when the role row is added.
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

/** 12 characters in three groups of four, always with a lower, an upper and a digit (as staff-set-password). */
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
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ success: false, error: "Invalid session" }, 401);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: mine, error: mineError } = await admin
      .from("user_roles").select("role").eq("user_id", user.id).eq("status", "ACTIVE");
    if (mineError) throw mineError;
    if (!(mine ?? []).some((r) => r.role === "OWNER")) return json({ success: false, error: "Only the owner can add staff" }, 403);

    const body = await req.json().catch(() => ({}));
    const fullName = String(body.full_name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const digits = String(body.phone ?? "").replace(/[\s-]/g, "");
    const phone = /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : digits;
    const role = String(body.role ?? "");
    if (!fullName || fullName.length > 100) return json({ success: false, error: "Enter a name" }, 400);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ success: false, error: "Enter a real email" }, 400);
    if (!/^\+91[6-9]\d{9}$/.test(phone)) return json({ success: false, error: "Enter a 10-digit mobile number" }, 400);
    if (role !== "RECEPTIONIST" && role !== "OWNER") return json({ success: false, error: "Choose reception or owner" }, 400);

    const emailTaken = "That email already has a login";
    const { data: found, error: findError } = await admin.rpc("service_auth_user_by_email", { p_email: email });
    if (findError) throw findError;
    if (found) return json({ success: false, error: emailTaken }, 409);

    // Created without a password: it is set below, after the reset is noted, so the database marks it temporary.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, email_confirm: true, user_metadata: { full_name: fullName, phone },
    });
    if (createError?.code === "email_exists") return json({ success: false, error: emailTaken }, 409);
    if (createError || !created.user) throw createError ?? new Error("no user");
    const id = created.user.id;
    const password = tempPassword();

    try {
      const { error: phoneError } = await admin.from("profiles").update({ phone }).eq("id", id);
      if (phoneError) throw phoneError;
      const { error: noteError } = await admin.rpc("note_staff_password_reset", { p_target: id, p_actor: user.id, p_role: "OWNER" });
      if (noteError) throw noteError;
      const { error: passwordError } = await admin.auth.admin.updateUserById(id, { password });
      if (passwordError) throw passwordError;
      // Last, so the account only ever gets rights (and a log entry) when everything before it worked.
      const { error: roleError } = await admin.from("user_roles").insert({ user_id: id, role, status: "ACTIVE", assigned_by: user.id });
      if (roleError) throw roleError;
    } catch (e) {
      const { error: removeError } = await admin.auth.admin.deleteUser(id);
      if (removeError) console.error("staff-account-create could not remove the half-made login", id);
      throw e;
    }

    return json({ success: true, user_id: id, password });
  } catch (e) {
    console.error("staff-account-create failed", (e as { code?: string })?.code ?? "error");
    return json({ success: false, error: "Couldn't create the account. Try again." }, 500);
  }
});

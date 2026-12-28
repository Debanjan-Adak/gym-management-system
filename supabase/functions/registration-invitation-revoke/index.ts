
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ success: false, error: "Method not allowed" }, 405);
  }

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) {
      return json({ success: false, error: "Authentication required" }, 401);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
    });

    const { data: { user }, error: authError } =
      await userClient.auth.getUser();

    if (authError || !user) {
      return json({ success: false, error: "Invalid session" }, 401);
    }

    const admin = createClient(url, serviceKey);

    const { data: roles, error: roleError } = await admin
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .in("role", ["OWNER", "RECEPTIONIST"]);

    if (roleError) throw roleError;

    const authorized = roles?.some(
      (role) => String(role.status).toUpperCase() === "ACTIVE",
    );

    if (!authorized) {
      return json({ success: false, error: "Insufficient permissions" }, 403);
    }

    const body = await req.json();
    const invitationId = String(body.invitation_id ?? "").trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        .test(invitationId)
    ) {
      return json({ success: false, error: "Invalid invitation ID" }, 400);
    }

    const { data, error } = await admin
      .from("registration_invitations")
      .update({
        status: "REVOKED",
        revoked_at: new Date().toISOString(),
        revoked_by: user.id,
      })
      .eq("id", invitationId)
      .eq("status", "ACTIVE")
      .select("id, status, revoked_at, revoked_by")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return json({
        success: false,
        error: "Invitation not found or is no longer active",
      }, 409);
    }

    return json({ success: true, data });
  } catch (error) {
    console.error("registration-invitation-revoke:", error);
    return json({
      success: false,
      error: "Unable to revoke invitation",
    }, 500);
  }
});

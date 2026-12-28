
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: corsHeaders });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ success: false, error: "Method not allowed" }, 405);
  }

  let admin: ReturnType<typeof createClient> | null = null;
  let requestId = "";

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ success: false, error: "Authentication required" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();

    if (authError || !user) {
      return json({ success: false, error: "Invalid session" }, 401);
    }

    admin = createClient(url, serviceKey);

    const { data: roles, error: roleError } = await admin
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .in("role", ["OWNER", "RECEPTIONIST"]);

    if (roleError) throw roleError;

    const activeRoles = roles?.filter(
      (r) => String(r.status).toUpperCase() === "ACTIVE",
    ) ?? [];

    if (!activeRoles.length) {
      return json({ success: false, error: "Insufficient permissions" }, 403);
    }

    const body = await req.json();
    requestId = String(body.request_id ?? "").trim();

    if (!requestId) {
      return json({ success: false, error: "Request ID is required" }, 400);
    }

    const { data: existing, error: fetchError } = await admin
      .from("registration_requests")
      .select("id, registration_type, full_name, email, phone, status, provisioning_status, auth_user_id")
      .eq("id", requestId)
      .maybeSingle();

    if (fetchError) throw fetchError;

    if (!existing || existing.status !== "APPROVED") {
      return json({ success: false, error: "Application is not approved" }, 409);
    }

    const isOwner = activeRoles.some((r) => r.role === "OWNER");

    if (existing.registration_type === "TRAINER" && !isOwner) {
      return json({ success: false, error: "Only an owner can provision trainer accounts" }, 403);
    }

    if (!existing.email) {
      return json({ success: false, error: "An email address is required for login and password setup" }, 400);
    }

    if (existing.provisioning_status === "COMPLETED") {
      return json({ success: true, message: "Account has already been provisioned" });
    }

    // Atomically claim an unstarted or failed provisioning attempt.
    const { data: claimed, error: claimError } = await admin
      .from("registration_requests")
      .update({ provisioning_status: "IN_PROGRESS" })
      .eq("id", requestId)
      .eq("status", "APPROVED")
      .in("provisioning_status", ["NOT_STARTED", "FAILED"])
      .select("id")
      .maybeSingle();

    if (claimError) throw claimError;

    // A prior attempt may have created the Auth user and saved its ID,
    // but failed before completing the remaining steps.
    const { data: latest, error: latestError } = await admin
      .from("registration_requests")
      .select("auth_user_id, registration_type, full_name, email, phone")
      .eq("id", requestId)
      .single();

    if (latestError) throw latestError;

    if (!claimed && !latest.auth_user_id) {
      return json({ success: false, error: "Provisioning is already in progress or cannot be retried" }, 409);
    }

    let authUserId = latest.auth_user_id;

    if (!authUserId) {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: latest.email,
        email_confirm: true,
        user_metadata: {
          full_name: latest.full_name,
          phone: latest.phone,
        },
      });

      if (createError) throw createError;
      if (!created.user) throw new Error("Auth user creation returned no user");

      authUserId = created.user.id;

      const { error: saveUserError } = await admin
        .from("registration_requests")
        .update({ auth_user_id: authUserId })
        .eq("id", requestId)
        .eq("provisioning_status", "IN_PROGRESS");

      if (saveUserError) throw saveUserError;
    }

    const assignedRole = latest.registration_type;

    const { data: existingRole, error: existingRoleError } = await admin
      .from("user_roles")
      .select("id")
      .eq("user_id", authUserId)
      .eq("role", assignedRole)
      .maybeSingle();

    if (existingRoleError) throw existingRoleError;

    if (!existingRole) {
      const { error: roleInsertError } = await admin
        .from("user_roles")
        .insert({
          user_id: authUserId,
          role: assignedRole,
          status: "ACTIVE",
          assigned_by: user.id,
        });

      if (roleInsertError) throw roleInsertError;
    }

    // All backend email is off unless the Edge Function secret SEND_PASSWORD_EMAIL is "true".
    const sendEmail = Deno.env.get("SEND_PASSWORD_EMAIL") === "true";
    if (sendEmail) {
      // Supabase Auth sends the recovery email using the project's email service.
      const redirectTo = Deno.env.get("PASSWORD_SETUP_REDIRECT_URL");

      const { error: emailError } = await admin.auth.resetPasswordForEmail(
        latest.email,
        redirectTo ? { redirectTo } : undefined,
      );

      if (emailError) throw emailError;
    }

    const { error: completeError } = await admin
      .from("registration_requests")
      .update({ provisioning_status: "COMPLETED" })
      .eq("id", requestId)
      .eq("auth_user_id", authUserId);

    if (completeError) throw completeError;

    return json({
      success: true,
      message: sendEmail ? "Account created and password setup email sent" : "Account created (password emails are turned off)",
      data: {
        request_id: requestId,
        auth_user_id: authUserId,
        role: assignedRole,
        provisioning_status: "COMPLETED",
      },
    });
  } catch (error) {
    console.error("registration-provision:", error);

    if (admin && requestId) {
      await admin
        .from("registration_requests")
        .update({ provisioning_status: "FAILED" })
        .eq("id", requestId)
        .eq("provisioning_status", "IN_PROGRESS");
    }

    return json({
      success: false,
      error: "Account provisioning failed. An authorized staff member can retry.",
    }, 500);
  }
});

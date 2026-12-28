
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

    const admin = createClient(url, serviceKey);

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
    const requestId = String(body.request_id ?? "").trim();
    const decision = String(body.decision ?? "").toUpperCase();
    const reason = String(body.rejection_reason ?? "").trim();
    // Optional here until every live app sends it. Only kept on approval.
    const photoPath = String(body.photo_path ?? "").trim();

    if (!requestId || !["APPROVE", "REJECT"].includes(decision)) {
      return json({ success: false, error: "Invalid request ID or decision" }, 400);
    }

    // Only a photo uploaded for this request: members/<request id>/<file>, as media-upload names it.
    if (photoPath) {
      const prefix = `members/${requestId}/`;
      if (!photoPath.startsWith(prefix) || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(photoPath.slice(prefix.length))) {
        return json({ success: false, error: "Photo path is not valid" }, 400);
      }
    }

    const { data: application, error: fetchError } = await admin
      .from("registration_requests")
      .select("id, registration_type, status")
      .eq("id", requestId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!application || application.status !== "PENDING_REVIEW") {
      return json({ success: false, error: "Application not found or already reviewed" }, 404);
    }

    const isOwner = activeRoles.some((r) => r.role === "OWNER");

    if (application.registration_type === "TRAINER" && !isOwner) {
      return json({ success: false, error: "Only an owner can review trainer applications" }, 403);
    }

    if (decision === "REJECT" && !reason) {
      return json({ success: false, error: "A rejection reason is required" }, 400);
    }

    const { data: updated, error: updateError } = await admin
      .from("registration_requests")
      .update({
        status: decision === "APPROVE" ? "APPROVED" : "REJECTED",
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        rejection_reason: decision === "REJECT" ? reason : null,
        ...(decision === "APPROVE" && photoPath ? { photo_path: photoPath } : {}),
      })
      .eq("id", requestId)
      .eq("status", "PENDING_REVIEW")
      .select("id, registration_type, status, provisioning_status, reviewed_at")
      .maybeSingle();

    if (updateError) throw updateError;

    if (!updated) {
      return json({ success: false, error: "Application was already reviewed" }, 409);
    }

    return json({ success: true, data: updated });
  } catch (error) {
    console.error("registration-decision:", error);
    return json({ success: false, error: "Unable to process application decision" }, 500);
  }
});

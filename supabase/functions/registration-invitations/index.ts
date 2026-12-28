
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: corsHeaders });
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ success: false, error: "Method not allowed" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ success: false, error: "Authentication required" }, 401);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return json({ success: false, error: "Invalid session" }, 401);
    }

    const admin = createClient(url, serviceKey);

    // Only active OWNER and RECEPTIONIST accounts may create invitations.
    const { data: roles, error: roleError } = await admin
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .in("role", ["OWNER", "RECEPTIONIST"]);

    if (roleError) throw roleError;

    const authorized = roles?.some(
      (row) => String(row.status).toUpperCase() === "ACTIVE",
    );

    if (!authorized) {
      return json({ success: false, error: "Insufficient permissions" }, 403);
    }

    const body = await req.json();

    const registrationType = body.registration_type;
    const intendedName = String(body.intended_name ?? "").trim();
    const intendedEmail = String(body.intended_email ?? "")
      .trim()
      .toLowerCase();
    const intendedPhone = String(body.intended_phone ?? "").trim();

    const expiresInMinutes = Number(body.expires_in_minutes ?? 1440);

    if (!["MEMBER", "TRAINER"].includes(registrationType)) {
      return json({ success: false, error: "Invalid registration type" }, 400);
    }

    if (!intendedName || (!intendedEmail && !intendedPhone)) {
      return json({
        success: false,
        error: "Name and at least one contact method are required",
      }, 400);
    }

    if (
      intendedEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(intendedEmail)
    ) {
      return json({ success: false, error: "Invalid email address" }, 400);
    }

    if (
      !Number.isInteger(expiresInMinutes) ||
      expiresInMinutes < 15 ||
      expiresInMinutes > 10080
    ) {
      return json({
        success: false,
        error: "Expiry must be between 15 minutes and 7 days",
      }, 400);
    }

    const token = randomToken();
    const tokenHash = await sha256(token);
    const expiresAt = new Date(
      Date.now() + expiresInMinutes * 60_000,
    ).toISOString();

    const { data: invitation, error: insertError } = await admin
      .from("registration_invitations")
      .insert({
        token_hash: tokenHash,
        registration_type: registrationType,
        intended_name: intendedName,
        intended_email: intendedEmail || null,
        intended_phone: intendedPhone || null,
        status: "ACTIVE",
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select("id, registration_type, intended_name, expires_at")
      .single();

    if (insertError) throw insertError;

    return json({
      success: true,
      data: {
        ...invitation,
        token,
      },
    }, 201);
  } catch (error) {
    console.error("registration-invitations:", error);

    return json({
      success: false,
      error: "Unable to create invitation",
    }, 500);
  }
});

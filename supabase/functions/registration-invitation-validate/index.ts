
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: corsHeaders });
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

  if (req.method !== "GET" && req.method !== "POST") {
    return json({ success: false, error: "Method not allowed" }, 405);
  }

  try {
    // POST { token } keeps it out of addresses and their logs. GET ?token= stays until the app sends POST.
    const token = req.method === "POST"
      ? String((await req.json().catch(() => null))?.token ?? "")
      : new URL(req.url).searchParams.get("token");

    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
      return json({ success: false, error: "Invalid or expired invitation" }, 404);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const tokenHash = await sha256(token);

    const { data, error } = await admin
      .from("registration_invitations")
      .select(
        "registration_type, intended_name, intended_email, intended_phone, status, expires_at",
      )
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error) throw error;

    if (
      !data ||
      data.status !== "ACTIVE" ||
      new Date(data.expires_at).getTime() <= Date.now()
    ) {
      return json({
        success: false,
        error: "Invalid or expired invitation",
      }, 404);
    }

    return json({
      success: true,
      data: {
        registration_type: data.registration_type,
        intended_name: data.intended_name,
        intended_email: data.intended_email,
        intended_phone: data.intended_phone,
        expires_at: data.expires_at,
      },
    });
  } catch (error) {
    console.error("registration-invitation-validate:", error);

    return json({
      success: false,
      error: "Unable to validate invitation",
    }, 500);
  }
});

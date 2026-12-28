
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
    // Size limits: the form is public, and everything it sends is stored.
    const raw = await req.text();
    if (raw.length > 32_768) {
      return json({ success: false, error: "The form is too large" }, 413);
    }
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }
    if (!body || typeof body !== "object") {
      return json({ success: false, error: "Invalid form data" }, 400);
    }

    const token = String(body.token ?? "").trim();
    const fullName = String(body.full_name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim();
    const formData = body.form_data ?? {};
    const trainerDetails = body.trainer_details ?? null;

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return json({ success: false, error: "Invalid invitation" }, 400);
    }

    if (!fullName || (!email && !phone)) {
      return json({
        success: false,
        error: "Name and at least one contact method are required",
      }, 400);
    }

    if (fullName.length > 100 || email.length > 254 || phone.length > 20) {
      return json({ success: false, error: "Name, email or phone is too long" }, 400);
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ success: false, error: "Invalid email address" }, 400);
    }

    if (
      !formData ||
      typeof formData !== "object" ||
      Array.isArray(formData)
    ) {
      return json({ success: false, error: "Invalid form data" }, 400);
    }

    if (
      trainerDetails !== null &&
      (typeof trainerDetails !== "object" || Array.isArray(trainerDetails))
    ) {
      return json({ success: false, error: "Invalid trainer details" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const tokenHash = await sha256(token);

    const { data: requestId, error } = await supabase.rpc(
      "submit_registration",
      {
        p_token_hash: tokenHash,
        p_full_name: fullName,
        p_phone: phone || null,
        p_email: email || null,
        p_form_data: formData,
        p_trainer_details: trainerDetails,
      },
    );

    if (error) {
      console.error("registration-submit RPC:", error.message);

      return json({
        success: false,
        error: "Registration could not be submitted. Check the invitation and submitted details.",
      }, 400);
    }

    return json({
      success: true,
      message: "Registration submitted for manual review",
      data: {
        request_id: requestId,
        status: "PENDING_REVIEW",
      },
    }, 201);
  } catch (error) {
    console.error("registration-submit:", error);

    return json({
      success: false,
      error: "Unable to submit registration",
    }, 500);
  }
});

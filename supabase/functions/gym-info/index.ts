
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET") {
    return Response.json(
      { success: false, error: "Method not allowed" },
      { status: 405, headers: corsHeaders },
    );
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const supabase = createClient(supabaseUrl, anonKey);

    const { data, error } = await supabase
      .from("gym_public_profile")
      .select(
        "gym_name, description, address, city, state, postal_code, public_phone, public_email, website_url, logo_path",
      )
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("gym-info query failed:", error.message);

      return Response.json(
        { success: false, error: "Unable to retrieve gym information" },
        { status: 500, headers: corsHeaders },
      );
    }

    if (!data) {
      return Response.json(
        { success: false, error: "Gym profile not configured" },
        { status: 404, headers: corsHeaders },
      );
    }

    return Response.json(
      { success: true, data },
      { status: 200, headers: corsHeaders },
    );
  } catch (error) {
    console.error("gym-info unexpected error:", error);

    return Response.json(
      { success: false, error: "Internal server error" },
      { status: 500, headers: corsHeaders },
    );
  }
});

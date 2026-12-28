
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
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from("gym_posts")
      .select("*")
      .eq("post_type", "OFFER")
      .eq("status", "PUBLISHED")
      .eq("audience", "PUBLIC")
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("public-offers:", error.message);
      return Response.json(
        { success: false, error: "Unable to retrieve offers" },
        { status: 500, headers: corsHeaders },
      );
    }

    return Response.json(
      { success: true, count: data.length, data },
      { headers: corsHeaders },
    );
  } catch (error) {
    console.error("public-offers unexpected error:", error);

    return Response.json(
      { success: false, error: "Internal server error" },
      { status: 500, headers: corsHeaders },
    );
  }
});

import { createClient } from "@supabase/supabase-js";

export async function GET() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return Response.json(
      { ok: false, message: "Supabase environment variables are missing." },
      { status: 500 }
    );
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false },
  });

  const { count, error } = await supabase
    .from("categories")
    .select("id", { count: "exact", head: true })
    .eq("user_id", "default");

  if (error) {
    return Response.json(
      { ok: false, message: error.message },
      { status: 500 }
    );
  }

  return Response.json({ ok: true, database: "connected", categoryCount: count });
}
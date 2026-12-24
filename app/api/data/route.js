import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createAuthClient } from "../../../lib/supabase/server";

export async function GET() {
  const authClient = await createAuthClient();
  const { data, error: authError } = await authClient.auth.getClaims();

  if (authError || !data?.claims?.sub) {
    return Response.json(
      { ok: false, message: "Please sign in." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabase = createSupabaseClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );

  const [transactionsResult, categoriesResult] = await Promise.all([
    supabase
      .from("transactions")
      .select("id, bank_name, tx_date, tx_time, type, amount, account, from_account, to_account, merchant, category_id, raw_sms, created_at")
      .eq("user_id", "default")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("categories")
      .select("id, name, color")
      .eq("user_id", "default")
      .order("name"),
  ]);

  if (transactionsResult.error || categoriesResult.error) {
    console.error("Dashboard data load failed:", transactionsResult.error || categoriesResult.error);
    return Response.json(
      { ok: false, message: "Could not load dashboard data." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  return Response.json(
    { ok: true, transactions: transactionsResult.data, categories: categoriesResult.data },
    { headers: { "Cache-Control": "no-store" } }
  );
}

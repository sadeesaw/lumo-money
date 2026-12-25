import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createAuthClient } from "../../../lib/supabase/server";
import { extractSmsAccountReference, normalizeAccountEnding } from "../../../lib/sms-extract";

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

  const [transactionsResult, categoriesResult, banksResult, eventsResult] = await Promise.all([
    supabase
      .from("transactions")
      .select("id, bank_id, bank_name, event_id, tx_date, tx_time, type, suggested_type, approval_status, sender, amount, account, from_account, to_account, merchant, category_id, raw_sms, created_at")
      .eq("user_id", "default")
      .order("created_at", { ascending: false }),
    supabase
      .from("categories")
      .select("id, name, color")
      .eq("user_id", "default")
      .order("name"),
    supabase
      .from("banks")
      .select("id, name, credit_account_endings, debit_card_endings")
      .eq("user_id", "default"),
    supabase
      .from("events")
      .select("id, name")
      .eq("user_id", "default")
      .order("name"),
  ]);

  if (transactionsResult.error || categoriesResult.error || banksResult.error) {
    console.error("Dashboard data load failed:", transactionsResult.error || categoriesResult.error || banksResult.error);
    return Response.json(
      { ok: false, message: "Could not load dashboard data." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (eventsResult.error) console.error("Events could not be loaded:", eventsResult.error);
  const events = eventsResult.error ? [] : eventsResult.data || [];
  const banks = banksResult.data || [];
  const transactions = (transactionsResult.data || []).map((transaction) => {
    if (transaction.approval_status === "pending" || transaction.approval_status === "rejected") return { ...transaction, type: "Review" };
    if (transaction.bank_name !== "Unknown" && transaction.bank_id) return transaction;

    const reference = extractSmsAccountReference(transaction.raw_sms || "");
    const ending = normalizeAccountEnding(transaction.account) || reference?.ending;
    if (!ending) return transaction;

    let candidates;
    if (transaction.type === "Credit" || reference?.kind === "account") {
      candidates = banks.filter((bank) => bank.credit_account_endings?.includes(ending));
    } else if (transaction.type === "Debit" || reference?.kind === "card") {
      candidates = banks.filter((bank) => bank.debit_card_endings?.includes(ending));
    } else {
      candidates = banks.filter((bank) =>
        bank.credit_account_endings?.includes(ending) || bank.debit_card_endings?.includes(ending)
      );
    }

    return candidates.length === 1
      ? { ...transaction, bank_id: candidates[0].id, bank_name: candidates[0].name }
      : transaction;
  });

  return Response.json(
    { ok: true, transactions, categories: categoriesResult.data, banks: banksResult.data || [], events },
    { headers: { "Cache-Control": "no-store" } }
  );
}

import { createHash, randomUUID } from "node:crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createAuthClient } from "../../../lib/supabase/server";

const validTypes = ["Credit", "Debit", "Withdrawal", "Transfer", "Review"];

async function signedIn() {
  const authClient = await createAuthClient();
  const { data, error } = await authClient.auth.getClaims();
  return !error && Boolean(data?.claims?.sub);
}

function database() {
  return createSupabaseClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function POST(request) {
  if (!(await signedIn())) {
    return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  }

  const body = await readBody(request);
  if (!body) {
    return Response.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }

  const type = body.type;
  const amount = Number(body.amount);
  const fromAccount = typeof body.from_account === "string" ? body.from_account.trim() : "";
  const toAccount = typeof body.to_account === "string" ? body.to_account.trim() : "";

  if (!validTypes.includes(type) || type === "Review") {
    return Response.json({ ok: false, message: "Choose Credit, Debit, Withdrawal, or Transfer." }, { status: 400 });
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return Response.json({ ok: false, message: "Enter an amount greater than zero." }, { status: 400 });
  }

  if (["Withdrawal", "Transfer"].includes(type) && (!fromAccount || !toAccount || fromAccount === toAccount)) {
    return Response.json(
      { ok: false, message: "Choose different From and To accounts." },
      { status: 400 }
    );
  }

  const bankId = typeof body.bank_id === "string" && body.bank_id !== "manual" ? body.bank_id : null;
  const db = database();
  let selectedBank = null;
  if (bankId) {
    const { data, error } = await db.from("banks").select("id, name").eq("id", bankId).eq("user_id", "default").maybeSingle();
    if (error || !data) return Response.json({ ok: false, message: "Choose a saved bank profile." }, { status: 400 });
    selectedBank = data;
  }

  const eventId = typeof body.event_id === "string" && body.event_id ? body.event_id : null;
  if (eventId) {
    const { data: selectedEvent, error: eventError } = await db.from("events").select("id").eq("id", eventId).eq("user_id", "default").maybeSingle();
    if (eventError || !selectedEvent) return Response.json({ ok: false, message: "Choose a saved event." }, { status: 400 });
  }

  const merchant = typeof body.merchant === "string" ? body.merchant.trim() : "";
  const { data, error } = await db
    .from("transactions")
    .insert({
      user_id: "default",
      bank_id: selectedBank?.id || null,
      bank_name: selectedBank?.name || (type === "Withdrawal" ? fromAccount : "Manual"),
      tx_date: body.tx_date || null,
      tx_time: body.tx_time || null,
      type,
      amount,
      account: typeof body.account === "string" ? body.account.trim() || null : null,
      from_account: fromAccount || null,
      to_account: toAccount || null,
      merchant: merchant || (type === "Withdrawal" ? "ATM withdrawal" : type === "Transfer" ? "Account transfer" : null),
      category_id: body.category_id || null,
      event_id: eventId,
      raw_sms: `Manual entry: ${type}${merchant ? ` — ${merchant}` : ""}`,
      message_fingerprint: createHash("sha256").update(randomUUID()).digest("hex"),
    })
    .select("*")
    .single();

  if (error) {
    console.error("Manual transaction save failed:", error);
    return Response.json({ ok: false, message: "Could not save the transaction." }, { status: 500 });
  }

  return Response.json({ ok: true, transaction: data }, { status: 201 });
}

export async function PATCH(request) {
  if (!(await signedIn())) {
    return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  }

  const body = await readBody(request);
  if (!body) {
    return Response.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }

  if (!body.id) {
    return Response.json({ ok: false, message: "Transaction ID is required." }, { status: 400 });
  }

  const updates = {};

  if (Object.hasOwn(body, "bank_id")) {
    const bankId = typeof body.bank_id === "string" && body.bank_id !== "manual" ? body.bank_id : null;
    if (bankId) {
      const { data: selectedBank, error } = await database().from("banks").select("id, name").eq("id", bankId).eq("user_id", "default").maybeSingle();
      if (error || !selectedBank) return Response.json({ ok: false, message: "Choose a saved bank profile." }, { status: 400 });
      updates.bank_id = selectedBank.id;
      updates.bank_name = selectedBank.name;
    } else {
      updates.bank_id = null;
      updates.bank_name = "Manual";
    }
  }

  if (Object.hasOwn(body, "event_id")) {
    const eventId = typeof body.event_id === "string" && body.event_id ? body.event_id : null;
    if (eventId) {
      const { data: selectedEvent, error } = await database().from("events").select("id").eq("id", eventId).eq("user_id", "default").maybeSingle();
      if (error || !selectedEvent) return Response.json({ ok: false, message: "Choose a saved event." }, { status: 400 });
    }
    updates.event_id = eventId;
  }

  if (Object.hasOwn(body, "category_id")) updates.category_id = body.category_id || null;
  if (Object.hasOwn(body, "approval_status")) {
    if (!["pending", "approved", "rejected"].includes(body.approval_status)) return Response.json({ ok: false, message: "Invalid approval status." }, { status: 400 });
    updates.approval_status = body.approval_status;
  }
  if (Object.hasOwn(body, "merchant")) updates.merchant = body.merchant?.trim() || null;
  if (Object.hasOwn(body, "account")) updates.account = body.account?.trim() || null;
  if (Object.hasOwn(body, "from_account")) updates.from_account = body.from_account?.trim() || null;
  if (Object.hasOwn(body, "to_account")) updates.to_account = body.to_account?.trim() || null;
  if (Object.hasOwn(body, "tx_date")) updates.tx_date = body.tx_date || null;
  if (Object.hasOwn(body, "tx_time")) updates.tx_time = body.tx_time || null;

  if (Object.hasOwn(body, "type")) {
    if (!validTypes.includes(body.type)) {
      return Response.json({ ok: false, message: "Invalid transaction type." }, { status: 400 });
    }
    updates.type = body.type;
  }

  if (Object.hasOwn(body, "amount")) {
    const amount = body.amount === null ? null : Number(body.amount);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      return Response.json({ ok: false, message: "Enter a valid amount." }, { status: 400 });
    }
    updates.amount = amount;
  }

  if (updates.type && updates.type !== "Review" && updates.amount == null) {
    return Response.json(
      { ok: false, message: "Enter an amount when classifying as a transaction." },
      { status: 400 }
    );
  }

  if (!Object.keys(updates).length) {
    return Response.json({ ok: false, message: "No changes were provided." }, { status: 400 });
  }

  const { data, error } = await database()
    .from("transactions")
    .update(updates)
    .eq("id", body.id)
    .eq("user_id", "default")
    .select("*")
    .maybeSingle();

  if (error) {
    console.error("Transaction update failed:", error);
    return Response.json({ ok: false, message: "Could not update transaction." }, { status: 500 });
  }

  if (!data) {
    return Response.json({ ok: false, message: "Transaction not found." }, { status: 404 });
  }

  return Response.json({ ok: true, transaction: data });
}

export async function DELETE(request) {
  if (!(await signedIn())) {
    return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  }

  const body = await readBody(request);
  if (Array.isArray(body?.ids) && body.ids.length) {
    const { error } = await database().from("transactions").delete().in("id", body.ids).eq("user_id", "default");
    if (error) return Response.json({ ok: false, message: "Could not delete selected transactions." }, { status: 500 });
    return Response.json({ ok: true });
  }
  if (!body?.id) {
    return Response.json({ ok: false, message: "Transaction ID is required." }, { status: 400 });
  }

  const { data, error } = await database()
    .from("transactions")
    .delete()
    .eq("id", body.id)
    .eq("user_id", "default")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Transaction delete failed:", error);
    return Response.json({ ok: false, message: "Could not delete transaction." }, { status: 500 });
  }

  if (!data) {
    return Response.json({ ok: false, message: "Transaction not found." }, { status: 404 });
  }

  return Response.json({ ok: true });
}

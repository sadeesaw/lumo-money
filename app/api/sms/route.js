import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { matchTemplate } from "../../../lib/template-matcher";
import {
  extractSmsAccountEnding,
  extractSmsAmount,
  extractSmsDate,
  extractSmsMerchant,
  extractSmsTime,
  normalizeAccountEnding,
  normalizeSmsDate,
  normalizeSmsTime,
} from "../../../lib/sms-extract";

export async function POST(request) {
  const secret = process.env.SMS_WEBHOOK_SECRET;

  if (!secret) {
    return Response.json({ ok: false, message: "Webhook secret is not configured." }, { status: 500 });
  }

  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, message: "Unauthorized." }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  const sender = typeof body.sender === "string" ? body.sender.trim() : "";

  if (!message || message.length > 5000) {
    return Response.json(
      { ok: false, message: "Message is required and must be under 5,000 characters." },
      { status: 400 }
    );
  }

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );

  const { data: banks, error: banksError } = await supabase
    .from("banks")
    .select("*")
    .eq("user_id", "default");

  if (banksError) {
    console.error("Bank profiles could not be loaded:", banksError);
    return Response.json({ ok: false, message: "Could not load bank profiles." }, { status: 500 });
  }

  let matched = null;

  for (const bank of banks || []) {
    if (bank.sender_id && sender && bank.sender_id.toLowerCase() !== sender.toLowerCase()) {
      continue;
    }

    const credit = bank.credit_template
      ? matchTemplate(bank.credit_template, message)
      : null;

    if (credit) {
      matched = { bank, type: "Credit", fields: credit, categoryId: bank.credit_default_category_id };
      break;
    }

    const debit = bank.debit_template
      ? matchTemplate(bank.debit_template, message)
      : null;

    if (debit) {
      matched = { bank, type: "Debit", fields: debit, categoryId: bank.debit_default_category_id };
      break;
    }
  }

  const parsedAmount = extractSmsAmount(message, matched?.fields.amount);
  const recognized = Boolean(matched && Number.isFinite(parsedAmount) && parsedAmount > 0);
  const txDate = normalizeSmsDate(matched?.fields.date) || extractSmsDate(message);
  const txTime = normalizeSmsTime(matched?.fields.time) || extractSmsTime(message);
  const account = normalizeAccountEnding(matched?.fields.account) || extractSmsAccountEnding(message);
  const merchant = matched?.fields.merchant?.trim() || extractSmsMerchant(message);
  const fingerprint = createHash("sha256").update(message).digest("hex");

  const transaction = {
    user_id: "default",
    bank_id: recognized ? matched.bank.id : null,
    bank_name: recognized ? matched.bank.name : "Unknown",
    type: recognized ? matched.type : "Review",
    tx_date: txDate,
    tx_time: txTime,
    amount: parsedAmount,
    account: account || null,
    merchant: merchant || null,
    category_id: recognized ? matched.categoryId || null : null,
    raw_sms: message,
    message_fingerprint: fingerprint,
  };

  const { error } = await supabase.from("transactions").insert(transaction);

  if (error?.code === "23505") {
    return Response.json({ ok: true, status: "duplicate_ignored" });
  }

  if (error) {
    console.error("SMS save failed:", error);
    return Response.json({ ok: false, message: "Could not save the SMS." }, { status: 500 });
  }

  return Response.json({
    ok: true,
    status: recognized ? "transaction_saved" : "saved_for_review",
    bank: transaction.bank_name,
    type: transaction.type,
  });
}
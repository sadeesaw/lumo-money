import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createAuthClient } from "../../../lib/supabase/server";
import { extractSmsAccountReference, normalizeAccountEnding } from "../../../lib/sms-extract";

async function getUserSession() {
  const authClient = await createAuthClient();
  const { data, error } = await authClient.auth.getClaims();

  return !error && Boolean(data?.claims?.sub);
}

function getDatabaseClient() {
  return createSupabaseClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );
}

function parseEndings(value) {
  const entries = Array.isArray(value)
    ? value.map((item) => String(item).trim()).filter(Boolean)
    : typeof value === "string"
      ? value.split(/[\s,]+/).map((item) => item.trim()).filter(Boolean)
      : [];
  return [...new Set(entries)];
}

function validEndings(fields) {
  return [fields.credit_account_endings, fields.debit_card_endings]
    .every((list) => list.every((ending) => /^\d{4}$/.test(ending)));
}

function readBankFields(body) {
  return {
    name: typeof body.name === "string" ? body.name.trim() : "",
    sender_id:
      typeof body.sender_id === "string" ? body.sender_id.trim() || null : null,
    credit_template:
      typeof body.credit_template === "string"
        ? body.credit_template.trim() || null
        : null,
    credit_default_category_id: body.credit_default_category_id || null,
    credit_account_endings: parseEndings(body.credit_account_endings),
    debit_template:
      typeof body.debit_template === "string"
        ? body.debit_template.trim() || null
        : null,
    debit_default_category_id: body.debit_default_category_id || null,
    debit_card_endings: parseEndings(body.debit_card_endings),
  };
}

function isValidBank(fields) {
  return Boolean(
    fields.name && (fields.credit_template || fields.debit_template)
  );
}

async function findEndingConflict(supabase, bankId, fields) {
  const { data, error } = await supabase
    .from("banks")
    .select("id, name, credit_account_endings, debit_card_endings")
    .eq("user_id", "default");
  if (error) return { error };

  const accountEndings = new Set(fields.credit_account_endings);
  const cardEndings = new Set(fields.debit_card_endings);
  const conflict = (data || []).find((bank) => {
    if (bank.id === bankId) return false;
    return (bank.credit_account_endings || []).some((ending) => accountEndings.has(ending))
      || (bank.debit_card_endings || []).some((ending) => cardEndings.has(ending));
  });
  return { conflict };
}

async function backfillUnknownTransactions(supabase, bank) {
  const { data: rows, error } = await supabase
    .from("transactions")
    .select("id, account, raw_sms")
    .eq("user_id", "default")
    .is("bank_id", null)
    .limit(1000);

  if (error) {
    console.error("Could not check existing transactions for bank endings:", error);
    return 0;
  }

  let updated = 0;
  for (const row of rows || []) {
    const reference = extractSmsAccountReference(row.raw_sms || "");
    const ending = normalizeAccountEnding(row.account) || reference?.ending;
    if (!ending) continue;

    const accountMatch = bank.credit_account_endings?.includes(ending);
    const cardMatch = bank.debit_card_endings?.includes(ending);
    const shouldMatch = reference?.kind === "account"
      ? accountMatch
      : reference?.kind === "card"
        ? cardMatch
        : accountMatch !== cardMatch;
    if (!shouldMatch) continue;

    const { error: updateError } = await supabase
      .from("transactions")
      .update({ bank_id: bank.id, bank_name: bank.name })
      .eq("id", row.id)
      .eq("user_id", "default")
      .is("bank_id", null);
    if (updateError) {
      console.error("Could not assign existing transaction to bank:", updateError);
    } else {
      updated += 1;
    }
  }

  return updated;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function GET() {
  if (!(await getUserSession())) {
    return Response.json(
      { ok: false, message: "Please sign in." },
      { status: 401 }
    );
  }

  const supabase = getDatabaseClient();

  const [banksResult, categoriesResult] = await Promise.all([
    supabase
      .from("banks")
      .select(
        "id, name, sender_id, credit_template, credit_default_category_id, credit_account_endings, debit_template, debit_default_category_id, debit_card_endings"
      )
      .eq("user_id", "default")
      .order("name"),
    supabase
      .from("categories")
      .select("id, name, color")
      .eq("user_id", "default")
      .order("name"),
  ]);

  if (banksResult.error || categoriesResult.error) {
    console.error("Bank list failed:", banksResult.error || categoriesResult.error);
    return Response.json(
      { ok: false, message: "Could not load bank profiles." },
      { status: 500 }
    );
  }

  return Response.json({
    ok: true,
    banks: banksResult.data,
    categories: categoriesResult.data,
  });
}

export async function POST(request) {
  if (!(await getUserSession())) {
    return Response.json(
      { ok: false, message: "Please sign in." },
      { status: 401 }
    );
  }

  const body = await readJson(request);
  if (!body) {
    return Response.json(
      { ok: false, message: "Send valid JSON." },
      { status: 400 }
    );
  }

  const fields = readBankFields(body);
  if (!validEndings(fields)) {
    return Response.json({ ok: false, message: "Enter account and card endings as 4 digits, separated by commas." }, { status: 400 });
  }
  if (!isValidBank(fields)) {
    return Response.json(
      { ok: false, message: "Enter a bank name and at least one template." },
      { status: 400 }
    );
  }

  const supabase = getDatabaseClient();
  const { conflict, error: conflictError } = await findEndingConflict(supabase, null, fields);
  if (conflictError) return Response.json({ ok: false, message: "Could not check account endings." }, { status: 500 });
  if (conflict) return Response.json({ ok: false, message: "Ending already belongs to " + conflict.name + ". Each ending must identify one bank." }, { status: 409 });

  const { data, error } = await supabase
    .from("banks")
    .insert({ ...fields, user_id: "default" })
    .select(
      "id, name, sender_id, credit_template, credit_default_category_id, credit_account_endings, debit_template, debit_default_category_id, debit_card_endings"
    )
    .single();

  if (error?.code === "23505") {
    return Response.json(
      { ok: false, message: "That bank name already exists." },
      { status: 409 }
    );
  }

  if (error) {
    console.error("Bank profile save failed:", error);
    return Response.json(
      { ok: false, message: "Could not save the bank profile." },
      { status: 500 }
    );
  }

  const backfilledCount = await backfillUnknownTransactions(supabase, data);
  return Response.json({ ok: true, bank: data, backfilledCount }, { status: 201 });
}

export async function PATCH(request) {
  if (!(await getUserSession())) {
    return Response.json(
      { ok: false, message: "Please sign in." },
      { status: 401 }
    );
  }

  const body = await readJson(request);
  if (!body) {
    return Response.json(
      { ok: false, message: "Send valid JSON." },
      { status: 400 }
    );
  }

  const fields = readBankFields(body);
  if (!validEndings(fields)) {
    return Response.json({ ok: false, message: "Enter account and card endings as 4 digits, separated by commas." }, { status: 400 });
  }
  if (!body.id || !isValidBank(fields)) {
    return Response.json(
      {
        ok: false,
        message: "Bank ID, name, and at least one template are required.",
      },
      { status: 400 }
    );
  }

  const supabase = getDatabaseClient();
  const { conflict, error: conflictError } = await findEndingConflict(supabase, body.id, fields);
  if (conflictError) return Response.json({ ok: false, message: "Could not check account endings." }, { status: 500 });
  if (conflict) return Response.json({ ok: false, message: "Ending already belongs to " + conflict.name + ". Each ending must identify one bank." }, { status: 409 });

  const { data, error } = await supabase
    .from("banks")
    .update(fields)
    .eq("id", body.id)
    .eq("user_id", "default")
    .select(
      "id, name, sender_id, credit_template, credit_default_category_id, credit_account_endings, debit_template, debit_default_category_id, debit_card_endings"
    )
    .maybeSingle();

  if (error?.code === "23505") {
    return Response.json(
      { ok: false, message: "That bank name already exists." },
      { status: 409 }
    );
  }

  if (error) {
    console.error("Bank profile update failed:", error);
    return Response.json(
      { ok: false, message: "Could not update the bank profile." },
      { status: 500 }
    );
  }

  if (!data) {
    return Response.json(
      { ok: false, message: "Bank profile not found." },
      { status: 404 }
    );
  }

  const backfilledCount = await backfillUnknownTransactions(supabase, data);
  return Response.json({ ok: true, bank: data, backfilledCount });
}

export async function DELETE(request) {
  if (!(await getUserSession())) {
    return Response.json(
      { ok: false, message: "Please sign in." },
      { status: 401 }
    );
  }

  const body = await readJson(request);
  if (!body?.id) {
    return Response.json(
      { ok: false, message: "Bank ID is required." },
      { status: 400 }
    );
  }

  const { data, error } = await getDatabaseClient()
    .from("banks")
    .delete()
    .eq("id", body.id)
    .eq("user_id", "default")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Bank profile delete failed:", error);
    return Response.json(
      { ok: false, message: "Could not delete the bank profile." },
      { status: 500 }
    );
  }

  if (!data) {
    return Response.json(
      { ok: false, message: "Bank profile not found." },
      { status: 404 }
    );
  }

  return Response.json({ ok: true });
}

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createAuthClient } from "../../../lib/supabase/server";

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
    debit_template:
      typeof body.debit_template === "string"
        ? body.debit_template.trim() || null
        : null,
    debit_default_category_id: body.debit_default_category_id || null,
  };
}

function isValidBank(fields) {
  return Boolean(
    fields.name && (fields.credit_template || fields.debit_template)
  );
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
        "id, name, sender_id, credit_template, credit_default_category_id, debit_template, debit_default_category_id"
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
  if (!isValidBank(fields)) {
    return Response.json(
      { ok: false, message: "Enter a bank name and at least one template." },
      { status: 400 }
    );
  }

  const { data, error } = await getDatabaseClient()
    .from("banks")
    .insert({ ...fields, user_id: "default" })
    .select(
      "id, name, sender_id, credit_template, credit_default_category_id, debit_template, debit_default_category_id"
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

  return Response.json({ ok: true, bank: data }, { status: 201 });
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
  if (!body.id || !isValidBank(fields)) {
    return Response.json(
      {
        ok: false,
        message: "Bank ID, name, and at least one template are required.",
      },
      { status: 400 }
    );
  }

  const { data, error } = await getDatabaseClient()
    .from("banks")
    .update(fields)
    .eq("id", body.id)
    .eq("user_id", "default")
    .select(
      "id, name, sender_id, credit_template, credit_default_category_id, debit_template, debit_default_category_id"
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

  return Response.json({ ok: true, bank: data });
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
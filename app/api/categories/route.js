import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createAuthClient } from "../../../lib/supabase/server";

async function isSignedIn() {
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

export async function GET() {
  if (!(await isSignedIn())) {
    return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  }

  const supabase = database();
  const [categoryResult, ruleResult] = await Promise.all([
    supabase.from("categories").select("id, name, color").eq("user_id", "default").order("name"),
    supabase.from("rules").select("id, keyword, category_id").eq("user_id", "default").order("keyword"),
  ]);

  if (categoryResult.error || ruleResult.error) {
    console.error("Categories load failed:", categoryResult.error || ruleResult.error);
    return Response.json({ ok: false, message: "Could not load categories and rules." }, { status: 500 });
  }

  return Response.json({ ok: true, categories: categoryResult.data, rules: ruleResult.data });
}

export async function POST(request) {
  if (!(await isSignedIn())) {
    return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  }

  const body = await readBody(request);
  if (!body) return Response.json({ ok: false, message: "Send valid JSON." }, { status: 400 });

  const supabase = database();

  if (body.kind === "category") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const color = typeof body.color === "string" ? body.color : "#64748b";

    if (!name || !/^#[0-9a-fA-F]{6}$/.test(color)) {
      return Response.json({ ok: false, message: "Enter a category name and valid color." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("categories")
      .insert({ user_id: "default", name, color })
      .select("id, name, color")
      .single();

    if (error?.code === "23505") {
      return Response.json({ ok: false, message: "That category already exists." }, { status: 409 });
    }
    if (error) {
      console.error("Category create failed:", error);
      return Response.json({ ok: false, message: "Could not save category." }, { status: 500 });
    }

    return Response.json({ ok: true, category: data }, { status: 201 });
  }

  if (body.kind === "rule") {
    const keyword = typeof body.keyword === "string" ? body.keyword.trim() : "";
    if (!keyword || !body.category_id) {
      return Response.json({ ok: false, message: "Enter a keyword and choose a category." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("rules")
      .insert({ user_id: "default", keyword, category_id: body.category_id })
      .select("id, keyword, category_id")
      .single();

    if (error?.code === "23505") {
      return Response.json({ ok: false, message: "That keyword already has a rule." }, { status: 409 });
    }
    if (error) {
      console.error("Rule create failed:", error);
      return Response.json({ ok: false, message: "Could not save rule." }, { status: 500 });
    }

    if (body.retroactive === true) {
      const { data: rows, error: rowsError } = await supabase
        .from("transactions")
        .select("id, merchant, raw_sms")
        .eq("user_id", "default");

      if (!rowsError) {
        const keywordLower = keyword.toLowerCase();
        const matchingIds = (rows || [])
          .filter((row) =>
            `${row.merchant || ""} ${row.raw_sms || ""}`.toLowerCase().includes(keywordLower)
          )
          .map((row) => row.id);

        if (matchingIds.length) {
          await supabase
            .from("transactions")
            .update({ category_id: body.category_id })
            .in("id", matchingIds)
            .eq("user_id", "default");
        }
      }
    }

    return Response.json({ ok: true, rule: data }, { status: 201 });
  }

  return Response.json({ ok: false, message: "Choose category or rule." }, { status: 400 });
}

export async function PATCH(request) {
  if (!(await isSignedIn())) {
    return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  }

  const body = await readBody(request);
  if (!body?.id) return Response.json({ ok: false, message: "Item ID is required." }, { status: 400 });

  const supabase = database();

  if (body.kind === "category") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const color = typeof body.color === "string" ? body.color : "#64748b";
    if (!name || !/^#[0-9a-fA-F]{6}$/.test(color)) {
      return Response.json({ ok: false, message: "Enter a category name and valid color." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("categories")
      .update({ name, color })
      .eq("id", body.id)
      .eq("user_id", "default")
      .select("id, name, color")
      .maybeSingle();

    if (error) return Response.json({ ok: false, message: "Could not update category." }, { status: 500 });
    if (!data) return Response.json({ ok: false, message: "Category not found." }, { status: 404 });
    return Response.json({ ok: true, category: data });
  }

  if (body.kind === "rule") {
    const keyword = typeof body.keyword === "string" ? body.keyword.trim() : "";
    if (!keyword || !body.category_id) {
      return Response.json({ ok: false, message: "Enter a keyword and choose a category." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("rules")
      .update({ keyword, category_id: body.category_id })
      .eq("id", body.id)
      .eq("user_id", "default")
      .select("id, keyword, category_id")
      .maybeSingle();

    if (error) return Response.json({ ok: false, message: "Could not update rule." }, { status: 500 });
    if (!data) return Response.json({ ok: false, message: "Rule not found." }, { status: 404 });
    return Response.json({ ok: true, rule: data });
  }

  return Response.json({ ok: false, message: "Choose category or rule." }, { status: 400 });
}

export async function DELETE(request) {
  if (!(await isSignedIn())) {
    return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  }

  const body = await readBody(request);
  if (!body?.id || !["category", "rule"].includes(body.kind)) {
    return Response.json({ ok: false, message: "Item ID and type are required." }, { status: 400 });
  }

  const table = body.kind === "category" ? "categories" : "rules";
  const { data, error } = await database()
    .from(table)
    .delete()
    .eq("id", body.id)
    .eq("user_id", "default")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Category or rule delete failed:", error);
    return Response.json({ ok: false, message: "Could not delete item." }, { status: 500 });
  }
  if (!data) return Response.json({ ok: false, message: "Item not found." }, { status: 404 });

  return Response.json({ ok: true });
}

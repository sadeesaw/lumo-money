import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createAuthClient } from "../../../lib/supabase/server";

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
  try { return await request.json(); } catch { return null; }
}

export async function GET() {
  if (!(await signedIn())) return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  const { data, error } = await database().from("events").select("id, name, created_at").eq("user_id", "default").order("name");
  if (error) return Response.json({ ok: false, message: "Could not load events." }, { status: 500 });
  return Response.json({ ok: true, events: data });
}

export async function POST(request) {
  if (!(await signedIn())) return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  const body = await readBody(request);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return Response.json({ ok: false, message: "Enter an event name." }, { status: 400 });
  const { data, error } = await database().from("events").insert({ user_id: "default", name }).select("id, name, created_at").single();
  if (error?.code === "23505") return Response.json({ ok: false, message: "That event already exists." }, { status: 409 });
  if (error) return Response.json({ ok: false, message: "Could not save the event." }, { status: 500 });
  return Response.json({ ok: true, event: data }, { status: 201 });
}

export async function PATCH(request) {
  if (!(await signedIn())) return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  const body = await readBody(request);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!body?.id || !name) return Response.json({ ok: false, message: "Event ID and name are required." }, { status: 400 });
  const { data, error } = await database().from("events").update({ name }).eq("id", body.id).eq("user_id", "default").select("id, name, created_at").maybeSingle();
  if (error?.code === "23505") return Response.json({ ok: false, message: "That event already exists." }, { status: 409 });
  if (error) return Response.json({ ok: false, message: "Could not update the event." }, { status: 500 });
  if (!data) return Response.json({ ok: false, message: "Event not found." }, { status: 404 });
  return Response.json({ ok: true, event: data });
}

export async function DELETE(request) {
  if (!(await signedIn())) return Response.json({ ok: false, message: "Please sign in." }, { status: 401 });
  const body = await readBody(request);
  if (!body?.id) return Response.json({ ok: false, message: "Event ID is required." }, { status: 400 });
  const { data, error } = await database().from("events").delete().eq("id", body.id).eq("user_id", "default").select("id").maybeSingle();
  if (error) return Response.json({ ok: false, message: "Could not delete the event." }, { status: 500 });
  if (!data) return Response.json({ ok: false, message: "Event not found." }, { status: 404 });
  return Response.json({ ok: true });
}

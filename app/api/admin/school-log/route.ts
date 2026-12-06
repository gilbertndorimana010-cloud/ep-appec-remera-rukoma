import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const categories = ["daily", "academic", "attendance", "discipline", "administration"];
const classes = ["P1A","P1B","P2A","P2B","P3A","P3B","P4A","P4B","P5A","P5B","P5C","P6A","P6B","P6C"];

async function adminDatabase() {
  const auth = await createServerSupabaseClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (error || !user || user.email?.toLowerCase() !== process.env.ADMIN_EMAIL?.toLowerCase()) {
    return { response: NextResponse.json({ error: "Administrator access required." }, { status: 403 }) };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    return { response: NextResponse.json({ error: "Database configuration is missing." }, { status: 500 }) };
  }

  return { db: createClient(url, key, { auth: { persistSession: false } }), user };
}

function validRecord(body: Record<string, unknown>, partial = false) {
  if (!partial || "category" in body) {
    if (typeof body.category !== "string" || !categories.includes(body.category)) return "Choose a valid category.";
  }
  if (!partial || "title" in body) {
    if (typeof body.title !== "string" || !body.title.trim()) return "A title is required.";
  }
  if (!partial || "details" in body) {
    if (typeof body.details !== "string" || !body.details.trim()) return "Record details are required.";
  }
  if ("class_name" in body && body.class_name !== null && body.class_name !== "" &&
      (typeof body.class_name !== "string" || !classes.includes(body.class_name))) return "Choose a valid class.";
  if ("confidentiality" in body &&
      !["normal", "restricted"].includes(String(body.confidentiality))) return "Choose a valid confidentiality level.";
  if ("log_date" in body &&
      (typeof body.log_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.log_date))) return "Enter a valid date.";
  return null;
}

export async function GET() {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const { data, error } = await access.db
    .from("school_logs")
    .select("*")
    .order("log_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ logs: data || [] });
}

export async function POST(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  const validation = validRecord(body);
  if (validation) return NextResponse.json({ error: validation }, { status: 400 });

  const { data, error } = await access.db.from("school_logs").insert({
    log_date: body.log_date || new Date().toISOString().slice(0, 10),
    category: body.category,
    class_name: body.class_name || null,
    person_name: typeof body.person_name === "string" ? body.person_name.trim() || null : null,
    title: (body.title as string).trim(),
    details: (body.details as string).trim(),
    confidentiality: body.confidentiality || "normal",
    created_by: access.user.id,
  }).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ log: data });
}

export async function PATCH(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (typeof body.id !== "string" || !body.id) {
    return NextResponse.json({ error: "Record ID is required." }, { status: 400 });
  }

  const validation = validRecord(body, true);
  if (validation) return NextResponse.json({ error: validation }, { status: 400 });

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const field of ["log_date", "category", "class_name", "person_name", "title", "details", "confidentiality"]) {
    if (field in body) {
      const value = body[field];
      updates[field] = typeof value === "string" ? value.trim() || null : value;
    }
  }

  const { data, error } = await access.db.from("school_logs")
    .update(updates).eq("id", body.id).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ log: data });
}

export async function DELETE(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (typeof body.id !== "string" || !body.id) {
    return NextResponse.json({ error: "Record ID is required." }, { status: 400 });
  }

  const { error } = await access.db.from("school_logs").delete().eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}

import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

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

  return {
    db: createClient(url, key, { auth: { persistSession: false } }),
    user,
  };
}

export async function GET() {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const { data, error } = await access.db
    .from("school_events")
    .select("*")
    .order("event_date", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ events: data || [] });
}

export async function POST(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const body = await request.json();
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const eventDate = typeof body.event_date === "string" ? body.event_date : "";

  if (!title || !eventDate || Number.isNaN(Date.parse(eventDate))) {
    return NextResponse.json({ error: "A valid event title and date are required." }, { status: 400 });
  }

  const { data, error } = await access.db
    .from("school_events")
    .insert({
      title,
      description: body.description || null,
      venue: body.venue || null,
      event_date: eventDate,
      end_date: body.end_date || null,
      audience: body.audience || "all",
      is_published: body.is_published === true,
      created_by: access.user.id,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ event: data });
}

export async function PATCH(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const body = await request.json();
  if (typeof body.id !== "string" || !body.id) {
    return NextResponse.json({ error: "Event ID is required." }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const field of ["title", "description", "venue", "event_date", "end_date", "audience", "is_published"]) {
    if (field in body) updates[field] = body[field];
  }

  const { data, error } = await access.db
    .from("school_events")
    .update(updates)
    .eq("id", body.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ event: data });
}

export async function DELETE(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const body = await request.json();
  if (typeof body.id !== "string" || !body.id) {
    return NextResponse.json({ error: "Event ID is required." }, { status: 400 });
  }

  const { error } = await access.db.from("school_events").delete().eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}

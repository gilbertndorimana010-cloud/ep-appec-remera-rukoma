import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const validClasses = [
  "P1A","P1B","P2A","P2B","P3A","P3B","P4A",
  "P4B","P5A","P5B","P5C","P6A","P6B","P6C",
];

async function adminDatabase() {
  const auth = await createServerSupabaseClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (
    error ||
    !user ||
    user.email?.trim().toLowerCase() !==
      process.env.ADMIN_EMAIL?.trim().toLowerCase()
  ) {
    return { response: NextResponse.json({ error: "Administrator access required." }, { status: 403 }) };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    return { response: NextResponse.json({ error: "Database configuration is missing." }, { status: 500 }) };
  }

  return { db: createClient(url, key, { auth: { persistSession: false } }) };
}

export async function GET(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const year = new URL(request.url).searchParams.get("academic_year") || "2026/2027";

  const { data, error } = await access.db
    .from("class_teacher_assignments")
    .select("id,class_name,teacher_id,academic_year,teachers(id,full_name,email)")
    .eq("academic_year", year)
    .order("class_name");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ assignments: data || [], classes: validClasses, academic_year: year });
}

export async function POST(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const body = await request.json();
  const { teacherId, className } = body;
  const academicYear = typeof body.academicYear === "string" ? body.academicYear.trim() : "2026/2027";

  if (
    typeof teacherId !== "string" ||
    !validClasses.includes(className) ||
    !academicYear
  ) {
    return NextResponse.json({ error: "Select a valid teacher, class and academic year." }, { status: 400 });
  }

  const { data: teacher, error: teacherError } = await access.db
    .from("teachers")
    .select("id")
    .eq("id", teacherId)
    .maybeSingle();

  if (teacherError || !teacher) {
    return NextResponse.json({ error: "Teacher account was not found." }, { status: 404 });
  }

  const { data, error } = await access.db
    .from("class_teacher_assignments")
    .upsert(
      { teacher_id: teacherId, class_name: className, academic_year: academicYear },
      { onConflict: "class_name,academic_year" }
    )
    .select("id,class_name,teacher_id,academic_year")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, assignment: data });
}

export async function DELETE(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const body = await request.json();
  const { className } = body;
  const academicYear = typeof body.academicYear === "string" ? body.academicYear.trim() : "2026/2027";

  if (!validClasses.includes(className) || !academicYear) {
    return NextResponse.json({ error: "Select a valid class and academic year." }, { status: 400 });
  }

  const { error } = await access.db
    .from("class_teacher_assignments")
    .delete()
    .eq("class_name", className)
    .eq("academic_year", academicYear);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

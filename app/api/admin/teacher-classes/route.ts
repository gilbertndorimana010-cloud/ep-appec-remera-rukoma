import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const validClasses = [
  "P1A", "P1B", "P2A", "P2B",
  "P3A", "P3B", "P4A", "P4B",
  "P5A", "P5B", "P5C",
  "P6A", "P6B", "P6C",
];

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

  return { db: createClient(url, key, { auth: { persistSession: false } }) };
}

export async function GET() {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const { data: teachers, error: teacherError } = await access.db
    .from("teachers")
    .select("id,full_name,email,phone,subject")
    .order("created_at", { ascending: false });

  if (teacherError) {
    return NextResponse.json({ error: teacherError.message }, { status: 500 });
  }

  const { data: assignments, error: assignmentError } = await access.db
    .from("teacher_classes")
    .select("id,teacher_id,class_name");

  if (assignmentError) {
    return NextResponse.json({ error: assignmentError.message }, { status: 500 });
  }

  return NextResponse.json({
    teachers: (teachers || []).map((teacher) => ({
      ...teacher,
      classes: (assignments || [])
        .filter((item) => item.teacher_id === teacher.id)
        .map((item) => item.class_name),
    })),
    classes: validClasses,
  });
}

export async function POST(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const body = await request.json();
  const teacherId = body.teacherId;
  const className = body.className;

  if (typeof teacherId !== "string" || !validClasses.includes(className)) {
    return NextResponse.json({ error: "Select a valid teacher and class." }, { status: 400 });
  }

  const { data: teacher, error: teacherError } = await access.db
    .from("teachers")
    .select("id")
    .eq("id", teacherId)
    .maybeSingle();

  if (teacherError || !teacher) {
    return NextResponse.json({ error: "Teacher account was not found." }, { status: 404 });
  }

  const { error } = await access.db
    .from("teacher_classes")
    .upsert(
      { teacher_id: teacherId, class_name: className },
      { onConflict: "teacher_id,class_name", ignoreDuplicates: true }
    );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const body = await request.json();
  const teacherId = body.teacherId;
  const className = body.className;

  if (typeof teacherId !== "string" || !validClasses.includes(className)) {
    return NextResponse.json({ error: "Select a valid teacher and class." }, { status: 400 });
  }

  const { error } = await access.db
    .from("teacher_classes")
    .delete()
    .eq("teacher_id", teacherId)
    .eq("class_name", className);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

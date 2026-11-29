import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const validClasses = [
  "P1A", "P1B", "P2A", "P2B", "P3A", "P3B", "P4A",
  "P4B", "P5A", "P5B", "P5C", "P6A", "P6B", "P6C",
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
    return {
      response: NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      ),
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    return {
      response: NextResponse.json(
        { error: "Database configuration is missing." },
        { status: 500 }
      ),
    };
  }

  return {
    db: createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  };
}

export async function GET() {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const [teachers, subjects, subjectAssignments, classAssignments] =
    await Promise.all([
      access.db
        .from("teachers")
        .select("id,full_name,email,subject")
        .order("full_name"),
      access.db
        .from("class_subjects")
        .select("id,class_name,subject_name,max_marks")
        .eq("is_active", true)
        .order("class_name")
        .order("subject_name"),
      access.db
        .from("teacher_subject_assignments")
        .select("id,teacher_id,class_subject_id"),
      access.db
        .from("teacher_classes")
        .select("id,teacher_id,class_name"),
    ]);

  const error =
    teachers.error ||
    subjects.error ||
    subjectAssignments.error ||
    classAssignments.error;

  if (error) {
    console.error("Teacher subject assignments GET error:", error);
    return NextResponse.json(
      { error: "Could not load teacher subject assignments." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    teachers: teachers.data || [],
    subjects: subjects.data || [],
    subjectAssignments: subjectAssignments.data || [],
    classAssignments: classAssignments.data || [],
    classes: validClasses,
  });
}

export async function POST(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  try {
    const body = await request.json();
    const teacherId = String(body.teacherId || "");
    const className = String(body.className || "");
    const classSubjectId = String(body.classSubjectId || "");

    if (!teacherId || !validClasses.includes(className) || !classSubjectId) {
      return NextResponse.json(
        { error: "Choose a valid teacher, class and subject." },
        { status: 400 }
      );
    }

    const [teacher, subject] = await Promise.all([
      access.db.from("teachers").select("id").eq("id", teacherId).maybeSingle(),
      access.db
        .from("class_subjects")
        .select("id,class_name")
        .eq("id", classSubjectId)
        .eq("class_name", className)
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    if (teacher.error || !teacher.data) {
      return NextResponse.json(
        { error: "Teacher account was not found." },
        { status: 404 }
      );
    }

    if (subject.error || !subject.data) {
      return NextResponse.json(
        { error: "That subject does not belong to the selected class." },
        { status: 400 }
      );
    }

    const classResult = await access.db
      .from("teacher_classes")
      .upsert(
        { teacher_id: teacherId, class_name: className },
        { onConflict: "teacher_id,class_name", ignoreDuplicates: true }
      );

    if (classResult.error) throw classResult.error;

    const assignment = await access.db
      .from("teacher_subject_assignments")
      .upsert(
        { teacher_id: teacherId, class_subject_id: classSubjectId },
        { onConflict: "teacher_id,class_subject_id", ignoreDuplicates: true }
      );

    if (assignment.error) throw assignment.error;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Teacher subject assignment POST error:", error);
    return NextResponse.json(
      { error: "Could not save this subject assignment." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  try {
    const body = await request.json();
    const teacherId = String(body.teacherId || "");
    const classSubjectId = String(body.classSubjectId || "");

    if (!teacherId || !classSubjectId) {
      return NextResponse.json(
        { error: "Choose a valid teacher and subject assignment." },
        { status: 400 }
      );
    }

    const { error } = await access.db
      .from("teacher_subject_assignments")
      .delete()
      .eq("teacher_id", teacherId)
      .eq("class_subject_id", classSubjectId);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Teacher subject assignment DELETE error:", error);
    return NextResponse.json(
      { error: "Could not remove this subject assignment." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

async function getDosDatabase() {
  const auth = await createServerClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (error || !user) return null;

  const db = createAdminClient();

  const { data: link, error: linkError } = await db
    .from("staff_account_links")
    .select("role,staff_member_id")
    .eq("auth_user_id", user.id)
    .eq("role", "dos")
    .maybeSingle();

  if (linkError) throw linkError;
  if (!link) return null;

  const { data: staff, error: staffError } = await db
    .from("staff_members")
    .select("id,is_active")
    .eq("id", link.staff_member_id)
    .maybeSingle();

  if (staffError) throw staffError;
  if (!staff || !staff.is_active) return null;

  return db;
}

export async function GET() {
  try {
    const db = await getDosDatabase();

    if (!db) {
      return NextResponse.json(
        { error: "Active DOS account required." },
        { status: 403 }
      );
    }

    const [assessments, marks, students, subjects, terms] = await Promise.all([
      db.from("academic_assessments")
        .select("id,class_name,assessment_type,assessment_date,status,term_id")
        .order("created_at", { ascending: false }),
      db.from("academic_marks")
        .select("assessment_id,student_id,subject_id,marks_obtained,max_marks,teacher_remark,updated_at"),
      db.from("students")
        .select("id,full_name,class_name")
        .order("class_name")
        .order("full_name"),
      db.from("class_subjects")
        .select("id,class_name,subject_name,max_marks")
        .eq("is_active", true)
        .order("class_name")
        .order("subject_name"),
      db.from("academic_terms")
        .select("id,term_number,term_name,academic_year_id"),
    ]);

    const error =
      assessments.error || marks.error || students.error ||
      subjects.error || terms.error;

    if (error) throw error;

    return NextResponse.json({
      assessments: assessments.data || [],
      marks: marks.data || [],
      students: students.data || [],
      subjects: subjects.data || [],
      terms: terms.data || [],
    });
  } catch (error) {
    console.error("DOS academic reports error:", error);
    return NextResponse.json(
      { error: "Could not load academic supervision data." },
      { status: 500 }
    );
  }
}


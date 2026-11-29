import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) throw new Error("Supabase server configuration is missing.");

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET() {
  try {
    const auth = await createServerClient();
    const { data: { user }, error: authError } = await auth.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }

    const db = database();

    const { data: teacher, error: teacherError } = await db
      .from("teachers")
      .select("id")
      .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
      .maybeSingle();

    if (teacherError) throw teacherError;

    if (!teacher) {
      return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    }

    const { data: classes, error: classError } = await db
      .from("teacher_classes")
      .select("class_name")
      .eq("teacher_id", teacher.id);

    if (classError) throw classError;

    const { data: assignments, error: assignmentError } = await db
      .from("teacher_subject_assignments")
      .select("class_subject_id")
      .eq("teacher_id", teacher.id);

    if (assignmentError) throw assignmentError;

    const classNames = [...new Set((classes || []).map((item: any) => item.class_name))];
    const subjectIds = [...new Set((assignments || []).map((item: any) => item.class_subject_id))];

    if (!classNames.length || !subjectIds.length) {
      return NextResponse.json({ courses: [], lessons: [] });
    }

    const { data: subjects, error: subjectError } = await db
      .from("class_subjects")
      .select("id")
      .in("id", subjectIds)
      .in("class_name", classNames)
      .eq("is_active", true);

    if (subjectError) throw subjectError;

    const allowedSubjectIds = (subjects || []).map((item: any) => item.id);

    if (!allowedSubjectIds.length) {
      return NextResponse.json({ courses: [], lessons: [] });
    }

    const { data: courses, error: courseError } = await db
      .from("courses")
      .select("id,title,class_name")
      .eq("teacher_id", teacher.id)
      .in("class_subject_id", allowedSubjectIds)
      .order("title");

    if (courseError) throw courseError;

    const courseIds = (courses || []).map((item: any) => item.id);

    if (!courseIds.length) {
      return NextResponse.json({ courses: courses || [], lessons: [] });
    }

    const { data: lessons, error: lessonError } = await db
      .from("lessons")
      .select("id,title,lesson_number,course_id")
      .in("course_id", courseIds)
      .order("lesson_number");

    if (lessonError) throw lessonError;

    return NextResponse.json({
      courses: courses || [],
      lessons: lessons || [],
    });
  } catch (error: any) {
    console.error("Teacher assessment options GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load assessment options." },
      { status: 500 }
    );
  }
}

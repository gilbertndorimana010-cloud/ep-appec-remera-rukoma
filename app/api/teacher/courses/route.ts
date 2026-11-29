import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("Supabase server configuration is missing.");
  }

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function getTeacherIdentity() {
  const auth = await createServerClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (error || !user) return null;

  const db = database();

  const { data: teacher, error: teacherError } = await db
    .from("teachers")
    .select("id,full_name,auth_user_id")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  if (teacherError) throw teacherError;
  if (!teacher) return null;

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

  return {
    db,
    teacher,
    classNames: [...new Set((classes || []).map((item: any) => item.class_name))],
    subjectIds: [...new Set((assignments || []).map((item: any) => item.class_subject_id))],
  };
}

export async function GET() {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "Teacher access required." },
        { status: 403 }
      );
    }

    if (!identity.classNames.length || !identity.subjectIds.length) {
      return NextResponse.json({ courses: [], subjects: [] });
    }

    const { data: subjects, error: subjectError } = await identity.db
      .from("class_subjects")
      .select("id,class_name,subject_name")
      .in("id", identity.subjectIds)
      .in("class_name", identity.classNames)
      .eq("is_active", true)
      .order("class_name")
      .order("subject_name");

    if (subjectError) throw subjectError;

    const allowedSubjectIds = (subjects || []).map((subject: any) => subject.id);

    if (!allowedSubjectIds.length) {
      return NextResponse.json({ courses: [], subjects: [] });
    }

    const { data: courses, error: courseError } = await identity.db
      .from("courses")
      .select("id,title,description,class_name,class_subject_id,created_at")
      .eq("teacher_id", identity.teacher.id)
      .in("class_subject_id", allowedSubjectIds)
      .order("created_at", { ascending: false });

    if (courseError) throw courseError;

    return NextResponse.json({
      courses: courses || [],
      subjects: subjects || [],
    });
  } catch (error: any) {
    console.error("Teacher courses GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load teacher courses." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "Teacher access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const classSubjectId = String(body.class_subject_id || "").trim();

    if (!title || !classSubjectId) {
      return NextResponse.json(
        { error: "Course title and assigned class subject are required." },
        { status: 400 }
      );
    }

    if (title.length > 200 || description.length > 5000) {
      return NextResponse.json(
        { error: "The course title or description is too long." },
        { status: 400 }
      );
    }

    if (
      !identity.classNames.length ||
      !identity.subjectIds.includes(classSubjectId)
    ) {
      return NextResponse.json(
        { error: "You are not assigned to this subject." },
        { status: 403 }
      );
    }

    const { data: subject, error: subjectError } = await identity.db
      .from("class_subjects")
      .select("id,class_name,subject_name")
      .eq("id", classSubjectId)
      .eq("is_active", true)
      .maybeSingle();

    if (subjectError) throw subjectError;

    if (!subject || !identity.classNames.includes(subject.class_name)) {
      return NextResponse.json(
        { error: "This class subject is not assigned to you or is inactive." },
        { status: 403 }
      );
    }

    const { data: course, error: insertError } = await identity.db
      .from("courses")
      .insert({
        title,
        description: description || null,
        teacher_id: identity.teacher.id,
        class_name: subject.class_name,
        class_subject_id: subject.id,
      })
      .select("id,title,description,class_name,class_subject_id,created_at")
      .single();

    if (insertError) throw insertError;

    return NextResponse.json({ success: true, course }, { status: 201 });
  } catch (error: any) {
    console.error("Teacher courses POST error:", error);
    return NextResponse.json(
      { error: error.message || "Could not create the course." },
      { status: 500 }
    );
  }
}


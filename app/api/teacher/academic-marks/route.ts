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

async function getIdentity() {
  const auth = await createServerClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (error || !user) return null;

  const isAdmin =
    user.email?.trim().toLowerCase() ===
    process.env.ADMIN_EMAIL?.trim().toLowerCase();

  const db = database();

  if (isAdmin) {
    return { user, isAdmin: true, teacher: null, db };
  }

  const { data: teacher, error: teacherError } = await db
    .from("teachers")
    .select("id,full_name,auth_user_id")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  if (teacherError) throw teacherError;
  if (!teacher) return null;

  const { data: classAssignments, error: classError } = await db
    .from("teacher_classes")
    .select("class_name")
    .eq("teacher_id", teacher.id);

  if (classError) throw classError;

  const { data: subjectAssignments, error: subjectError } = await db
    .from("teacher_subject_assignments")
    .select("class_subject_id")
    .eq("teacher_id", teacher.id);

  if (subjectError) throw subjectError;

  return {
    user,
    isAdmin: false,
    teacher,
    db,
    classNames: [...new Set(
      (classAssignments || []).map((item: any) => item.class_name)
    )],
    subjectIds: [...new Set(
      (subjectAssignments || []).map((item: any) => item.class_subject_id)
    )],
  };
}

async function getAllowedSubjects(identity: any, className: string) {
  let query = identity.db
    .from("class_subjects")
    .select("id,class_name,subject_name,max_marks")
    .eq("class_name", className)
    .eq("is_active", true)
    .order("subject_name");

  if (!identity.isAdmin) {
    if (!(identity.classNames || []).includes(className)) return [];
    if (!(identity.subjectIds || []).length) return [];

    query = query.in("id", identity.subjectIds || []);
  }

  const { data, error } = await query;
  if (error) throw error;

  return data || [];
}

export async function GET(request: Request) {
  try {
    const identity = await getIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "Teacher or administrator access required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const assessmentId = searchParams.get("assessment_id");

    if (!assessmentId) {
      let query = identity.db
        .from("academic_assessments")
        .select("id,class_name,assessment_type,assessment_date,status,term_id")
        .eq("status", "draft")
        .order("created_at", { ascending: false });

      if (!identity.isAdmin) {
        if (!(identity.classNames || []).length) {
          return NextResponse.json({ assessments: [] });
        }

        query = query.in("class_name", identity.classNames || []);
      }

      const { data: assessments, error } = await query;
      if (error) throw error;

      return NextResponse.json({ assessments: assessments || [] });
    }

    const { data: assessment, error: assessmentError } = await identity.db
      .from("academic_assessments")
      .select("id,class_name,assessment_type,assessment_date,status,term_id")
      .eq("id", assessmentId)
      .maybeSingle();

    if (assessmentError) throw assessmentError;

    if (!assessment) {
      return NextResponse.json(
        { error: "Examination not found." },
        { status: 404 }
      );
    }

    if (assessment.status !== "draft") {
      return NextResponse.json(
        { error: "This examination is not open for marks entry." },
        { status: 403 }
      );
    }

    const subjects = await getAllowedSubjects(identity, assessment.class_name);

    if (!identity.isAdmin && !subjects.length) {
      return NextResponse.json(
        { error: "You are not assigned to any subjects in this class." },
        { status: 403 }
      );
    }

    const { data: students, error: studentsError } = await identity.db
      .from("students")
      .select("id,full_name,class_name")
      .eq("class_name", assessment.class_name)
      .order("full_name");

    if (studentsError) throw studentsError;

    const studentIds = (students || []).map((student: any) => student.id);
    const subjectIds = subjects.map((subject: any) => subject.id);

    const { data: marks, error: marksError } =
      studentIds.length && subjectIds.length
        ? await identity.db
            .from("academic_marks")
            .select("*")
            .eq("assessment_id", assessment.id)
            .in("student_id", studentIds)
            .in("subject_id", subjectIds)
        : { data: [], error: null };

    if (marksError) throw marksError;

    const { data: term, error: termError } = await identity.db
      .from("academic_terms")
      .select("id,term_number,term_name,academic_year_id")
      .eq("id", assessment.term_id)
      .maybeSingle();

    if (termError) throw termError;

    return NextResponse.json({
      assessment,
      term,
      subjects,
      students: students || [],
      marks: marks || [],
    });
  } catch (error: any) {
    console.error("Academic marks GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load examination marks." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const identity = await getIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "Teacher or administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const assessmentId = String(body.assessment_id || "");
    const submittedMarks = body.marks;

    if (!assessmentId || !Array.isArray(submittedMarks) || !submittedMarks.length) {
      return NextResponse.json(
        { error: "An examination and at least one mark are required." },
        { status: 400 }
      );
    }

    if (submittedMarks.length > 2000) {
      return NextResponse.json(
        { error: "Too many marks in one submission." },
        { status: 400 }
      );
    }

    const db = identity.db;

    const { data: assessment, error: assessmentError } = await db
      .from("academic_assessments")
      .select("id,class_name,status")
      .eq("id", assessmentId)
      .maybeSingle();

    if (assessmentError) throw assessmentError;

    if (!assessment) {
      return NextResponse.json(
        { error: "Examination not found." },
        { status: 404 }
      );
    }

    if (assessment.status !== "draft") {
      return NextResponse.json(
        { error: "Marks can only be entered while the examination is in draft status." },
        { status: 403 }
      );
    }

    const subjects = await getAllowedSubjects(identity, assessment.class_name);

    if (!subjects.length) {
      return NextResponse.json(
        { error: "You are not authorized to enter marks for this class." },
        { status: 403 }
      );
    }

    const subjectMap = new Map<string, any>(subjects.map((subject: any) => [String(subject.id), subject] as [string, any]));

    const studentIds = [...new Set(
      submittedMarks.map((item: any) => String(item.student_id || ""))
    )];

    const subjectIds = [...new Set(
      submittedMarks.map((item: any) => String(item.subject_id || ""))
    )];

    if (
      studentIds.some((id) => !id) ||
      subjectIds.some((id) => !id) ||
      submittedMarks.length !== new Set(submittedMarks.map(
        (item: any) => `${String(item.student_id)}:${String(item.subject_id)}`
      )).size
    ) {
      return NextResponse.json(
        { error: "Invalid or duplicate learner and subject entries." },
        { status: 400 }
      );
    }

    if (subjectIds.some((id) => !subjectMap.has(id))) {
      return NextResponse.json(
        { error: "You are not assigned to one or more selected subjects." },
        { status: 403 }
      );
    }

    const { data: students, error: studentsError } = await db
      .from("students")
      .select("id,class_name")
      .in("id", studentIds);

    if (studentsError) throw studentsError;

    const validStudentIds = new Set(
      (students || [])
        .filter((student: any) => student.class_name === assessment.class_name)
        .map((student: any) => student.id)
    );

    if (validStudentIds.size !== studentIds.length) {
      return NextResponse.json(
        { error: "One or more learners do not belong to this examination class." },
        { status: 400 }
      );
    }

    const rows = [];

    for (const item of submittedMarks) {
      const subject = subjectMap.get(String(item.subject_id));
      const studentId = String(item.student_id);
      const score = Number(item.marks_obtained);
      const remark = String(item.teacher_remark || "").trim();

      if (
        !subject ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > Number(subject.max_marks) ||
        remark.length > 500
      ) {
        return NextResponse.json(
          { error: `Invalid marks or remark for ${subject?.subject_name || "a subject"}. Maximum marks: ${subject?.max_marks ?? "unknown"}.` },
          { status: 400 }
        );
      }

      rows.push({
        assessment_id: assessment.id,
        student_id: studentId,
        subject_id: subject.id,
        marks_obtained: score,
        max_marks: Number(subject.max_marks),
        teacher_remark: remark || null,
        entered_by: identity.user.id,
        updated_at: new Date().toISOString(),
      });
    }

    const { data: savedMarks, error: saveError } = await db
      .from("academic_marks")
      .upsert(rows, {
        onConflict: "assessment_id,student_id,subject_id",
      })
      .select();

    if (saveError) throw saveError;

    return NextResponse.json({
      success: true,
      saved_count: savedMarks?.length || rows.length,
      marks: savedMarks || [],
    });
  } catch (error: any) {
    console.error("Academic marks POST error:", error);
    return NextResponse.json(
      { error: error.message || "Could not save examination marks." },
      { status: 500 }
    );
  }
}




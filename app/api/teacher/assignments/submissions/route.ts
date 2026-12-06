
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function database() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

async function getTeacherIdentity() {
  const auth = await createClient();
  const {
    data: { user },
    error,
  } = await auth.auth.getUser();

  if (error || !user) {
    return { error: "Please log in as a teacher.", status: 401 as const };
  }

  const db = database();

  const { data: teacher, error: teacherError } = await db
    .from("teachers")
    .select("id, full_name")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  if (teacherError || !teacher) {
    return { error: "Teacher account not found.", status: 403 as const };
  }

  const [{ data: classes }, { data: subjects }] = await Promise.all([
    db
      .from("teacher_classes")
      .select("class_name")
      .eq("teacher_id", teacher.id),
    db
      .from("teacher_subject_assignments")
      .select("class_subject_id")
      .eq("teacher_id", teacher.id),
  ]);

  const classNames = (classes || []).map((item) => item.class_name);
  const subjectIds = (subjects || []).map((item) => item.class_subject_id);

  return { db, teacher, classNames, subjectIds };
}

async function getAuthorizedAssignment(
  db: ReturnType<typeof database>,
  teacherId: string,
  classNames: string[],
  subjectIds: string[],
  assignmentId: string
) {
  const { data: assignment, error } = await db
    .from("assignments")
    .select(
      "id, title, description, instructions, due_date, class_subject_id, teacher_id"
    )
    .eq("id", assignmentId)
    .eq("teacher_id", teacherId)
    .maybeSingle();

  if (error || !assignment || !assignment.class_subject_id) {
    return null;
  }

  if (!subjectIds.includes(assignment.class_subject_id)) {
    return null;
  }

  const { data: subject } = await db
    .from("class_subjects")
    .select("id, class_name, subject_name, max_marks")
    .eq("id", assignment.class_subject_id)
    .maybeSingle();

  if (
    !subject ||
    !classNames.includes(subject.class_name)
  ) {
    return null;
  }

  return { ...assignment, subject };
}

export async function GET(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if ("error" in identity) {
      return NextResponse.json(
        { error: identity.error },
        { status: identity.status }
      );
    }

    const { searchParams } = new URL(request.url);
    const assignmentId = searchParams.get("assignment_id");

    if (!assignmentId) {
      return NextResponse.json(
        { error: "Assignment ID is required." },
        { status: 400 }
      );
    }

    const assignment = await getAuthorizedAssignment(
      identity.db,
      identity.teacher.id,
      identity.classNames,
      identity.subjectIds,
      assignmentId
    );

    if (!assignment) {
      return NextResponse.json(
        { error: "You are not allowed to review this assignment." },
        { status: 403 }
      );
    }

    const { data: submissions, error } = await identity.db
      .from("assignment_submissions")
      .select(
        "id, assignment_id, student_id, answer, submitted_at, score, feedback, status, attachment_name, attachment_type, attachment_size, attachment_path"
      )
      .eq("assignment_id", assignmentId)
      .order("submitted_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    const studentIds = [
      ...new Set((submissions || []).map((item) => item.student_id)),
    ];

    let students: {
      id: string;
      full_name: string | null;
      class_name: string | null;
    }[] = [];

    if (studentIds.length > 0) {
      const result = await identity.db
        .from("students")
        .select("id, full_name, class_name")
        .in("id", studentIds);

      if (result.error) {
        return NextResponse.json(
          { error: result.error.message },
          { status: 500 }
        );
      }

      students = result.data || [];
    }

    const studentMap = new Map(
      students.map((student) => [student.id, student])
    );

    const result = (submissions || []).flatMap((submission) => {
      const student = studentMap.get(submission.student_id);

      if (!student || student.class_name !== assignment.subject.class_name) {
        return [];
      }

      return [{ ...submission, student }];
    });

    return NextResponse.json({
      assignment,
      submissions: result,
      max_marks: assignment.subject.max_marks,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load submissions." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if ("error" in identity) {
      return NextResponse.json(
        { error: identity.error },
        { status: identity.status }
      );
    }

    const body = await request.json();
    const assignmentId = String(body.assignment_id || "");
    const submissionId = String(body.submission_id || "");

    if (!assignmentId || !submissionId) {
      return NextResponse.json(
        { error: "Assignment and submission IDs are required." },
        { status: 400 }
      );
    }

    const assignment = await getAuthorizedAssignment(
      identity.db,
      identity.teacher.id,
      identity.classNames,
      identity.subjectIds,
      assignmentId
    );

    if (!assignment) {
      return NextResponse.json(
        { error: "You are not allowed to mark this assignment." },
        { status: 403 }
      );
    }

    const score = Number(body.score);
    const feedback = String(body.feedback ?? "").trim();
    const status = String(body.status || "graded");

    if (
      body.score === null ||
      body.score === "" ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > Number(assignment.subject.max_marks)
    ) {
      return NextResponse.json(
        {
          error: `Enter a mark between 0 and ${assignment.subject.max_marks}.`,
        },
        { status: 400 }
      );
    }

    if (feedback.length > 5000) {
      return NextResponse.json(
        { error: "Feedback must not exceed 5,000 characters." },
        { status: 400 }
      );
    }

    if (!["graded", "returned"].includes(status)) {
      return NextResponse.json(
        { error: "Invalid marking status." },
        { status: 400 }
      );
    }

    const { data: submission, error: submissionError } =
      await identity.db
        .from("assignment_submissions")
        .select("id, assignment_id, student_id")
        .eq("id", submissionId)
        .eq("assignment_id", assignmentId)
        .maybeSingle();

    if (submissionError || !submission) {
      return NextResponse.json(
        { error: "Submission not found." },
        { status: 404 }
      );
    }

    const { data: submissionStudent, error: studentError } =
      await identity.db
        .from("students")
        .select("id, class_name")
        .eq("id", submission.student_id)
        .maybeSingle();

    if (
      studentError ||
      !submissionStudent ||
      submissionStudent.class_name !== assignment.subject.class_name
    ) {
      return NextResponse.json(
        { error: "This student is not in the assignment class." },
        { status: 403 }
      );
    }

    const { data: updated, error: updateError } = await identity.db
      .from("assignment_submissions")
      .update({
        score,
        feedback: feedback || null,
        status,
      })
      .eq("id", submissionId)
      .eq("assignment_id", assignmentId)
      .select("id, score, feedback, status")
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: "Student work marked successfully.",
      submission: updated,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to save the mark." },
      { status: 500 }
    );
  }
}


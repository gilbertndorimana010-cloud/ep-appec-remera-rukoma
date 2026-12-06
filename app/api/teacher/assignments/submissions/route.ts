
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
      "id, title, description, instructions, due_date, class_subject_id, teacher_id, results_released"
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

    const { data: questions, error: questionsError } = await identity.db
      .from("assignment_questions")
      .select("id, assignment_id, question_text, question_type, options, marks, position")
      .eq("assignment_id", assignmentId)
      .order("position")
      .order("created_at");

    if (questionsError) throw questionsError;

    const questionIds = (questions || []).map((question: any) => question.id);
    let keys: any[] = [];
    let answers: any[] = [];

    if (questionIds.length > 0 && result.length > 0) {
      const [{ data: keyRows, error: keyError }, { data: answerRows, error: answerError }] =
        await Promise.all([
          identity.db
            .from("assignment_question_keys")
            .select("question_id, marking_mode, correct_answer, accepted_answers, explanation")
            .in("question_id", questionIds),
          identity.db
            .from("assignment_submission_answers")
            .select("submission_id, question_id, answer, auto_score, manual_score, is_correct, awaiting_review, feedback")
            .in("question_id", questionIds)
            .in("submission_id", result.map((item: any) => item.id)),
        ]);

      if (keyError) throw keyError;
      if (answerError) throw answerError;
      keys = keyRows || [];
      answers = answerRows || [];
    }

    const keyMap = new Map(keys.map((item: any) => [item.question_id, item]));
    const answerMap = new Map(
      answers.map((item: any) => [`${item.submission_id}:${item.question_id}`, item])
    );

    const submissionsWithQuestions = result.map((submission: any) => ({
      ...submission,
      questions: (questions || []).map((question: any) => ({
        ...question,
        marking: keyMap.get(question.id) || null,
        student_answer:
          answerMap.get(`${submission.id}:${question.id}`) || null,
      })),
    }));

    return NextResponse.json({
      assignment,
      submissions: submissionsWithQuestions,
      max_marks: assignment.subject.max_marks,
    });  } catch {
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

    if (!assignmentId) {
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

    if (typeof body.results_released === "boolean" && !submissionId) {
      const { data: released, error: releaseError } = await identity.db
        .from("assignments")
        .update({ results_released: body.results_released })
        .eq("id", assignmentId)
        .eq("teacher_id", identity.teacher.id)
        .select("id, results_released")
        .single();

      if (releaseError) throw releaseError;

      return NextResponse.json({
        message: body.results_released
          ? "Results released to students."
          : "Results hidden from students.",
        assignment: released,
      });
    }

    if (!submissionId) {
      return NextResponse.json(
        { error: "Submission ID is required." },
        { status: 400 }
      );
    }

    if (Array.isArray(body.question_marks)) {
      const feedback = String(body.feedback ?? "").trim();
      const status = String(body.status || "graded");

      if (feedback.length > 5000 || !["graded", "returned"].includes(status)) {
        return NextResponse.json({ error: "Invalid feedback or marking status." }, { status: 400 });
      }

      const { data: submission, error: submissionError } = await identity.db
        .from("assignment_submissions")
        .select("id, assignment_id, student_id")
        .eq("id", submissionId)
        .eq("assignment_id", assignmentId)
        .maybeSingle();

      if (submissionError || !submission) {
        return NextResponse.json({ error: "Submission not found." }, { status: 404 });
      }

      const { data: student, error: studentError } = await identity.db
        .from("students")
        .select("id, class_name")
        .eq("id", submission.student_id)
        .maybeSingle();

      if (studentError || !student || student.class_name !== assignment.subject.class_name) {
        return NextResponse.json({ error: "This student is not in the assignment class." }, { status: 403 });
      }

      if (body.question_marks.length === 0) {
        return NextResponse.json({ error: "No question marks were provided." }, { status: 400 });
      }

      const { data: questions, error: questionsError } = await identity.db
        .from("assignment_questions")
        .select("id, marks")
        .eq("assignment_id", assignmentId);

      if (questionsError) throw questionsError;

      const questionMap = new Map((questions || []).map((question: any) => [question.id, question]));
      const seen = new Set<string>();

      for (const item of body.question_marks) {
        const questionId = String(item.question_id || "");
        const question = questionMap.get(questionId) as any;
        const manualScore = Number(item.manual_score);
        const questionFeedback = String(item.feedback ?? "").trim();

        if (
          !question ||
          seen.has(questionId) ||
          !Number.isFinite(manualScore) ||
          manualScore < 0 ||
          manualScore > Number(question.marks) ||
          questionFeedback.length > 3000
        ) {
          return NextResponse.json({ error: "A question mark or feedback is invalid." }, { status: 400 });
        }

        seen.add(questionId);
      }

      for (const item of body.question_marks) {
        const { data: answer, error: answerError } = await identity.db
          .from("assignment_submission_answers")
          .select("id, awaiting_review")
          .eq("submission_id", submissionId)
          .eq("assignment_id", assignmentId)
          .eq("question_id", item.question_id)
          .maybeSingle();

        if (answerError || !answer || !answer.awaiting_review) {
          return NextResponse.json({ error: "This answer is missing or does not require manual review." }, { status: 400 });
        }

        const { error: markError } = await identity.db
          .from("assignment_submission_answers")
          .update({
            manual_score: Number(item.manual_score),
            awaiting_review: false,
            feedback: String(item.feedback ?? "").trim() || null,
          })
          .eq("id", answer.id);

        if (markError) throw markError;
      }

      const { data: allAnswers, error: allAnswersError } = await identity.db
        .from("assignment_submission_answers")
        .select("auto_score, manual_score, awaiting_review")
        .eq("submission_id", submissionId)
        .eq("assignment_id", assignmentId);

      if (allAnswersError) throw allAnswersError;

      const autoScore = (allAnswers || []).reduce((sum: number, item: any) => sum + Number(item.auto_score || 0), 0);
      const manualScore = (allAnswers || []).reduce((sum: number, item: any) => sum + Number(item.manual_score || 0), 0);
      const pendingReview = (allAnswers || []).some((item: any) => item.awaiting_review);
      const totalScore = autoScore + manualScore;

      if (totalScore > Number(assignment.subject.max_marks)) {
        return NextResponse.json({ error: "The combined mark exceeds the subject maximum." }, { status: 400 });
      }

      const { data: updated, error: updateError } = await identity.db
        .from("assignment_submissions")
        .update({
          auto_score: autoScore,
          manual_score: manualScore,
          pending_review: pendingReview,
          score: pendingReview ? null : totalScore,
          feedback: feedback || null,
          status: pendingReview ? "submitted" : status,
        })
        .eq("id", submissionId)
        .eq("assignment_id", assignmentId)
        .select("id, score, auto_score, manual_score, pending_review, feedback, status")
        .single();

      if (updateError) throw updateError;

      return NextResponse.json({
        message: pendingReview ? "Marks saved. Some answers still need review." : "Question marks saved successfully.",
        submission: updated,
      });
    }

    const { count: onlineQuestionCount, error: onlineQuestionError } = await identity.db
      .from("assignment_questions")
      .select("id", { count: "exact", head: true })
      .eq("assignment_id", assignmentId);

    if (onlineQuestionError) throw onlineQuestionError;

    if ((onlineQuestionCount || 0) > 0) {
      return NextResponse.json(
        { error: "Use question-by-question marking for assignments with online questions." },
        { status: 400 }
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

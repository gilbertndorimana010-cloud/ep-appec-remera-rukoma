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

async function identity() {
  const auth = await createServerClient();
  const { data: { user }, error } = await auth.auth.getUser();
  if (error || !user) return null;

  const db = database();
  const { data: student, error: studentError } = await db
    .from("students")
    .select("id,class_name")
    .eq("id", user.id)
    .maybeSingle();

  if (studentError) throw studentError;
  if (!student?.class_name) return null;
  return { db, student };
}

async function allowedAssignment(db: ReturnType<typeof database>, assignmentId: string, className: string) {
  const { data: assignment, error } = await db
    .from("assignments")
    .select("id,class_subject_id,course_id,due_date,results_released")
    .eq("id", assignmentId)
    .maybeSingle();

  if (error) throw error;
  if (!assignment) return null;

  let allowed = false;

  if (assignment.class_subject_id) {
    const { data, error: subjectError } = await db
      .from("class_subjects")
      .select("id")
      .eq("id", assignment.class_subject_id)
      .eq("class_name", className)
      .eq("is_active", true)
      .maybeSingle();
    if (subjectError) throw subjectError;
    allowed = Boolean(data);
  } else if (assignment.course_id) {
    const { data, error: courseError } = await db
      .from("courses")
      .select("id")
      .eq("id", assignment.course_id)
      .eq("class_name", className)
      .maybeSingle();
    if (courseError) throw courseError;
    allowed = Boolean(data);
  }

  return allowed ? assignment : null;
}

export async function GET(request: Request) {
  try {
    const current = await identity();
    if (!current) {
      return NextResponse.json({ error: "Student access required." }, { status: 403 });
    }

    const assignmentId = new URL(request.url).searchParams.get("assignment_id")?.trim();
    if (!assignmentId) {
      return NextResponse.json({ error: "Assignment ID is required." }, { status: 400 });
    }

    const { db, student } = current;
    const assignment = await allowedAssignment(db, assignmentId, student.class_name);
    if (!assignment) {
      return NextResponse.json({ error: "Homework not found or access denied." }, { status: 404 });
    }

    const { data: questions, error } = await db
      .from("assignment_questions")
      .select("id,question_text,question_type,options,marks,position")
      .eq("assignment_id", assignmentId)
      .order("position")
      .order("created_at");

    if (error) throw error;

    const { data: submission, error: submissionError } = await db
      .from("assignment_submissions")
      .select("id,status,submitted_at")
      .eq("assignment_id", assignmentId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (submissionError) throw submissionError;

    let answers: any[] = [];
    if (submission) {
      const { data, error: answersError } = await db
        .from("assignment_submission_answers")
        .select("question_id,answer,auto_score,manual_score,is_correct,awaiting_review,feedback")
        .eq("submission_id", submission.id);
      if (answersError) throw answersError;
      answers = data || [];
    }

    const answerMap = new Map(answers.map((item) => [item.question_id, item]));
    const released = assignment.results_released === true;

    return NextResponse.json({
      questions: (questions || []).map((question) => {
        const saved = answerMap.get(question.id);
        return {
          ...question,
          answer: saved?.answer ?? null,
          result: released && saved ? {
            auto_score: saved.auto_score,
            manual_score: saved.manual_score,
            is_correct: saved.is_correct,
            awaiting_review: saved.awaiting_review,
            feedback: saved.feedback,
          } : null,
        };
      }),
      submission: submission ? {
        id: submission.id,
        status: submission.status,
        submitted_at: submission.submitted_at,
      } : null,
      results_released: released,
    });
  } catch (error: any) {
    console.error("Student assignment questions GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load homework questions." },
      { status: 500 }
    );
  }
}

function normalizeAnswer(value: unknown) {
  return String(value ?? "").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

export async function POST(request: Request) {
  try {
    const current = await identity();
    if (!current) {
      return NextResponse.json({ error: "Student access required." }, { status: 403 });
    }

    const body = await request.json();
    const assignmentId = String(body.assignment_id || "").trim();
    const submittedAnswers = body.answers;

    if (!assignmentId || !Array.isArray(submittedAnswers) || submittedAnswers.length > 200) {
      return NextResponse.json({ error: "Valid homework ID and answers are required." }, { status: 400 });
    }

    const { db, student } = current;
    const assignment = await allowedAssignment(db, assignmentId, student.class_name);
    if (!assignment) {
      return NextResponse.json({ error: "Homework not found or access denied." }, { status: 404 });
    }

    if (assignment.results_released === true) {
      return NextResponse.json(
        { error: "Results have been released. Answers can no longer be changed." },
        { status: 409 }
      );
    }

    if (assignment.due_date && new Date(assignment.due_date).getTime() < Date.now()) {
      return NextResponse.json({ error: "The submission deadline has passed." }, { status: 403 });
    }

    const { data: existing, error: existingError } = await db
      .from("assignment_submissions")
      .select("id,status")
      .eq("assignment_id", assignmentId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (existingError) throw existingError;
    if (existing?.status === "graded") {
      return NextResponse.json({ error: "This homework has already been graded." }, { status: 409 });
    }

    const { data: questions, error: questionError } = await db
      .from("assignment_questions")
      .select("id,question_type,marks,assignment_id")
      .eq("assignment_id", assignmentId);

    if (questionError) throw questionError;

    const questionIds = (questions || []).map((question) => question.id);
    if (submittedAnswers.length !== questionIds.length) {
      return NextResponse.json({ error: "Please answer every question before submitting." }, { status: 400 });
    }

    const answerMap = new Map<string, unknown>();
    for (const item of submittedAnswers) {
      if (!item || typeof item.question_id !== "string" || answerMap.has(item.question_id)) {
        return NextResponse.json({ error: "Invalid or duplicate question answer." }, { status: 400 });
      }
      if (typeof item.answer !== "string" || item.answer.length > 5000) {
        return NextResponse.json({ error: "Each answer must be text and cannot exceed 5,000 characters." }, { status: 400 });
      }
      answerMap.set(item.question_id, item.answer);
    }

    if (questionIds.some((id) => !answerMap.has(id)) || [...answerMap.keys()].some((id) => !questionIds.includes(id))) {
      return NextResponse.json({ error: "The submitted questions do not match this homework." }, { status: 400 });
    }

    const { data: keys, error: keyError } = await db
      .from("assignment_question_keys")
      .select("question_id,marking_mode,correct_answer,accepted_answers")
      .in("question_id", questionIds);

    if (keyError) throw keyError;

    const keyMap = new Map((keys || []).map((item) => [item.question_id, item]));
    if (keyMap.size !== questions?.length) {
      return NextResponse.json({ error: "The teacher has not completed the answer key for every question." }, { status: 409 });
    }

    const evaluated = (questions || []).map((question) => {
      const key = keyMap.get(question.id)!;
      const rawAnswer = answerMap.get(question.id);
      const answer = typeof rawAnswer === "string" ? rawAnswer.trim() : rawAnswer;
      const marks = Number(question.marks);
      let autoScore = 0;
      let isCorrect: boolean | null = null;
      let awaitingReview = false;

      if (key.marking_mode === "automatic") {
        let correct = false;
        if (question.question_type === "multiple_choice" || question.question_type === "true_false") {
          correct = normalizeAnswer(answer) === normalizeAnswer(key.correct_answer);
        } else if (question.question_type === "short_answer") {
          const accepted = Array.isArray(key.accepted_answers) ? key.accepted_answers : [];
          correct = accepted.some((item: unknown) => normalizeAnswer(answer) === normalizeAnswer(item));
        }
        isCorrect = correct;
        autoScore = correct ? marks : 0;
      } else {
        awaitingReview = true;
      }

      return {
        assignment_id: assignmentId,
        question_id: question.id,
        answer: answer ?? null,
        auto_score: autoScore,
        manual_score: null,
        is_correct: isCorrect,
        awaiting_review: awaitingReview,
        feedback: null,
      };
    });

    const autoScore = evaluated.reduce((sum, item) => sum + item.auto_score, 0);
    const pendingReview = evaluated.some((item) => item.awaiting_review);

    let submission: any;
    if (existing) {
      const { data, error } = await db
        .from("assignment_submissions")
        .update({
          answer: "",
          submitted_at: new Date().toISOString(),
          status: "submitted",
          auto_score: autoScore,
          manual_score: 0,
          score: pendingReview ? null : autoScore,
          feedback: null,
          pending_review: pendingReview,
        })
        .eq("id", existing.id)
        .eq("student_id", student.id)
        .select("id")
        .single();
      if (error) throw error;
      submission = data;

      const { error: deleteError } = await db
        .from("assignment_submission_answers")
        .delete()
        .eq("submission_id", submission.id);
      if (deleteError) throw deleteError;
    } else {
      const { data, error } = await db
        .from("assignment_submissions")
        .insert({
          assignment_id: assignmentId,
          student_id: student.id,
          answer: "",
          submitted_at: new Date().toISOString(),
          status: "submitted",
          auto_score: autoScore,
          manual_score: 0,
          score: pendingReview ? null : autoScore,
          pending_review: pendingReview,
        })
        .select("id")
        .single();
      if (error) throw error;
      submission = data;
    }

    const rows = evaluated.map((item) => ({
      ...item,
      submission_id: submission.id,
    }));

    const { error: insertError } = await db
      .from("assignment_submission_answers")
      .insert(rows);
    if (insertError) throw insertError;

    return NextResponse.json({
      success: true,
      submission: { id: submission.id, status: "submitted" },
      message: pendingReview
        ? "Your answers were submitted. Some questions need teacher marking."
        : "Your answers were submitted successfully.",
    });
  } catch (error: any) {
    console.error("Student assignment questions POST error:", error);
    return NextResponse.json(
      { error: error.message || "Could not submit your answers." },
      { status: 500 }
    );
  }
}

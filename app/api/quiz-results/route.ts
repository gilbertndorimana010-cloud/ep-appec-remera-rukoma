import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function database() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

async function getIdentity() {
  const auth = await createServerClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (error || !user) return null;

  const db = database();
  const { data: student } = await db
    .from("students")
    .select("id,full_name,class_name")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  return { user, student };
}

function normalize(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

export async function GET() {
  try {
    const identity = await getIdentity();

    if (!identity) {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }

    if (!identity.student) {
      return NextResponse.json({ results: [] });
    }

    const db = database();
    const { data, error } = await db
      .from("quiz_results")
      .select("*")
      .eq("student_id", identity.student.id)
      .order("submitted_at", { ascending: false });

    if (error) throw error;

    const results = [];

    for (const result of data || []) {
      const { data: quiz } = await db
        .from("quizzes")
        .select("title,lesson_id,assessment_type,scope")
        .eq("id", result.quiz_id)
        .maybeSingle();

      results.push({
        ...result,
        quizId: result.quiz_id,
        lessonId: quiz?.lesson_id || null,
        quizTitle: quiz?.title || "Assessment",
        studentId: identity.student.id,
        studentName: identity.student.full_name,
        score: result.score,
        totalMarks: result.total_marks,
        percentage: result.percentage,
        createdAt: result.submitted_at || result.created_at,
      });
    }

    return NextResponse.json({ results });
  } catch (error: any) {
    console.error("Quiz result GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load results." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const identity = await getIdentity();

    if (!identity) {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }

    if (!identity.student) {
      return NextResponse.json(
        { error: "Only registered learners can submit assessments." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const quizId = String(body.quizId || "");

    if (!quizId) {
      return NextResponse.json({ error: "Assessment ID is required." }, { status: 400 });
    }

    const db = database();

    const { data: quiz, error: quizError } = await db
      .from("quizzes")
      .select("id,title,class_name,status,available_from,available_until,attempt_limit,total_marks")
      .eq("id", quizId)
      .maybeSingle();

    if (quizError) throw quizError;

    if (!quiz || quiz.status !== "published") {
      return NextResponse.json(
        { error: "This assessment is not available." },
        { status: 404 }
      );
    }

    if (quiz.class_name !== identity.student.class_name) {
      return NextResponse.json(
        { error: "This assessment is not assigned to your class." },
        { status: 403 }
      );
    }

    const now = new Date();

    if (quiz.available_from && now < new Date(quiz.available_from)) {
      return NextResponse.json({ error: "This assessment is not open yet." }, { status: 403 });
    }

    if (quiz.available_until && now > new Date(quiz.available_until)) {
      return NextResponse.json({ error: "The assessment closing time has passed." }, { status: 403 });
    }

    const { count, error: countError } = await db
      .from("quiz_results")
      .select("id", { count: "exact", head: true })
      .eq("quiz_id", quizId)
      .eq("student_id", identity.student.id);

    if (countError) throw countError;

    const attemptLimit = Math.max(1, Number(quiz.attempt_limit) || 1);
    const attemptNumber = (count || 0) + 1;

    if (attemptNumber > attemptLimit) {
      return NextResponse.json(
        { error: "You have used all allowed attempts for this assessment." },
        { status: 403 }
      );
    }

    const { data: questions, error: questionError } = await db
      .from("quiz_questions")
      .select("id,question_text,question_type,options,correct_answer,marks,explanation,position")
      .eq("quiz_id", quizId)
      .order("position");

    if (questionError) throw questionError;

    if (!questions?.length) {
      return NextResponse.json({ error: "This assessment has no questions." }, { status: 400 });
    }

    const submitted = body.answers ?? {};
    const savedAnswers: Record<string, unknown> = {};
    const gradedAnswers = [];
    let score = 0;
    let totalMarks = 0;
    let pendingReview = false;

    for (let index = 0; index < questions.length; index++) {
      const question = questions[index];
      const marks = Math.max(0, Number(question.marks) || 1);
      totalMarks += marks;

      let answer: unknown;

      if (Array.isArray(submitted)) {
        const item = submitted[index];
        answer = item && typeof item === "object"
          ? item.answer
          : item;
      } else if (submitted && typeof submitted === "object") {
        answer = submitted[question.id];
      }

      savedAnswers[question.id] = answer ?? null;

      const type = question.question_type;
      let correct = false;
      let awaitingReview = false;

      if (type === "short_answer") {
        awaitingReview = true;
        pendingReview = true;
      } else {
        const expected = question.correct_answer;
        const options = Array.isArray(question.options) ? question.options : [];

        if (typeof expected === "number" || /^\d+$/.test(String(expected ?? ""))) {
          const expectedIndex = Number(expected);
          const selectedIndex = Number(answer);

          correct =
            normalize(answer) !== "" &&
            (
              selectedIndex === expectedIndex ||
              normalize(answer) === normalize(options[expectedIndex])
            );
        } else {
          correct = normalize(answer) !== "" && normalize(answer) === normalize(expected);
        }

        if (correct) score += marks;
      }

      gradedAnswers.push({
        questionId: question.id,
        answer: answer ?? null,
        correct: awaitingReview ? null : correct,
        marksAwarded: awaitingReview ? null : (correct ? marks : 0),
        marksAvailable: marks,
        awaitingReview,
        explanation: question.explanation || "",
      });
    }

    const percentage = totalMarks > 0
      ? Math.round((score / totalMarks) * 100)
      : 0;

    const feedback = pendingReview
      ? "Your objective questions have been marked. Short-answer questions are awaiting teacher review; your final result may change."
      : percentage >= 80
        ? "Excellent work! Keep it up."
        : percentage >= 50
          ? "Good effort. Review the questions you missed."
          : "Keep practising and ask your teacher for help where needed.";

    const { data: result, error: insertError } = await db
      .from("quiz_results")
      .insert({
        quiz_id: quizId,
        student_id: identity.student.id,
        score,
        total_marks: totalMarks,
        percentage,
        answers: {
          submitted: savedAnswers,
          graded: gradedAnswers,
          pendingReview,
        },
        feedback,
        attempt_number: attemptNumber,
        submitted_at: now.toISOString(),
      })
      .select()
      .single();

    if (insertError) throw insertError;

    return NextResponse.json({
      success: true,
      result: {
        ...result,
        quizTitle: quiz.title,
        score,
        totalMarks,
        percentage,
        feedback,
        pendingReview,
      },
    }, { status: 201 });

  } catch (error: any) {
    console.error("Quiz result save error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to save assessment result." },
      { status: 500 }
    );
  }
}

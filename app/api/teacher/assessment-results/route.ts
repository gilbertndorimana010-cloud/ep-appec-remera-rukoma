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

async function getTeacherIdentity() {
  const auth = await createServerClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (error || !user) return null;

  const db = database();
  const isAdmin = user.email === process.env.ADMIN_EMAIL;

  const { data: teacher } = await db
    .from("teachers")
    .select("id,full_name,class_name")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  if (!isAdmin && !teacher) return null;

  let courseIds: string[] = [];

  if (!isAdmin) {
    const { data: assignments, error: assignmentError } = await db
      .from("teacher_classes")
      .select("class_name")
      .eq("teacher_id", teacher!.id);

    if (assignmentError) throw assignmentError;

    const assignedClasses = [...new Set(
      (assignments || []).map((assignment: any) => assignment.class_name)
    )];

    if (assignedClasses.length) {
      const { data: courses, error: courseError } = await db
        .from("courses")
        .select("id")
        .or(`teacher_id.eq.${teacher!.id},teacher_id.is.null`)
        .in("class_name", assignedClasses);

      if (courseError) throw courseError;
      courseIds = (courses || []).map((course: any) => course.id);
    }
  }

  return { user, isAdmin, teacher, courseIds };
}

async function canAccessQuiz(
  db: ReturnType<typeof database>,
  identity: NonNullable<Awaited<ReturnType<typeof getTeacherIdentity>>>,
  quizId: string
) {
  const { data: quiz, error } = await db
    .from("quizzes")
    .select("id,course_id,title,class_name")
    .eq("id", quizId)
    .maybeSingle();

  if (error) throw error;
  if (!quiz) return null;

  if (!identity.isAdmin && !identity.courseIds.includes(quiz.course_id)) {
    return null;
  }

  return quiz;
}

export async function GET() {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "You are not authorized to review assessment results." },
        { status: 403 }
      );
    }

    const db = database();
    let quizQuery = db
      .from("quizzes")
      .select("id,title,class_name,course_id,total_marks")
      .order("created_at", { ascending: false });

    if (!identity.isAdmin) {
      if (!identity.courseIds.length) {
        return NextResponse.json({ results: [] });
      }

      quizQuery = quizQuery.in("course_id", identity.courseIds);
    }

    const { data: quizzes, error: quizError } = await quizQuery;
    if (quizError) throw quizError;

    const quizIds = (quizzes || []).map((quiz: any) => quiz.id);

    if (!quizIds.length) {
      return NextResponse.json({ results: [] });
    }

    const { data: attempts, error: attemptsError } = await db
      .from("quiz_results")
      .select("*")
      .in("quiz_id", quizIds)
      .order("submitted_at", { ascending: false });

    if (attemptsError) throw attemptsError;

    const studentIds = [...new Set(
      (attempts || []).map((attempt: any) => attempt.student_id)
    )];

    const { data: students, error: studentsError } = studentIds.length
      ? await db.from("students")
          .select("id,full_name,class_name")
          .in("id", studentIds)
      : { data: [], error: null };

    if (studentsError) throw studentsError;

    const quizMap = new Map(
      (quizzes || []).map((quiz: any) => [quiz.id, quiz])
    );

    const studentMap = new Map(
      (students || []).map((student: any) => [student.id, student])
    );

    const { data: questions, error: questionsError } = await db
      .from("quiz_questions")
      .select("id,quiz_id,question_text,question_type,options,marks,position")
      .in("quiz_id", quizIds)
      .order("position", { ascending: true });

    if (questionsError) throw questionsError;

    const questionMap = new Map(
      (questions || []).map((question: any) => [question.id, question])
    );

    const results = (attempts || []).map((attempt: any) => {
      const answerData = attempt.answers && typeof attempt.answers === "object"
        ? attempt.answers
        : {};

      return {
        ...attempt,
        answers: {
          ...answerData,
          graded: Array.isArray(answerData.graded)
            ? answerData.graded.map((answer: any) => ({
                ...answer,
                question: questionMap.get(answer.questionId) || null,
              }))
            : [],
        },
        quiz: quizMap.get(attempt.quiz_id) || null,
        student: studentMap.get(attempt.student_id) || null,
      };
    });

    return NextResponse.json({ results });
  } catch (error: any) {
    console.error("Teacher assessment results GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load assessment submissions." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "You are not authorized to mark assessment answers." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const resultId = String(body.resultId || "");
    const questionId = String(body.questionId || "");
    const marksAwarded = Number(body.marksAwarded);
    const teacherFeedback = String(body.feedback || "").trim();

    if (!resultId || !questionId || !Number.isFinite(marksAwarded)) {
      return NextResponse.json(
        { error: "Result, question and valid marks are required." },
        { status: 400 }
      );
    }

    const db = database();

    const { data: result, error: resultError } = await db
      .from("quiz_results")
      .select("*")
      .eq("id", resultId)
      .maybeSingle();

    if (resultError) throw resultError;
    if (!result) {
      return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    }

    const quiz = await canAccessQuiz(db, identity, result.quiz_id);

    if (!quiz) {
      return NextResponse.json(
        { error: "You cannot mark this assessment." },
        { status: 403 }
      );
    }

    const { data: question, error: questionError } = await db
      .from("quiz_questions")
      .select("id,question_type,marks")
      .eq("id", questionId)
      .eq("quiz_id", result.quiz_id)
      .maybeSingle();

    if (questionError) throw questionError;

    if (!question || question.question_type !== "short_answer") {
      return NextResponse.json(
        { error: "Only short-answer questions can be manually marked." },
        { status: 400 }
      );
    }

    const maximumMarks = Math.max(0, Number(question.marks) || 0);

    if (marksAwarded < 0 || marksAwarded > maximumMarks) {
      return NextResponse.json(
        { error: `Marks must be between 0 and ${maximumMarks}.` },
        { status: 400 }
      );
    }

    const answerData = result.answers && typeof result.answers === "object"
      ? result.answers
      : {};

    const graded = Array.isArray(answerData.graded)
      ? [...answerData.graded]
      : [];

    const answerIndex = graded.findIndex(
      (item: any) => item.questionId === questionId
    );

    if (answerIndex < 0 || !graded[answerIndex].awaitingReview) {
      return NextResponse.json(
        { error: "This answer is not awaiting review." },
        { status: 400 }
      );
    }

    graded[answerIndex] = {
      ...graded[answerIndex],
      correct: marksAwarded === maximumMarks,
      marksAwarded,
      awaitingReview: false,
      teacherFeedback,
    };

    const pendingReview = graded.some(
      (item: any) => item.awaitingReview
    );

    const score = graded.reduce(
      (sum: number, item: any) =>
        sum + (Number(item.marksAwarded) || 0),
      0
    );

    const totalMarks = Number(result.total_marks) || 0;
    const percentage = totalMarks > 0
      ? Math.round((score / totalMarks) * 100)
      : 0;

    const feedback = pendingReview
      ? "Some short-answer questions are still awaiting teacher review."
      : percentage >= 80
        ? "Excellent work! Your assessment has been fully reviewed."
        : percentage >= 50
          ? "Good effort. Review your teacher's feedback and keep practising."
          : "Keep practising and review your teacher's feedback.";

    const { data: updated, error: updateError } = await db
      .from("quiz_results")
      .update({
        score,
        percentage,
        answers: {
          ...answerData,
          graded,
          pendingReview,
        },
        feedback,
      })
      .eq("id", resultId)
      .select()
      .single();

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      result: updated,
      pendingReview,
      score,
      totalMarks,
      percentage,
      feedback,
    });
  } catch (error: any) {
    console.error("Teacher assessment marking error:", error);
    return NextResponse.json(
      { error: error.message || "Could not save teacher marks." },
      { status: 500 }
    );
  }
}




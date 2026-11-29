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

async function identity() {
  const auth = await createServerClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return null;

  const db = database();
  const isAdmin = user.email === process.env.ADMIN_EMAIL;

  const { data: student } = await db.from("students")
    .select("id,full_name,class_name")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  const { data: teacher } = await db.from("teachers")
    .select("id,full_name,class_name")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  return { user, student, teacher, isAdmin };
}

export async function GET() {
  try {
    const who = await identity();
    if (!who) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

    const db = database();
    let query = db.from("quizzes").select(
      "id,lesson_id,course_id,class_name,title,instructions,time_limit_minutes,total_marks,assessment_type,scope,status,available_from,available_until,attempt_limit,created_at"
    ).order("created_at", { ascending: false });

    if (who.student && !who.isAdmin) {
      query = query.eq("class_name", who.student.class_name).eq("status", "published");
    } else if (who.teacher && !who.isAdmin) {
      const { data: assignments, error: assignmentError } = await db
        .from("teacher_classes")
        .select("class_name")
        .eq("teacher_id", who.teacher.id);

      if (assignmentError) throw assignmentError;

      const classNames = [...new Set((assignments || []).map((item: any) => item.class_name))];
      if (!classNames.length) return NextResponse.json({ quizzes: [] });

      const { data: subjectAssignments, error: subjectError } = await db
        .from("teacher_subject_assignments")
        .select("class_subject_id")
        .eq("teacher_id", who.teacher.id);

      if (subjectError) throw subjectError;

      const subjectIds = [...new Set((subjectAssignments || []).map((item: any) => item.class_subject_id))];

      if (!subjectIds.length) return NextResponse.json({ quizzes: [] });

      const { data: courses, error: courseError } = await db.from("courses")
        .select("id")
        .eq("teacher_id", who.teacher.id)
        .in("class_name", classNames)
        .in("class_subject_id", subjectIds);

      if (courseError) throw courseError;

      const ids = (courses || []).map((c: any) => c.id);
      if (!ids.length) return NextResponse.json({ quizzes: [] });
      query = query.in("course_id", ids);
    } else if (!who.isAdmin) {
      return NextResponse.json({ error: "Not authorized." }, { status: 403 });
    }

    const { data: quizzes, error } = await query;
    if (error) throw error;

    const results = [];
    for (const quiz of quizzes || []) {
      const { data: questions, error: questionError } = await db
        .from("quiz_questions")
        .select("id,question_text,question_type,options,marks,explanation,position,correct_answer")
        .eq("quiz_id", quiz.id).order("position");

      if (questionError) throw questionError;

      const safeQuestions = (questions || []).map((q: any) => {
        if (who.student && !who.isAdmin) {
          const { correct_answer, ...safe } = q;
          return safe;
        }
        return q;
      });

      const { data: lessonLinks } = await db.from("quiz_lessons")
        .select("lesson_id,position,lessons(id,title,lesson_number)")
        .eq("quiz_id", quiz.id).order("position");

      results.push({ ...quiz, questions: safeQuestions, lessons: lessonLinks || [] });
    }

    return NextResponse.json({ quizzes: results });
  } catch (error: any) {
    console.error("Quiz GET error:", error);
    return NextResponse.json({ error: error.message || "Could not load assessments." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let createdQuizId: string | null = null;

  try {
    const who = await identity();
    if (!who) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    if (!who.isAdmin && !who.teacher) {
      return NextResponse.json({ error: "Only authorized teachers can create assessments." }, { status: 403 });
    }

    const body = await request.json();
    const title = String(body.title || "").trim();
    const courseId = String(body.courseId || "");
    const scope = ["single", "multiple", "course"].includes(body.scope) ? body.scope : "single";
    if (!title || !courseId) {
      return NextResponse.json({ error: "Assessment title and course are required." }, { status: 400 });
    }

    const db = database();
    const { data: course, error: courseError } = await db.from("courses")
      .select("id,title,class_name,teacher_id,class_subject_id").eq("id", courseId).single();
    if (courseError || !course) {
      return NextResponse.json({ error: "Selected course was not found." }, { status: 404 });
    }

    if (who.teacher && !who.isAdmin) {
      const { data: assignments, error: assignmentError } = await db
        .from("teacher_classes")
        .select("class_name")
        .eq("teacher_id", who.teacher.id);

      if (assignmentError) throw assignmentError;

      const { data: subjectAssignments, error: subjectError } = await db
        .from("teacher_subject_assignments")
        .select("class_subject_id")
        .eq("teacher_id", who.teacher.id);

      if (subjectError) throw subjectError;

      const assignedClasses = (assignments || []).map((item: any) => item.class_name);
      const assignedSubjectIds = (subjectAssignments || []).map((item: any) => item.class_subject_id);

      const classIsAssigned = assignedClasses.includes(course.class_name);
      const subjectIsAssigned = Boolean(course.class_subject_id) &&
        assignedSubjectIds.includes(course.class_subject_id);
      const courseIsOwned = course.teacher_id === who.teacher.id;

      if (!classIsAssigned || !subjectIsAssigned || !courseIsOwned) {
        return NextResponse.json({ error: "You are not authorized to create assessments for this course." }, { status: 403 });
      }

      const { data: classSubject, error: classSubjectError } = await db
        .from("class_subjects")
        .select("id,class_name,is_active")
        .eq("id", course.class_subject_id)
        .eq("is_active", true)
        .maybeSingle();

      if (classSubjectError) throw classSubjectError;

      if (!classSubject || classSubject.class_name !== course.class_name) {
        return NextResponse.json({ error: "The course subject assignment is invalid." }, { status: 403 });
      }
    }

    const rawLessonIds: unknown[] = Array.isArray(body.lessonIds) ? body.lessonIds : [];
    let lessonIds: string[] = [...new Set<string>(rawLessonIds.map((value: unknown) => String(value)))];

    if (scope === "course") {
      const { data: lessons, error } = await db.from("lessons")
        .select("id").eq("course_id", courseId);
      if (error) throw error;
      lessonIds = (lessons || []).map((lesson: any) => lesson.id);
    }

    if (!lessonIds.length) {
      return NextResponse.json({ error: "Select at least one lesson." }, { status: 400 });
    }

    const { data: validLessons, error: lessonError } = await db.from("lessons")
      .select("id").eq("course_id", courseId).in("id", lessonIds);
    if (lessonError) throw lessonError;
    if (!validLessons || validLessons.length !== lessonIds.length) {
      return NextResponse.json({ error: "One or more selected lessons do not belong to this course." }, { status: 400 });
    }

    const questions: any[] = Array.isArray(body.questions) ? body.questions : [];
    if (!questions.length) {
      return NextResponse.json({ error: "Add at least one question." }, { status: 400 });
    }

    const questionRows: { question_text: string; question_type: string; options: any[]; correct_answer: any; marks: number; explanation: string; position: number }[] = questions.map((q: any, index: number) => ({
      question_text: String(q.question || q.question_text || "").trim(),
      question_type: ["multiple_choice", "true_false", "short_answer"].includes(q.type || q.question_type)
        ? (q.type || q.question_type) : "multiple_choice",
      options: Array.isArray(q.options) ? q.options : [],
      correct_answer: q.correctAnswer ?? q.correct_answer ?? null,
      marks: Math.max(0, Number(q.marks) || 1),
      explanation: String(q.explanation || ""),
      position: index
    }));

    if (questionRows.some(q => !q.question_text)) {
      return NextResponse.json({ error: "Every question must have text." }, { status: 400 });
    }

    const totalMarks = questionRows.reduce((sum, q) => sum + q.marks, 0);
    const { data: quiz, error: quizError } = await db.from("quizzes").insert({
      lesson_id: lessonIds[0],
      course_id: courseId,
      class_name: course.class_name,
      title,
      instructions: String(body.instructions || ""),
      time_limit_minutes: Math.max(0, Number(body.timeLimit) || 0),
      total_marks: totalMarks,
      assessment_type: String(body.assessmentType || "quiz"),
      scope,
      status: body.status === "published" ? "published" : "draft",
      attempt_limit: Math.max(1, Number(body.attemptLimit) || 1),
      created_by: who.user.id
    }).select().single();

    if (quizError) throw quizError;
    createdQuizId = quiz.id;

    const links = lessonIds.map((lesson_id, position) => ({
      quiz_id: quiz.id, lesson_id, position
    }));
    const { error: linkError } = await db.from("quiz_lessons").insert(links);
    if (linkError) throw linkError;

    const rows = questionRows.map(q => ({ ...q, quiz_id: quiz.id }));
    const { error: questionsError } = await db.from("quiz_questions").insert(rows);
    if (questionsError) throw questionsError;

    return NextResponse.json({ success: true, quiz }, { status: 201 });
  } catch (error: any) {
    if (createdQuizId) {
      await database().from("quizzes").delete().eq("id", createdQuizId);
    }
    console.error("Quiz POST error:", error);
    return NextResponse.json({ error: error.message || "Could not save assessment." }, { status: 500 });
  }
}




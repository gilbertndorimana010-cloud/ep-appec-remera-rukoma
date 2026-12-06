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
    .select("id,auth_user_id")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  if (teacherError) throw teacherError;
  if (!teacher) return null;

  const [
    { data: classes, error: classError },
    { data: subjects, error: subjectError },
  ] = await Promise.all([
    db.from("teacher_classes").select("class_name").eq("teacher_id", teacher.id),
    db.from("teacher_subject_assignments").select("class_subject_id").eq("teacher_id", teacher.id),
  ]);

  if (classError) throw classError;
  if (subjectError) throw subjectError;

  return {
    db,
    teacher,
    classNames: [...new Set((classes || []).map((item: any) => item.class_name))],
    subjectIds: [...new Set((subjects || []).map((item: any) => item.class_subject_id))],
  };
}

async function getAuthorizedAssignment(identity: NonNullable<Awaited<ReturnType<typeof getTeacherIdentity>>>, assignmentId: string) {
  const { data: assignment, error } = await identity.db
    .from("assignments")
    .select("id,teacher_id,class_subject_id")
    .eq("id", assignmentId)
    .eq("teacher_id", identity.teacher.id)
    .maybeSingle();

  if (error) throw error;
  if (!assignment || !assignment.class_subject_id) return null;

  if (!identity.subjectIds.includes(assignment.class_subject_id)) return null;

  const { data: subject, error: subjectError } = await identity.db
    .from("class_subjects")
    .select("id,class_name,max_marks,is_active")
    .eq("id", assignment.class_subject_id)
    .maybeSingle();

  if (subjectError) throw subjectError;

  if (
    !subject ||
    !subject.is_active ||
    !identity.classNames.includes(subject.class_name)
  ) {
    return null;
  }

  return { assignment, subject };
}

function validQuestion(body: any) {
  const questionText = String(body.question_text || "").trim();
  const questionType = String(body.question_type || "");
  const markingMode = String(body.marking_mode || "");
  const marks = Number(body.marks);
  const explanation = String(body.explanation || "").trim();
  const position = Number(body.position ?? 0);

  const allowedTypes = [
    "multiple_choice",
    "true_false",
    "short_answer",
    "written_response",
  ];

  if (!questionText || questionText.length > 5000) {
    return { error: "Question text is required and must not exceed 5,000 characters." };
  }

  if (!allowedTypes.includes(questionType)) {
    return { error: "Invalid question type." };
  }

  if (!["automatic", "manual"].includes(markingMode)) {
    return { error: "Choose automatic or manual marking." };
  }

  if (
    (questionType === "multiple_choice" || questionType === "true_false") &&
    markingMode !== "automatic"
  ) {
    return { error: "Multiple-choice and true/false questions must be automatically marked." };
  }

  if (
    questionType === "written_response" &&
    markingMode !== "manual"
  ) {
    return { error: "Written responses must be marked by the teacher." };
  }

  if (!Number.isFinite(marks) || marks <= 0 || marks > 1000) {
    return { error: "Question marks must be greater than zero." };
  }

  if (!Number.isInteger(position) || position < 0 || position > 10000) {
    return { error: "Invalid question position." };
  }

  if (explanation.length > 3000) {
    return { error: "Explanation must not exceed 3,000 characters." };
  }

  let options: string[] = [];

  if (questionType === "multiple_choice") {
    if (!Array.isArray(body.options)) {
      return { error: "Multiple-choice questions need answer options." };
    }

    options = body.options.map((item: unknown) => String(item).trim());

    if (
      options.length < 2 ||
      options.length > 8 ||
      options.some((item) => !item || item.length > 500) ||
      new Set(options).size !== options.length
    ) {
      return { error: "Provide 2 to 8 different, non-empty answer options." };
    }

    if (
      typeof body.correct_answer !== "string" ||
      !options.includes(body.correct_answer)
    ) {
      return { error: "The correct answer must match one of the options." };
    }
  }

  if (
    questionType === "true_false" &&
    typeof body.correct_answer !== "boolean"
  ) {
    return { error: "The correct answer for true/false must be true or false." };
  }

  let acceptedAnswers: string[] = [];

  if (questionType === "short_answer" && markingMode === "automatic") {
    if (!Array.isArray(body.accepted_answers)) {
      return { error: "Provide at least one accepted answer for automatic marking." };
    }

    acceptedAnswers = body.accepted_answers
      .map((item: unknown) => String(item).trim())
      .filter((item: string) => item.length > 0);

    if (
      acceptedAnswers.length < 1 ||
      acceptedAnswers.length > 30 ||
      acceptedAnswers.some((item) => item.length > 500)
    ) {
      return { error: "Provide 1 to 30 accepted answers, each no longer than 500 characters." };
    }
  }

  return {
    value: {
      question_text: questionText,
      question_type: questionType,
      marking_mode: markingMode,
      marks,
      position,
      options,
      correct_answer:
        markingMode === "automatic" && questionType !== "short_answer"
          ? body.correct_answer
          : null,
      accepted_answers: acceptedAnswers,
      explanation: explanation || null,
    },
  };
}

export async function GET(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    }

    const assignmentId = new URL(request.url).searchParams.get("assignment_id")?.trim();

    if (!assignmentId) {
      return NextResponse.json({ error: "Assignment ID is required." }, { status: 400 });
    }

    const authorized = await getAuthorizedAssignment(identity, assignmentId);

    if (!authorized) {
      return NextResponse.json({ error: "Homework not found or access denied." }, { status: 404 });
    }

    const { data: questions, error } = await identity.db
      .from("assignment_questions")
      .select("id,assignment_id,question_text,question_type,options,marks,position,created_at")
      .eq("assignment_id", assignmentId)
      .order("position")
      .order("created_at");

    if (error) throw error;

    const questionIds = (questions || []).map((item: any) => item.id);
    let keys: any[] = [];

    if (questionIds.length) {
      const { data, error: keyError } = await identity.db
        .from("assignment_question_keys")
        .select("question_id,marking_mode,correct_answer,accepted_answers,explanation")
        .in("question_id", questionIds);

      if (keyError) throw keyError;
      keys = data || [];
    }

    const keyByQuestion = new Map(keys.map((item) => [item.question_id, item]));

    return NextResponse.json({
      questions: (questions || []).map((question: any) => ({
        ...question,
        marking: keyByQuestion.get(question.id) || null,
      })),
      max_marks: authorized.subject.max_marks,
    });
  } catch (error: any) {
    console.error("Teacher assignment questions GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load homework questions." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    }

    const body = await request.json();
    const assignmentId = String(body.assignment_id || "").trim();

    if (!assignmentId) {
      return NextResponse.json({ error: "Assignment ID is required." }, { status: 400 });
    }

    const authorized = await getAuthorizedAssignment(identity, assignmentId);

    if (!authorized) {
      return NextResponse.json({ error: "Homework not found or access denied." }, { status: 404 });
    }

    const validated = validQuestion(body);

    if ("error" in validated) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const { data: question, error: questionError } = await identity.db
      .from("assignment_questions")
      .insert({
        assignment_id: assignmentId,
        question_text: validated.value.question_text,
        question_type: validated.value.question_type,
        options: validated.value.options,
        marks: validated.value.marks,
        position: validated.value.position,
      })
      .select("id,assignment_id,question_text,question_type,options,marks,position,created_at")
      .single();

    if (questionError) throw questionError;

    const { data: marking, error: markingError } = await identity.db
      .from("assignment_question_keys")
      .insert({
        question_id: question.id,
        marking_mode: validated.value.marking_mode,
        correct_answer: validated.value.correct_answer,
        accepted_answers: validated.value.accepted_answers,
        explanation: validated.value.explanation,
      })
      .select("question_id,marking_mode,correct_answer,accepted_answers,explanation")
      .single();

    if (markingError) {
      await identity.db
        .from("assignment_questions")
        .delete()
        .eq("id", question.id)
        .eq("assignment_id", assignmentId);

      throw markingError;
    }

    return NextResponse.json(
      { success: true, question: { ...question, marking } },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Teacher assignment questions POST error:", error);
    return NextResponse.json(
      { error: error.message || "Could not save the question." },
      { status: 500 }
    );
  }
}

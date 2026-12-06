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

async function getStudentIdentity() {
  const auth = await createServerClient();
  const { data: { user }, error } = await auth.auth.getUser();

  if (error || !user) return null;

  const db = database();

  // Student account IDs match their Supabase Auth user IDs.
  const { data: student, error: studentError } = await db
    .from("students")
    .select("id,full_name,class_name")
    .eq("id", user.id)
    .maybeSingle();

  if (studentError) throw studentError;
  if (!student || !student.class_name) return null;

  return { db, student };
}

async function assignmentBelongsToClass(
  db: ReturnType<typeof database>,
  assignment: { class_subject_id: string | null; course_id: string | null },
  className: string
) {
  if (assignment.class_subject_id) {
    const { data, error } = await db
      .from("class_subjects")
      .select("id")
      .eq("id", assignment.class_subject_id)
      .eq("class_name", className)
      .eq("is_active", true)
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
  }

  if (assignment.course_id) {
    const { data, error } = await db
      .from("courses")
      .select("id")
      .eq("id", assignment.course_id)
      .eq("class_name", className)
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
  }

  return false;
}

export async function GET() {
  try {
    const identity = await getStudentIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "Student account or class assignment not found." },
        { status: 403 }
      );
    }

    const { db, student } = identity;

    const [{ data: subjects, error: subjectError }, { data: courses, error: courseError }] =
      await Promise.all([
        db.from("class_subjects")
          .select("id,class_name,subject_name")
          .eq("class_name", student.class_name)
          .eq("is_active", true),
        db.from("courses")
          .select("id,title,class_name")
          .eq("class_name", student.class_name),
      ]);

    if (subjectError) throw subjectError;
    if (courseError) throw courseError;

    const subjectIds = (subjects || []).map((item) => item.id);
    const courseIds = (courses || []).map((item) => item.id);

    const queries = [];

    if (subjectIds.length) {
      queries.push(
        db.from("assignments")
          .select("id,course_id,class_subject_id,teacher_id,title,description,instructions,due_date,attachment_path,attachment_name,attachment_type,attachment_size,created_at,results_released")
          .in("class_subject_id", subjectIds)
          .order("created_at", { ascending: false })
      );
    }

    if (courseIds.length) {
      queries.push(
        db.from("assignments")
          .select("id,course_id,class_subject_id,teacher_id,title,description,instructions,due_date,attachment_path,attachment_name,attachment_type,attachment_size,created_at,results_released")
          .in("course_id", courseIds)
          .order("created_at", { ascending: false })
      );
    }

    const results = await Promise.all(queries);
    const found = new Map<string, any>();

    for (const result of results) {
      if (result.error) throw result.error;

      for (const item of result.data || []) {
        found.set(item.id, item);
      }
    }

    const subjectSet = new Set(subjectIds);
    const courseSet = new Set(courseIds);

    const assignments = [...found.values()].filter((item) =>
      item.class_subject_id
        ? subjectSet.has(item.class_subject_id)
        : Boolean(item.course_id && courseSet.has(item.course_id))
    );

    if (!assignments.length) {
      return NextResponse.json({
        student: { full_name: student.full_name, class_name: student.class_name },
        assignments: [],
      });
    }

    const assignmentIds = assignments.map((item) => item.id);

    const { data: submissions, error: submissionError } = await db
      .from("assignment_submissions")
      .select("id,assignment_id,answer,submitted_at,score,feedback,status,attachment_path,attachment_name,attachment_type,attachment_size")
      .eq("student_id", student.id)
      .in("assignment_id", assignmentIds);

    if (submissionError) throw submissionError;

    const releaseMap = new Map(assignments.map((item) => [item.id, item.results_released === true]));

    const submissionMap = new Map(
      (submissions || []).map((item) => [
        item.assignment_id,
        releaseMap.get(item.assignment_id)
          ? item
          : { ...item, score: null, feedback: null },
      ])
    );

    const subjectMap = new Map(
      (subjects || []).map((item) => [item.id, item.subject_name])
    );

    const courseMap = new Map(
      (courses || []).map((item) => [item.id, item.title])
    );

    return NextResponse.json({
      student: {
        full_name: student.full_name,
        class_name: student.class_name,
      },
      assignments: assignments.map((item) => ({
        ...item,
        subject_name: item.class_subject_id
          ? subjectMap.get(item.class_subject_id) || "Class subject"
          : courseMap.get(item.course_id) || "Course",
        submission: submissionMap.get(item.id) || null,
      })),
    });
  } catch (error: any) {
    console.error("Student assignments GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load student homework." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const identity = await getStudentIdentity();

    if (!identity) {
      return NextResponse.json(
        { error: "Student account or class assignment not found." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const assignmentId = String(body.assignment_id || "").trim();
    const answer = String(body.answer || "").trim();

    const attachmentPath = String(body.attachment_path || "").trim();
    const attachmentName = String(body.attachment_name || "").trim();
    const attachmentType = String(body.attachment_type || "").trim().toLowerCase();
    const attachmentSize = Number(body.attachment_size || 0);

    if (!assignmentId || (!answer && !attachmentPath)) {
      return NextResponse.json(
        { error: "Please provide a written answer or attach a file." },
        { status: 400 }
      );
    }

    if (answer.length > 20000) {
      return NextResponse.json(
        { error: "Your answer is too long. Please shorten it." },
        { status: 400 }
      );
    }

    const { db, student } = identity;

    const { data: assignment, error: assignmentError } = await db
      .from("assignments")
      .select("id,class_subject_id,course_id,due_date,results_released")
      .eq("id", assignmentId)
      .maybeSingle();

    if (assignmentError) throw assignmentError;

    if (!assignment) {
      return NextResponse.json(
        { error: "Homework not found." },
        { status: 404 }
      );
    }

    const allowed = await assignmentBelongsToClass(
      db,
      assignment,
      student.class_name
    );

    if (!allowed) {
      return NextResponse.json(
        { error: "You cannot submit work for another class." },
        { status: 403 }
      );
    }

    const deadlinePassed =
      Boolean(assignment.due_date) &&
      new Date(assignment.due_date).getTime() < Date.now();

    const { data: existing, error: existingError } = await db
      .from("assignment_submissions")
      .select("id,status,attachment_path,attachment_name,attachment_type,attachment_size")
      .eq("assignment_id", assignmentId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (existingError) throw existingError;

    if (existing?.status === "graded") {
      return NextResponse.json(
        { error: "This homework has already been graded and cannot be changed." },
        { status: 409 }
      );
    }

    if (deadlinePassed && existing?.status !== "returned") {
      return NextResponse.json(
        { error: "The submission deadline has passed." },
        { status: 403 }
      );
    }

    const updateValues: Record<string, any> = {
      answer,
      submitted_at: new Date().toISOString(),
      status: "submitted",
    };

    if (attachmentPath) {
      const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain",
        "image/jpeg",
        "image/png",
      ];

      const expectedPrefix =
        `assignments/${assignmentId}/students/${student.id}/`;

      if (
        !attachmentPath.startsWith(expectedPrefix) ||
        attachmentPath.includes("..") ||
        attachmentPath.includes("\\") ||
        attachmentPath.includes("?") ||
        attachmentPath.includes("#") ||
        attachmentPath.length > 1024
      ) {
        return NextResponse.json(
          { error: "The attachment path is invalid." },
          { status: 400 }
        );
      }

      if (
        !attachmentName ||
        attachmentName.length > 180 ||
        !allowedTypes.includes(attachmentType) ||
        !Number.isInteger(attachmentSize) ||
        attachmentSize < 1 ||
        attachmentSize > 25 * 1024 * 1024
      ) {
        return NextResponse.json(
          { error: "The attachment details or file size are invalid." },
          { status: 400 }
        );
      }

      const lastSlash = attachmentPath.lastIndexOf("/");
      const folder = attachmentPath.slice(0, lastSlash);
      const fileName = attachmentPath.slice(lastSlash + 1);

      const { data: storedFiles, error: storedFileError } = await db.storage
        .from("assignment-files")
        .list(folder, { search: fileName, limit: 100 });

      if (storedFileError) throw storedFileError;

      const storedFile = storedFiles?.find((file) => file.name === fileName);

      if (!storedFile) {
        return NextResponse.json(
          { error: "The uploaded file could not be verified. Please upload it again." },
          { status: 400 }
        );
      }

      const metadata = (storedFile.metadata ?? {}) as Record<string, unknown>;
      const storedSize = Number(metadata["size"] || 0);
      const storedType = String(metadata["mimetype"] || "").toLowerCase();

      if (
        (storedSize > 0 && storedSize !== attachmentSize) ||
        (storedType && storedType !== attachmentType)
      ) {
        return NextResponse.json(
          { error: "The uploaded file details do not match the stored file." },
          { status: 400 }
        );
      }

      updateValues.attachment_path = attachmentPath;
      updateValues.attachment_name = attachmentName;
      updateValues.attachment_type = attachmentType;
      updateValues.attachment_size = attachmentSize;
    }

    if (existing?.status === "returned") {
      updateValues.score = null;
      updateValues.feedback = null;
    }

    let result;

    if (existing) {
      result = await db
        .from("assignment_submissions")
        .update(updateValues)
        .eq("id", existing.id)
        .eq("student_id", student.id)
        .select("id,assignment_id,answer,submitted_at,score,feedback,status,attachment_path,attachment_name,attachment_type,attachment_size")
        .single();
    } else {
      result = await db
        .from("assignment_submissions")
        .insert({
          assignment_id: assignmentId,
          student_id: student.id,
          ...updateValues,
        })
        .select("id,assignment_id,answer,submitted_at,score,feedback,status,attachment_path,attachment_name,attachment_type,attachment_size")
        .single();
    }

    if (result.error) throw result.error;

    return NextResponse.json({
      success: true,
      submission: assignment.results_released === true
        ? result.data
        : { ...result.data, score: null, feedback: null },
    });
  } catch (error: any) {
    console.error("Student assignment submission error:", error);
    return NextResponse.json(
      { error: error.message || "Could not submit your homework." },
      { status: 500 }
    );
  }
}

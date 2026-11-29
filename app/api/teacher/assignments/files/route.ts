import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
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
]);

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase server configuration is missing.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function safeFilename(value: string) {
  return value
    .replace(/[\/\\]/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120) || "attachment";
}

export async function POST(request: Request) {
  try {
    const auth = await createServerClient();
    const { data: { user }, error: authError } = await auth.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Please sign in as a teacher." }, { status: 401 });
    }

    const db = database();
    const { data: teacher, error: teacherError } = await db
      .from("teachers")
      .select("id")
      .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
      .maybeSingle();

    if (teacherError) throw teacherError;
    if (!teacher) {
      return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    }

    const body = await request.json();
    const assignmentId = String(body.assignment_id || "").trim();
    const fileName = String(body.file_name || "").trim();
    const fileType = String(body.file_type || "").trim().toLowerCase();
    const fileSize = Number(body.file_size);

    if (!assignmentId || !fileName || !fileType || !Number.isInteger(fileSize)) {
      return NextResponse.json({ error: "Assignment and valid file details are required." }, { status: 400 });
    }

    if (fileSize < 1 || fileSize > MAX_FILE_SIZE || !ALLOWED_TYPES.has(fileType)) {
      return NextResponse.json({ error: "File must be an allowed document or image up to 25 MB." }, { status: 400 });
    }

    const { data: assignment, error: assignmentError } = await db
      .from("assignments")
      .select("id,teacher_id,class_subject_id")
      .eq("id", assignmentId)
      .eq("teacher_id", teacher.id)
      .maybeSingle();

    if (assignmentError) throw assignmentError;
    if (!assignment || !assignment.class_subject_id) {
      return NextResponse.json({ error: "Homework not found or access denied." }, { status: 404 });
    }

    const [
      { data: subject, error: subjectError },
      { data: classAssignment, error: classError },
    ] = await Promise.all([
      db.from("teacher_subject_assignments")
        .select("class_subject_id")
        .eq("teacher_id", teacher.id)
        .eq("class_subject_id", assignment.class_subject_id)
        .maybeSingle(),
      db.from("class_subjects")
        .select("class_name")
        .eq("id", assignment.class_subject_id)
        .maybeSingle(),
    ]);

    if (subjectError) throw subjectError;
    if (classError) throw classError;

    if (!subject || !classAssignment) {
      return NextResponse.json({ error: "You are not assigned to this class and subject." }, { status: 403 });
    }

    const { data: teacherClass, error: teacherClassError } = await db
      .from("teacher_classes")
      .select("class_name")
      .eq("teacher_id", teacher.id)
      .eq("class_name", classAssignment.class_name)
      .maybeSingle();

    if (teacherClassError) throw teacherClassError;
    if (!teacherClass) {
      return NextResponse.json({ error: "You are not assigned to this class." }, { status: 403 });
    }

    const path = `assignments/${assignmentId}/teachers/${teacher.id}/${randomUUID()}-${safeFilename(fileName)}`;
    const { data: signed, error: signedError } = await db.storage
      .from("assignment-files")
      .createSignedUploadUrl(path, { upsert: false });

    if (signedError) throw signedError;

    return NextResponse.json({
      success: true,
      path,
      token: signed.token,
      file_name: safeFilename(fileName),
      file_type: fileType,
      file_size: fileSize,
    });
  } catch (error: any) {
    console.error("Teacher assignment file upload error:", error);
    return NextResponse.json(
      { error: error.message || "Could not prepare the file upload." },
      { status: 500 }
    );
  }
}

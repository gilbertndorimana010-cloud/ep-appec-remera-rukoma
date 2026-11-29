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

  if (!url || !key) {
    throw new Error("Supabase server configuration is missing.");
  }

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function safeFilename(value: string) {
  return value
    .replace(/[/\\]/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-120) || "homework-file";
}

export async function POST(request: Request) {
  try {
    const auth = await createServerClient();
    const { data: { user }, error: authError } = await auth.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in as a student." },
        { status: 401 }
      );
    }

    const db = database();

    const { data: student, error: studentError } = await db
      .from("students")
      .select("id,class_name")
      .eq("id", user.id)
      .maybeSingle();

    if (studentError) throw studentError;

    if (!student || !student.class_name) {
      return NextResponse.json(
        { error: "Student account or class assignment not found." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const assignmentId = String(body.assignment_id || "").trim();
    const fileName = String(body.file_name || "").trim();
    const fileType = String(body.file_type || "").trim().toLowerCase();
    const fileSize = Number(body.file_size);

    if (!assignmentId || !fileName || !fileType || !Number.isFinite(fileSize)) {
      return NextResponse.json(
        { error: "Homework and valid file details are required." },
        { status: 400 }
      );
    }

    if (fileSize <= 0 || fileSize > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "The file must be smaller than or equal to 25 MB." },
        { status: 400 }
      );
    }

    if (!ALLOWED_TYPES.has(fileType)) {
      return NextResponse.json(
        { error: "This file type is not supported." },
        { status: 400 }
      );
    }

    const { data: assignment, error: assignmentError } = await db
      .from("assignments")
      .select("id,class_subject_id,course_id,due_date")
      .eq("id", assignmentId)
      .maybeSingle();

    if (assignmentError) throw assignmentError;

    if (!assignment) {
      return NextResponse.json(
        { error: "Homework not found." },
        { status: 404 }
      );
    }

    let belongsToClass = false;

    if (assignment.class_subject_id) {
      const { data, error } = await db
        .from("class_subjects")
        .select("id")
        .eq("id", assignment.class_subject_id)
        .eq("class_name", student.class_name)
        .eq("is_active", true)
        .maybeSingle();

      if (error) throw error;
      belongsToClass = Boolean(data);
    } else if (assignment.course_id) {
      const { data, error } = await db
        .from("courses")
        .select("id")
        .eq("id", assignment.course_id)
        .eq("class_name", student.class_name)
        .maybeSingle();

      if (error) throw error;
      belongsToClass = Boolean(data);
    }

    if (!belongsToClass) {
      return NextResponse.json(
        { error: "You cannot upload files for another class." },
        { status: 403 }
      );
    }

    const { data: existing, error: existingError } = await db
      .from("assignment_submissions")
      .select("id,status")
      .eq("assignment_id", assignmentId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (existingError) throw existingError;

    if (existing?.status === "graded") {
      return NextResponse.json(
        { error: "This homework has already been graded." },
        { status: 409 }
      );
    }

    const deadlinePassed =
      Boolean(assignment.due_date) &&
      new Date(assignment.due_date).getTime() < Date.now();

    if (deadlinePassed && existing?.status !== "returned") {
      return NextResponse.json(
        { error: "The homework submission deadline has passed." },
        { status: 403 }
      );
    }

    const path =
      `assignments/${assignmentId}/students/${student.id}/` +
      `${randomUUID()}-${safeFilename(fileName)}`;

    const { data: upload, error: uploadError } = await db.storage
      .from("assignment-files")
      .createSignedUploadUrl(path, { upsert: false });

    if (uploadError) throw uploadError;

    return NextResponse.json({
      success: true,
      path: upload.path,
      token: upload.token,
      file_name: fileName,
      file_type: fileType,
      file_size: fileSize,
    });
  } catch (error: any) {
    console.error("Student homework file upload error:", error);

    return NextResponse.json(
      { error: error.message || "Could not prepare the secure file upload." },
      { status: 500 }
    );
  }
}

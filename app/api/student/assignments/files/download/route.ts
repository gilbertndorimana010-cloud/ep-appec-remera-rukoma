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

export async function GET(request: Request) {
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

    const url = new URL(request.url);
    const assignmentId = url.searchParams.get("assignment_id")?.trim();
    const path = url.searchParams.get("path")?.trim();

    if (!assignmentId || !path) {
      return NextResponse.json(
        { error: "Assignment and file path are required." },
        { status: 400 }
      );
    }

    const { data: assignment, error: assignmentError } = await db
      .from("assignments")
      .select("id,class_subject_id,course_id,attachment_path,attachment_name")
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
        { error: "You cannot access files for another class." },
        { status: 403 }
      );
    }

    let authorized = assignment.attachment_path === path;

    if (!authorized) {
      const { data: submission, error: submissionError } = await db
        .from("assignment_submissions")
        .select("id")
        .eq("assignment_id", assignmentId)
        .eq("student_id", student.id)
        .eq("attachment_path", path)
        .maybeSingle();

      if (submissionError) throw submissionError;
      authorized = Boolean(submission);
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "You are not allowed to access this file." },
        { status: 403 }
      );
    }

    const { data: signed, error: signedError } = await db.storage
      .from("assignment-files")
      .createSignedUrl(path, 60);

    if (signedError) throw signedError;

    return NextResponse.json({
      success: true,
      url: signed.signedUrl,
    });
  } catch (error: any) {
    console.error("Student homework file download error:", error);

    return NextResponse.json(
      { error: error.message || "Could not open this file." },
      { status: 500 }
    );
  }
}

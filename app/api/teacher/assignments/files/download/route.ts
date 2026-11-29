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
        { error: "Please sign in as a teacher." },
        { status: 401 }
      );
    }

    const db = database();

    const { data: teacher, error: teacherError } = await db
      .from("teachers")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (teacherError) throw teacherError;

    if (!teacher) {
      return NextResponse.json(
        { error: "Teacher account not found." },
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
      .select("id,class_subject_id,teacher_id,attachment_path")
      .eq("id", assignmentId)
      .eq("teacher_id", teacher.id)
      .maybeSingle();

    if (assignmentError) throw assignmentError;

    if (!assignment || !assignment.class_subject_id) {
      return NextResponse.json(
        { error: "Homework not found or not assigned to you." },
        { status: 404 }
      );
    }

    const { data: teacherAssignment, error: permissionError } = await db
      .from("teacher_subject_assignments")
      .select("class_subject_id")
      .eq("teacher_id", teacher.id)
      .eq("class_subject_id", assignment.class_subject_id)
      .maybeSingle();

    if (permissionError) throw permissionError;

    if (!teacherAssignment) {
      return NextResponse.json(
        { error: "You are not assigned to this subject." },
        { status: 403 }
      );
    }

    const { data: classSubject, error: classSubjectError } = await db
      .from("class_subjects")
      .select("class_name")
      .eq("id", assignment.class_subject_id)
      .maybeSingle();

    if (classSubjectError) throw classSubjectError;

    if (!classSubject) {
      return NextResponse.json(
        { error: "Assigned class subject not found." },
        { status: 404 }
      );
    }

    const { data: teacherClass, error: teacherClassError } = await db
      .from("teacher_classes")
      .select("class_name")
      .eq("teacher_id", teacher.id)
      .eq("class_name", classSubject.class_name)
      .maybeSingle();

    if (teacherClassError) throw teacherClassError;

    if (!teacherClass) {
      return NextResponse.json(
        { error: "You are not assigned to this class." },
        { status: 403 }
      );
    }

    let authorized = assignment.attachment_path === path;

    if (!authorized) {
      const { data: submission, error: submissionError } = await db
        .from("assignment_submissions")
        .select("id,student_id")
        .eq("assignment_id", assignmentId)
        .eq("attachment_path", path)
        .maybeSingle();

      if (submissionError) throw submissionError;

      if (submission) {
        const { data: submissionStudent, error: studentError } = await db
          .from("students")
          .select("id,class_name")
          .eq("id", submission.student_id)
          .maybeSingle();

        if (studentError) throw studentError;

        authorized = Boolean(
          submissionStudent &&
          submissionStudent.class_name === classSubject.class_name
        );
      } else {
        authorized = false;
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "This file does not belong to the assigned homework." },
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
    console.error("Teacher homework file download error:", error);

    return NextResponse.json(
      { error: error.message || "Could not open this file." },
      { status: 500 }
    );
  }
}


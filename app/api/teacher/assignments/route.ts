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
    .select("id,full_name,auth_user_id")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  if (teacherError) throw teacherError;
  if (!teacher) return null;

  const [{ data: classes, error: classError }, { data: assignments, error: assignmentError }] =
    await Promise.all([
      db.from("teacher_classes").select("class_name").eq("teacher_id", teacher.id),
      db.from("teacher_subject_assignments").select("class_subject_id").eq("teacher_id", teacher.id),
    ]);

  if (classError) throw classError;
  if (assignmentError) throw assignmentError;

  return {
    db,
    teacher,
    classNames: [...new Set((classes || []).map((item: any) => item.class_name))],
    subjectIds: [...new Set((assignments || []).map((item: any) => item.class_subject_id))],
  };
}

async function getAllowedSubject(identity: NonNullable<Awaited<ReturnType<typeof getTeacherIdentity>>>, subjectId: string) {
  if (
    !identity.classNames.length ||
    !identity.subjectIds.includes(subjectId)
  ) {
    return null;
  }

  const { data: subject, error } = await identity.db
    .from("class_subjects")
    .select("id,class_name,subject_name,max_marks")
    .eq("id", subjectId)
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw error;

  if (!subject || !identity.classNames.includes(subject.class_name)) {
    return null;
  }

  return subject;
}

function validDueDate(value: unknown): string | null | false {
  if (value === null || value === undefined || value === "") return null;

  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return false;

  return date.toISOString();
}

export async function GET() {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    }

    if (!identity.classNames.length || !identity.subjectIds.length) {
      return NextResponse.json({ assignments: [], subjects: [] });
    }

    const [{ data: subjects, error: subjectError }, { data: assignments, error: assignmentError }] =
      await Promise.all([
        identity.db
          .from("class_subjects")
          .select("id,class_name,subject_name,max_marks")
          .in("id", identity.subjectIds)
          .in("class_name", identity.classNames)
          .eq("is_active", true)
          .order("class_name")
          .order("subject_name"),
        identity.db
          .from("assignments")
          .select("id,course_id,class_subject_id,teacher_id,title,description,instructions,due_date,attachment_path,attachment_name,attachment_type,attachment_size,created_at")
          .eq("teacher_id", identity.teacher.id)
          .order("created_at", { ascending: false }),
      ]);

    if (subjectError) throw subjectError;
    if (assignmentError) throw assignmentError;

    const allowedIds = new Set((subjects || []).map((item: any) => item.id));
    const safeAssignments = (assignments || []).filter(
      (item: any) => allowedIds.has(item.class_subject_id)
    );

    return NextResponse.json({
      assignments: safeAssignments,
      subjects: subjects || [],
    });
  } catch (error: any) {
    console.error("Teacher assignments GET error:", error);
    return NextResponse.json(
      { error: error.message || "Could not load homework." },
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
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const instructions = String(body.instructions || "").trim();
    const classSubjectId = String(body.class_subject_id || "").trim();
    const dueDate = validDueDate(body.due_date);

    if (!title || !instructions || !classSubjectId) {
      return NextResponse.json(
        { error: "Title, instructions, class and subject are required." },
        { status: 400 }
      );
    }

    if (title.length > 200 || description.length > 5000 || instructions.length > 15000) {
      return NextResponse.json({ error: "Some assignment text is too long." }, { status: 400 });
    }

    if (dueDate === false) {
      return NextResponse.json({ error: "Please provide a valid due date." }, { status: 400 });
    }

    const subject = await getAllowedSubject(identity, classSubjectId);

    if (!subject) {
      return NextResponse.json(
        { error: "You are not assigned to this class and subject." },
        { status: 403 }
      );
    }

    const { data: assignment, error } = await identity.db
      .from("assignments")
      .insert({
        title,
        description: description || null,
        instructions,
        due_date: dueDate,
        teacher_id: identity.teacher.id,
        class_subject_id: subject.id,
      })
      .select("id,title,description,instructions,due_date,class_subject_id,teacher_id,attachment_path,attachment_name,attachment_type,attachment_size,created_at")
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, assignment }, { status: 201 });
  } catch (error: any) {
    console.error("Teacher assignments POST error:", error);
    return NextResponse.json(
      { error: error.message || "Could not create homework." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    }

    const body = await request.json();
    const id = String(body.id || "").trim();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const instructions = String(body.instructions || "").trim();
    const classSubjectId = String(body.class_subject_id || "").trim();
    const dueDate = validDueDate(body.due_date);

    if (!id || !title || !instructions || !classSubjectId) {
      return NextResponse.json(
        { error: "Assignment ID, title, instructions, class and subject are required." },
        { status: 400 }
      );
    }

    if (title.length > 200 || description.length > 5000 || instructions.length > 15000) {
      return NextResponse.json({ error: "Some assignment text is too long." }, { status: 400 });
    }

    if (dueDate === false) {
      return NextResponse.json({ error: "Please provide a valid due date." }, { status: 400 });
    }

    const subject = await getAllowedSubject(identity, classSubjectId);

    if (!subject) {
      return NextResponse.json({ error: "You are not assigned to this class and subject." }, { status: 403 });
    }

    const { data: existing, error: lookupError } = await identity.db
      .from("assignments")
      .select("id")
      .eq("id", id)
      .eq("teacher_id", identity.teacher.id)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!existing) {
      return NextResponse.json({ error: "Homework not found or access denied." }, { status: 404 });
    }

    const updateValues: Record<string, unknown> = {
      title,
      description: description || null,
      instructions,
      due_date: dueDate,
      class_subject_id: subject.id,
    };

    if (body.attachment_path !== undefined) {
      const path = String(body.attachment_path || "");
      const name = String(body.attachment_name || "").trim();
      const type = String(body.attachment_type || "").trim().toLowerCase();
      const size = Number(body.attachment_size);
      const allowedTypes = new Set([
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

      if (
        !path.startsWith(`assignments/${id}/teachers/${identity.teacher.id}/`) ||
        path.includes("..") ||
        path.includes("\\") ||
        path.includes("?") ||
        path.includes("#") ||
        path.length > 1024 ||
        !name ||
        name.length > 180 ||
        !allowedTypes.has(type) ||
        !Number.isInteger(size) ||
        size < 1 ||
        size > 25 * 1024 * 1024
      ) {
        return NextResponse.json({ error: "Invalid homework attachment details." }, { status: 400 });
      }

      const lastSlash = path.lastIndexOf("/");
      const folder = path.slice(0, lastSlash);
      const fileName = path.slice(lastSlash + 1);

      const { data: storedFiles, error: storedFileError } = await identity.db
        .storage
        .from("assignment-files")
        .list(folder, { search: fileName, limit: 100 });

      if (storedFileError) throw storedFileError;

      const storedFile = storedFiles?.find((file) => file.name === fileName);

      if (!storedFile) {
        return NextResponse.json({ error: "Uploaded file could not be verified." }, { status: 400 });
      }

      const metadata = storedFile.metadata as { size?: number; mimetype?: string } | null;
      if (metadata?.size && Number(metadata.size) !== size) {
        return NextResponse.json({ error: "Uploaded file size does not match." }, { status: 400 });
      }
      if (metadata?.mimetype && metadata.mimetype !== type) {
        return NextResponse.json({ error: "Uploaded file type does not match." }, { status: 400 });
      }

      updateValues.attachment_path = path;
      updateValues.attachment_name = name;
      updateValues.attachment_type = type;
      updateValues.attachment_size = size;
    }

    const { data: assignment, error } = await identity.db
      .from("assignments")
      .update(updateValues)
      .eq("id", id)
      .eq("teacher_id", identity.teacher.id)
      .select("id,title,description,instructions,due_date,class_subject_id,teacher_id,attachment_path,attachment_name,attachment_type,attachment_size,created_at")
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, assignment });
  } catch (error: any) {
    console.error("Teacher assignments PATCH error:", error);
    return NextResponse.json(
      { error: error.message || "Could not update homework." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const identity = await getTeacherIdentity();

    if (!identity) {
      return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    }

    const body = await request.json();
    const id = String(body.id || "").trim();

    if (!id) {
      return NextResponse.json({ error: "Assignment ID is required." }, { status: 400 });
    }

    const { data: existing, error: lookupError } = await identity.db
      .from("assignments")
      .select("id")
      .eq("id", id)
      .eq("teacher_id", identity.teacher.id)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!existing) {
      return NextResponse.json({ error: "Homework not found or access denied." }, { status: 404 });
    }

    const { count, error: countError } = await identity.db
      .from("assignment_submissions")
      .select("id", { count: "exact", head: true })
      .eq("assignment_id", id);

    if (countError) throw countError;

    if ((count || 0) > 0) {
      return NextResponse.json(
        { error: "This homework already has student submissions. Edit it instead of deleting it." },
        { status: 409 }
      );
    }

    const { error } = await identity.db
      .from("assignments")
      .delete()
      .eq("id", id)
      .eq("teacher_id", identity.teacher.id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Teacher assignments DELETE error:", error);
    return NextResponse.json(
      { error: error.message || "Could not delete homework." },
      { status: 500 }
    );
  }
}



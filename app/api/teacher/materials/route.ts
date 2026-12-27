import { NextResponse } from "next/server";
import { createClient as createSessionClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const BUCKET = "reb-pupil-books";
const MAX_FILE_SIZE = 100 * 1024 * 1024;

type Subject = { id: string; class_name: string; subject_name: string };

function adminDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase server configuration is missing.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function identity() {
  const session = await createSessionClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return null;

  const db = adminDb();
  const { data: teacher, error: teacherError } = await db
    .from("teachers").select("id,full_name").eq("id", user.id).maybeSingle();
  if (teacherError) throw teacherError;
  if (!teacher) return null;

  const [{ data: classes, error: classError }, { data: assignments, error: assignmentError }] = await Promise.all([
    db.from("teacher_classes").select("class_name").eq("teacher_id", teacher.id),
    db.from("teacher_subject_assignments").select("class_subject_id").eq("teacher_id", teacher.id),
  ]);
  if (classError || assignmentError) throw classError || assignmentError;

  const classNames = [...new Set((classes || []).map((row: { class_name: string }) => row.class_name))];
  const subjectIds = [...new Set((assignments || []).map((row: { class_subject_id: string }) => row.class_subject_id))];
  const { data: subjects, error: subjectsError } = subjectIds.length && classNames.length
    ? await db.from("class_subjects").select("id,class_name,subject_name")
        .in("id", subjectIds).in("class_name", classNames).eq("is_active", true)
        .order("class_name").order("subject_name")
    : { data: [], error: null };
  if (subjectsError) throw subjectsError;
  return { db, teacher, subjects: (subjects || []) as Subject[] };
}

function validateDetails(body: any, subjects: Subject[]) {
  const title = String(body.title || "").trim();
  const description = String(body.description || "").trim();
  const materialType = String(body.material_type || "Book");
  const subject = subjects.find((item) => item.id === String(body.class_subject_id || ""));
  if (!subject) throw new Error("You are not assigned to this class and subject.");
  if (!title || title.length > 200 || description.length > 3000) {
    throw new Error("Enter a title (maximum 200 characters) and a short description.");
  }
  if (!["Book", "Notes", "Exercise", "Revision"].includes(materialType)) {
    throw new Error("Invalid material type.");
  }
  return { title, description, materialType, subject };
}

export async function GET() {
  try {
    const who = await identity();
    if (!who) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    const { data, error } = await who.db.from("teacher_learning_materials")
      .select("id,title,description,class_name,subject_name,material_type,file_name,file_size,created_at")
      .eq("teacher_id", who.teacher.id).order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ subjects: who.subjects, materials: data || [] });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Could not load materials." }, { status: 500 });
  }
}

// PDFs go directly from the browser to the private Supabase bucket.
export async function POST(request: Request) {
  try {
    const who = await identity();
    if (!who) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    const body = await request.json();
    const action = String(body.action || "prepare");
    const details = validateDetails(body, who.subjects);
    const fileName = String(body.file_name || "").trim();
    const fileSize = Number(body.file_size || 0);
    if (!fileName.toLowerCase().endsWith(".pdf") ||
        (body.content_type && body.content_type !== "application/pdf")) {
      return NextResponse.json({ error: "Only PDF files are accepted." }, { status: 400 });
    }
    if (!Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Choose a PDF no larger than 100 MB." }, { status: 400 });
    }

    if (action === "prepare") {
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
      const path = `${who.teacher.id}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
      const { data, error } = await who.db.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw error;
      return NextResponse.json({ path, token: data.token });
    }

    if (action === "complete") {
      const path = String(body.path || "");
      if (!path.startsWith(`${who.teacher.id}/`) || path.includes("..") || path.split("/").length !== 2) {
        return NextResponse.json({ error: "Invalid upload path." }, { status: 400 });
      }
      const folder = path.slice(0, path.lastIndexOf("/"));
      const objectName = path.slice(path.lastIndexOf("/") + 1);
      const { data: objects, error: listError } = await who.db.storage.from(BUCKET)
        .list(folder, { search: objectName, limit: 10 });
      if (listError) throw listError;
      const object = (objects || []).find((item: any) => item.name === objectName);
      if (!object) return NextResponse.json({ error: "The PDF upload could not be verified." }, { status: 400 });

      // Confirm the stored object metadata, not just browser-supplied values.
      const actualSize = Number(object.metadata?.size);
      const actualType = String(object.metadata?.mimetype || object.metadata?.contentType || "").toLowerCase();
      if (!Number.isFinite(actualSize) || actualSize < 1 || actualSize > MAX_FILE_SIZE ||
          actualSize !== fileSize || (actualType && actualType !== "application/pdf")) {
        await who.db.storage.from(BUCKET).remove([path]);
        return NextResponse.json({ error: "The uploaded file failed PDF size/type verification." }, { status: 400 });
      }

      const { data, error } = await who.db.from("teacher_learning_materials").insert({
        teacher_id: who.teacher.id,
        class_subject_id: details.subject.id,
        class_name: details.subject.class_name,
        subject_name: details.subject.subject_name,
        title: details.title,
        description: details.description || null,
        material_type: details.materialType,
        file_path: path,
        file_name: fileName,
        file_size: actualSize,
      }).select("id").single();
      if (error) throw error;
      return NextResponse.json({ success: true, id: data.id });
    }
    return NextResponse.json({ error: "Invalid upload action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Upload failed." }, { status: 500 });
  }
}

// A teacher can delete only a material record and storage object that they own.
export async function DELETE(request: Request) {
  try {
    const who = await identity();
    if (!who) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
    const body = await request.json();
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ error: "Invalid material." }, { status: 400 });
    }
    const { data: material, error: findError } = await who.db
      .from("teacher_learning_materials")
      .select("id,file_path")
      .eq("id", id)
      .eq("teacher_id", who.teacher.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!material) return NextResponse.json({ error: "Material not found or not owned by you." }, { status: 404 });

    if (!material.file_path.startsWith(`${who.teacher.id}/`) || material.file_path.includes("..")) {
      return NextResponse.json({ error: "Invalid stored file path." }, { status: 400 });
    }
    const { error: storageError } = await who.db.storage.from(BUCKET).remove([material.file_path]);
    if (storageError) throw storageError;
    const { error: deleteError } = await who.db.from("teacher_learning_materials")
      .delete().eq("id", id).eq("teacher_id", who.teacher.id);
    if (deleteError) throw deleteError;
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Could not delete material." }, { status: 500 });
  }
}

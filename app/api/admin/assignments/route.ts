import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

async function adminDatabase() {
  const auth = await createServerSupabaseClient();
  const { data: { user }, error } = await auth.auth.getUser();

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (
    error ||
    !user ||
    !adminEmail ||
    user.email?.trim().toLowerCase() !== adminEmail
  ) {
    return {
      response: NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      ),
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    return {
      response: NextResponse.json(
        { error: "Database configuration is missing." },
        { status: 500 }
      ),
    };
  }

  return {
    db: createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  };
}

export async function GET() {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  const [coursesResult, assignmentsResult] = await Promise.all([
    access.db
      .from("courses")
      .select("id,title")
      .order("title", { ascending: true }),

    access.db
      .from("assignments")
      .select("id,course_id,class_subject_id,teacher_id,title,description,instructions,due_date,attachment_name,created_at")
      .order("created_at", { ascending: false }),
  ]);

  if (coursesResult.error) {
    return NextResponse.json(
      { error: coursesResult.error.message },
      { status: 500 }
    );
  }

  if (assignmentsResult.error) {
    return NextResponse.json(
      { error: assignmentsResult.error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    courses: coursesResult.data || [],
    assignments: assignmentsResult.data || [],
  });
}

export async function POST(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const courseId = typeof body.course_id === "string" ? body.course_id : "";
  const instructions =
    typeof body.instructions === "string" ? body.instructions.trim() : "";

  if (!title || !courseId || !instructions) {
    return NextResponse.json(
      { error: "Title, course and instructions are required." },
      { status: 400 }
    );
  }

  const dueDate =
    typeof body.due_date === "string" && body.due_date
      ? new Date(body.due_date)
      : null;

  if (dueDate && Number.isNaN(dueDate.getTime())) {
    return NextResponse.json(
      { error: "Please provide a valid due date." },
      { status: 400 }
    );
  }

  const { data, error } = await access.db
    .from("assignments")
    .insert({
      course_id: courseId,
      title,
      description:
        typeof body.description === "string" && body.description.trim()
          ? body.description.trim()
          : null,
      instructions,
      due_date: dueDate ? dueDate.toISOString() : null,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ assignment: data }, { status: 201 });
}

export async function DELETE(request: Request) {
  const access = await adminDatabase();
  if ("response" in access) return access.response;

  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  const id = typeof body.id === "string" ? body.id : "";

  if (!id) {
    return NextResponse.json(
      { error: "Assignment ID is required." },
      { status: 400 }
    );
  }

  const { error } = await access.db
    .from("assignments")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}

import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await auth.auth.getUser();

  if (
    authError ||
    !user ||
    user.email?.toLowerCase() !== process.env.ADMIN_EMAIL?.toLowerCase()
  ) {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { error: "Database configuration is missing." },
      { status: 500 }
    );
  }

  let body: { teacherId?: unknown; phone?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (
    typeof body.teacherId !== "string" ||
    !body.teacherId.trim() ||
    typeof body.phone !== "string"
  ) {
    return NextResponse.json(
      { error: "Teacher and phone number are required." },
      { status: 400 }
    );
  }

  const digits = body.phone.replace(/\D/g, "");
  const phone = digits.startsWith("250")
    ? digits
    : digits.startsWith("0")
      ? `250${digits.slice(1)}`
      : digits;

  if (!/^2507\d{8}$/.test(phone)) {
    return NextResponse.json(
      { error: "Enter a valid Rwandan mobile number." },
      { status: 400 }
    );
  }

  const db = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: teacher, error: teacherError } = await db
    .from("teachers")
    .select("id")
    .eq("id", body.teacherId.trim())
    .maybeSingle();

  if (teacherError || !teacher) {
    return NextResponse.json(
      { error: "Teacher account was not found." },
      { status: 404 }
    );
  }

  const { data: duplicate, error: duplicateError } = await db
    .from("teachers")
    .select("id")
    .eq("phone", phone)
    .neq("id", teacher.id)
    .maybeSingle();

  if (duplicateError) {
    return NextResponse.json(
      { error: "Could not verify phone number uniqueness." },
      { status: 500 }
    );
  }

  if (duplicate) {
    return NextResponse.json(
      { error: "This phone number is already assigned to another teacher." },
      { status: 409 }
    );
  }

  const { error: updateError } = await db
    .from("teachers")
    .update({ phone })
    .eq("id", teacher.id);

  if (updateError) {
    return NextResponse.json(
      { error: "Could not update the teacher phone number." },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}
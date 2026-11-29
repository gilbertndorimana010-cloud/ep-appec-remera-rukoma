import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const validClasses = [
  "P1A", "P1B",
  "P2A", "P2B",
  "P3A", "P3B",
  "P4A", "P4B",
  "P5A", "P5B", "P5C",
  "P6A", "P6B", "P6C",
];

export async function PATCH(request: Request) {
  try {
    const auth = await createServerClient();
    const { data: { user }, error: authError } = await auth.auth.getUser();

    if (authError || !user || user.email?.trim().toLowerCase() !== process.env.ADMIN_EMAIL?.trim().toLowerCase()) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const { studentId, className } = await request.json();

    if (!studentId || typeof studentId !== "string" || !validClasses.includes(className)) {
      return NextResponse.json({ error: "A valid student and class are required." }, { status: 400 });
    }

    const db = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SECRET_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: student, error } = await db
      .from("students")
      .update({ class_name: className })
      .eq("id", studentId)
      .select("id,full_name,class_name")
      .maybeSingle();

    if (error) throw error;

    if (!student) {
      return NextResponse.json({ error: "Student record not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, student });
  } catch (error) {
    console.error("Update student class error:", error);
    return NextResponse.json({ error: "Could not update the student's class." }, { status: 500 });
  }
}

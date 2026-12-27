import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (adminEmail && user.email?.trim().toLowerCase() === adminEmail) {
      return NextResponse.json({ role: "admin" });
    }

    const admin = createAdminClient();

    const { data: leadership, error: leadershipError } = await admin
      .from("staff_account_links")
      .select("staff_member_id, role")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (leadershipError) {
      console.error("Leadership role lookup error:", leadershipError);
      return NextResponse.json(
        { error: "Unable to verify account role." },
        { status: 500 }
      );
    }

    if (leadership) {
      const { data: staff, error: staffError } = await admin
        .from("staff_members")
        .select("is_active")
        .eq("id", leadership.staff_member_id)
        .maybeSingle();

      if (staffError) throw staffError;

      if (staff?.is_active) {
        return NextResponse.json({ role: leadership.role });
      }

      return NextResponse.json(
        { error: "This staff account is inactive." },
        { status: 403 }
      );
    }

    const { data: teacher, error: teacherError } = await supabase
      .from("teachers")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (teacherError) throw teacherError;
    if (teacher) return NextResponse.json({ role: "teacher" });

    const { data: student, error: studentError } = await supabase
      .from("students")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (studentError) throw studentError;
    if (student) return NextResponse.json({ role: "student" });

    return NextResponse.json(
      { error: "No registered school account was found." },
      { status: 403 }
    );
  } catch (error) {
    console.error("Role detection error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";

type CreateUserRequest = {
  full_name?: string;
  email?: string;
  phone?: string;
  staff_member_id?: string;
  password: string;
  role: "teacher" | "student";
  subject?: string;
  class_name?: string;
  username?: string;
};

function normalizePhone(value: string) {
  let digits = value.replace(/\D/g, "");

  if (digits.startsWith("00")) digits = digits.slice(2);

  if (digits.startsWith("0") && digits.length === 10) {
    digits = "250" + digits.slice(1);
  } else if (digits.startsWith("7") && digits.length === 9) {
    digits = "250" + digits;
  }

  return digits;
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: sessionError,
    } = await supabase.auth.getUser();

    if (sessionError || !user) {
      return NextResponse.json(
        { error: "Please sign in as administrator." },
        { status: 401 }
      );
    }

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (!adminEmail || user.email?.trim().toLowerCase() !== adminEmail) {
      return NextResponse.json(
        { error: "Administrator access denied." },
        { status: 403 }
      );
    }

    const body: CreateUserRequest = await request.json();
    const {
      full_name,
      email,
      phone,
      staff_member_id,
      password,
      role,
      subject,
      class_name,
      username,
    } = body;

    if (role !== "teacher" && role !== "student") {
      return NextResponse.json(
        { error: "Invalid user role." },
        { status: 400 }
      );
    }

    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (role === "student" && (!email || !email.trim())) {
      return NextResponse.json(
        { error: "Student email is required." },
        { status: 400 }
      );
    }

    if (role === "teacher" && (!phone || !staff_member_id)) {
      return NextResponse.json(
        { error: "Select an official teacher and enter their phone number." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !supabaseSecretKey) {
      return NextResponse.json(
        { error: "Server authentication is not configured." },
        { status: 500 }
      );
    }

    const supabaseAdmin = createSupabaseAdminClient(
      supabaseUrl,
      supabaseSecretKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    let accountName = full_name?.trim() || "";
    let accountEmail = email?.trim().toLowerCase() || "";
    let normalizedPhone = "";

    if (role === "teacher") {
      normalizedPhone = normalizePhone(phone || "");

      if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
        return NextResponse.json(
          { error: "Enter a valid teacher phone number." },
          { status: 400 }
        );
      }

      const { data: staffMember, error: staffError } = await supabaseAdmin
        .from("staff_members")
        .select("id,full_name,category,academic_year,teacher_id,is_active")
        .eq("id", staff_member_id)
        .maybeSingle();

      if (staffError) throw staffError;

      if (
        !staffMember ||
        staffMember.category !== "Teacher" ||
        staffMember.academic_year !== "2026/2027" ||
        staffMember.is_active !== true
      ) {
        return NextResponse.json(
          { error: "The selected active teacher was not found in the 2026/2027 staff register." },
          { status: 400 }
        );
      }

      if (staffMember.teacher_id) {
        return NextResponse.json(
          { error: "This staff member already has a linked teacher account." },
          { status: 409 }
        );
      }

      accountName = staffMember.full_name;

      const { data: existingTeachers, error: phoneLookupError } =
        await supabaseAdmin
          .from("teachers")
          .select("id,phone");

      if (phoneLookupError) throw phoneLookupError;

      const phoneAlreadyUsed = (existingTeachers || []).some(
        (teacher) =>
          teacher.phone &&
          normalizePhone(String(teacher.phone)) === normalizedPhone
      );

      if (phoneAlreadyUsed) {
        return NextResponse.json(
          { error: "This phone number is already registered to a teacher." },
          { status: 409 }
        );
      }

      // This internal identifier is only for Supabase authentication.
      // Teachers sign in using their phone number, not this email.
      accountEmail = `teacher-${normalizedPhone}@epappec.invalid`;
    }

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email: accountEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: accountName,
          role,
          ...(role === "teacher" ? { phone: normalizedPhone } : {}),
        },
      });

    if (authError) {
      console.error("Supabase Auth error:", authError);

      return NextResponse.json(
        {
          error:
            role === "teacher"
              ? "Unable to create this teacher login. Check whether the phone number is already registered."
              : authError.message,
        },
        { status: 400 }
      );
    }

    if (!authData.user) {
      return NextResponse.json(
        { error: "User was not created." },
        { status: 500 }
      );
    }

    const userId = authData.user.id;

    if (role === "teacher") {
      const { error: teacherError } = await supabaseAdmin
        .from("teachers")
        .insert({
          id: userId,
          full_name: accountName,
          email: accountEmail,
          phone: normalizedPhone,
          subject: subject?.trim() || null,
        });

      if (teacherError) {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        console.error("Teacher database error:", teacherError);

        return NextResponse.json(
          { error: teacherError.message },
          { status: 400 }
        );
      }

      const { data: linkedStaff, error: linkError } = await supabaseAdmin
        .from("staff_members")
        .update({ teacher_id: userId })
        .eq("id", staff_member_id)
        .is("teacher_id", null)
        .select("id");

      if (linkError || !linkedStaff || linkedStaff.length === 0) {
        await supabaseAdmin.from("teachers").delete().eq("id", userId);
        await supabaseAdmin.auth.admin.deleteUser(userId);

        return NextResponse.json(
          { error: "The staff record could not be linked. No new account was kept." },
          { status: 409 }
        );
      }
    }

    if (role === "student") {
      const { error: studentError } = await supabaseAdmin
        .from("students")
        .insert({
          id: userId,
          full_name: accountName,
          email: accountEmail,
          class_name: class_name?.trim() || null,
          username: username?.trim() || null,
        });

      if (studentError) {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        console.error("Student database error:", studentError);

        return NextResponse.json(
          { error: studentError.message },
          { status: 400 }
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        message:
          role === "teacher"
            ? "Teacher account created and linked successfully."
            : "Student account created successfully.",
        user: {
          id: userId,
          full_name: accountName,
          role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create user error:", error);

    return NextResponse.json(
      { error: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}

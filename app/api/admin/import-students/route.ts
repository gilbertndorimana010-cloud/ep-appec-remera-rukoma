import { NextResponse } from "next/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";

type ImportStudent = {
  full_name: string;
  username: string;
};

const INITIAL_PASSWORD = "P5B@2026Start";

const VALID_CLASSES = [
  "P1A", "P1B",
  "P2A", "P2B",
  "P3A", "P3B",
  "P4A", "P4B",
  "P5A", "P5B", "P5C",
  "P6A", "P6B", "P6C",
];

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

    const body = await request.json();
    const students: ImportStudent[] = body.students;
    const className = body.className;

    if (!VALID_CLASSES.includes(className)) {
      return NextResponse.json(
        { error: "Select a valid class." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(students) ||
      students.length === 0 ||
      students.length > 100
    ) {
      return NextResponse.json(
        { error: "Provide between 1 and 100 students per import." },
        { status: 400 }
      );
    }

    for (const student of students) {
      if (
        typeof student.full_name !== "string" ||
        !student.full_name.trim() ||
        student.full_name.trim().length > 150 ||
        typeof student.username !== "string" ||
        !/^[A-Za-z0-9]+$/.test(student.username.trim())
      ) {
        return NextResponse.json(
          { error: "Every student must have a valid name and learner number." },
          { status: 400 }
        );
      }
    }

    const usernames = students.map((student) =>
      student.username.trim().toUpperCase()
    );

    if (new Set(usernames).size !== usernames.length) {
      return NextResponse.json(
        { error: "The import list contains duplicate learner numbers." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !secretKey) {
      return NextResponse.json(
        { error: "Supabase server configuration is missing." },
        { status: 500 }
      );
    }

    const supabaseAdmin = createSupabaseAdminClient(
      supabaseUrl,
      secretKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data: existingStudents, error: lookupError } =
      await supabaseAdmin
        .from("students")
        .select("username")
        .in("username", usernames);

    if (lookupError) {
      return NextResponse.json(
        { error: "Could not check existing students: " + lookupError.message },
        { status: 500 }
      );
    }

    const existingUsernames = new Set(
      (existingStudents || []).map((student) =>
        String(student.username).toUpperCase()
      )
    );

    const results: {
      full_name: string;
      username: string;
      email: string;
      class_name: string;
      status: "created" | "skipped" | "failed";
      message: string;
    }[] = [];

    for (const student of students) {
      const fullName = student.full_name.trim();
      const username = student.username.trim().toUpperCase();
      const email = `${username.toLowerCase()}@example.com`;

      if (existingUsernames.has(username)) {
        results.push({
          full_name: fullName,
          username,
          email,
          class_name: className,
          status: "skipped",
          message: "Learner number already exists. Existing account preserved.",
        });
        continue;
      }

      const { data: authData, error: authError } =
        await supabaseAdmin.auth.admin.createUser({
          email,
          password: INITIAL_PASSWORD,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            role: "student",
          },
        });

      if (authError || !authData.user) {
        results.push({
          full_name: fullName,
          username,
          email,
          class_name: className,
          status: "failed",
          message: authError?.message || "Authentication account was not created.",
        });
        continue;
      }

      const { error: insertError } = await supabaseAdmin
        .from("students")
        .insert({
          id: authData.user.id,
          full_name: fullName,
          email,
          class_name: className,
          username,
        });

      if (insertError) {
        await supabaseAdmin.auth.admin.deleteUser(authData.user.id);

        results.push({
          full_name: fullName,
          username,
          email,
          class_name: className,
          status: "failed",
          message: insertError.message,
        });
        continue;
      }

      existingUsernames.add(username);

      results.push({
        full_name: fullName,
        username,
        email,
        class_name: className,
        status: "created",
        message: "Student account created successfully.",
      });
    }

    return NextResponse.json({
      success: true,
      className,
      summary: {
        total: students.length,
        created: results.filter((item) => item.status === "created").length,
        skipped: results.filter((item) => item.status === "skipped").length,
        failed: results.filter((item) => item.status === "failed").length,
      },
      results,
    });
  } catch (error) {
    console.error("Bulk student import error:", error);

    return NextResponse.json(
      { error: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}

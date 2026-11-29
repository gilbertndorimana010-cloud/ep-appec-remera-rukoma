import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const academicYearDefault = "2026/2027";

async function adminDatabase() {
  const auth = await createServerSupabaseClient();
  const { data: { user } } = await auth.auth.getUser();

  if (
    !user ||
    user.email?.trim().toLowerCase() !==
      process.env.ADMIN_EMAIL?.trim().toLowerCase()
  ) {
    return null;
  }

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
    const db = await adminDatabase();

    if (!db) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const academicYear = searchParams.get("academic_year") || academicYearDefault;

    const [staff, teachers] = await Promise.all([
      db.from("staff_members")
        .select("*")
        .eq("academic_year", academicYear)
        .order("category")
        .order("full_name"),
      db.from("teachers")
        .select("id,full_name,email")
        .order("full_name"),
    ]);

    if (staff.error) throw staff.error;
    if (teachers.error) throw teachers.error;

    return NextResponse.json({
      staff: staff.data || [],
      teachers: teachers.data || [],
      academic_year: academicYear,
    });
  } catch (error) {
    console.error("Staff GET error:", error);
    return NextResponse.json(
      { error: "Could not load staff records." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = await adminDatabase();

    if (!db) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const staffCode = String(body.staff_code || "").trim();
    const fullName = String(body.full_name || "").trim();
    const gender = String(body.gender || "");
    const category = String(body.category || "");
    const qualification = String(body.qualification || "").trim();
    const periods = Number(body.periods_per_week);
    const academicYear = String(body.academic_year || academicYearDefault).trim();

    if (
      !staffCode ||
      !fullName ||
      !qualification ||
      !academicYear ||
      !["Male", "Female"].includes(gender) ||
      !["Teacher", "Administrative"].includes(category) ||
      !Number.isInteger(periods) ||
      periods < 0
    ) {
      return NextResponse.json(
        { error: "Enter valid staff details." },
        { status: 400 }
      );
    }

    const teacherId = body.teacher_id || null;

    const result = await db.from("staff_members").insert({
      staff_code: staffCode,
      full_name: fullName,
      gender,
      category,
      qualification,
      periods_per_week: periods,
      academic_year: academicYear,
      teacher_id: teacherId,
    }).select().single();

    if (result.error) {
      if (result.error.code === "23505") {
        return NextResponse.json(
          { error: "This staff code or teacher account is already registered for this record." },
          { status: 409 }
        );
      }
      throw result.error;
    }

    return NextResponse.json({ success: true, record: result.data });
  } catch (error) {
    console.error("Staff POST error:", error);
    return NextResponse.json(
      { error: "Could not save the staff record." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const db = await adminDatabase();

    if (!db) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const id = String(body.id || "");

    if (!id) {
      return NextResponse.json(
        { error: "Staff record ID is required." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.full_name !== undefined) {
      const value = String(body.full_name).trim();
      if (!value) {
        return NextResponse.json({ error: "Full name is required." }, { status: 400 });
      }
      updates.full_name = value;
    }

    if (body.gender !== undefined) {
      if (!["Male", "Female"].includes(body.gender)) {
        return NextResponse.json({ error: "Invalid gender." }, { status: 400 });
      }
      updates.gender = body.gender;
    }

    if (body.category !== undefined) {
      if (!["Teacher", "Administrative"].includes(body.category)) {
        return NextResponse.json({ error: "Invalid staff category." }, { status: 400 });
      }
      updates.category = body.category;
    }

    if (body.qualification !== undefined) {
      const value = String(body.qualification).trim();
      if (!value) {
        return NextResponse.json({ error: "Qualification is required." }, { status: 400 });
      }
      updates.qualification = value;
    }

    if (body.periods_per_week !== undefined) {
      const value = Number(body.periods_per_week);
      if (!Number.isInteger(value) || value < 0) {
        return NextResponse.json({ error: "Invalid weekly periods." }, { status: 400 });
      }
      updates.periods_per_week = value;
    }

    if (body.teacher_id !== undefined) {
      updates.teacher_id = body.teacher_id || null;
    }

    if (body.is_active !== undefined) {
      if (typeof body.is_active !== "boolean") {
        return NextResponse.json({ error: "Invalid active status." }, { status: 400 });
      }
      updates.is_active = body.is_active;
    }

    const result = await db.from("staff_members")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (result.error) throw result.error;

    return NextResponse.json({ success: true, record: result.data });
  } catch (error) {
    console.error("Staff PATCH error:", error);
    return NextResponse.json(
      { error: "Could not update the staff record." },
      { status: 500 }
    );
  }
}

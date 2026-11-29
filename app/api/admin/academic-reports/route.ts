import { NextResponse } from "next/server";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const validClasses = [
  "P1A","P1B","P2A","P2B","P3A","P3B","P4A",
  "P4B","P5A","P5B","P5C","P6A","P6B","P6C",
];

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

export async function GET() {
  try {
    const db = await adminDatabase();
    if (!db) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const [years, terms, assessments, subjects, grading] = await Promise.all([
      db.from("academic_years").select("*").order("name", { ascending: false }),
      db.from("academic_terms").select("*").order("term_number"),
      db.from("academic_assessments").select("*").order("created_at", { ascending: false }),
      db.from("class_subjects").select("*").eq("is_active", true).order("class_name").order("subject_name"),
      db.from("academic_grading_scales").select("*").order("academic_year").order("min_percentage"),
    ]);

    const error = years.error || terms.error || assessments.error || subjects.error || grading.error;
    if (error) throw error;

    return NextResponse.json({
      years: years.data || [],
      terms: terms.data || [],
      assessments: assessments.data || [],
      subjects: subjects.data || [],
      gradingScales: grading.data || [],
    });
  } catch (error) {
    console.error("Academic reports GET error:", error);
    return NextResponse.json({ error: "Could not load academic reports data." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const db = await adminDatabase();
    if (!db) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const body = await request.json();
    let result;

    if (body.kind === "year") {
      const name = String(body.name || "").trim();
      if (!name || name.length > 30) {
        return NextResponse.json({ error: "Enter a valid academic year." }, { status: 400 });
      }

      result = await db.from("academic_years").insert({
        name,
        is_current: false,
      }).select().single();
    } else if (body.kind === "term") {
      const academicYearId = String(body.academic_year_id || "");
      const termNumber = Number(body.term_number);
      const termName = String(body.term_name || "").trim();

      if (
        !academicYearId ||
        !Number.isInteger(termNumber) ||
        termNumber < 1 ||
        termNumber > 3 ||
        !termName
      ) {
        return NextResponse.json({ error: "Choose an academic year and valid term details." }, { status: 400 });
      }

      result = await db.from("academic_terms").insert({
        academic_year_id: academicYearId,
        term_number: termNumber,
        term_name: termName,
        start_date: body.start_date || null,
        end_date: body.end_date || null,
        is_active: false,
      }).select().single();
    } else if (body.kind === "assessment") {
      const termId = String(body.term_id || "");
      const className = String(body.class_name || "");
      const assessmentType = String(body.assessment_type || "");

      if (
        !termId ||
        !validClasses.includes(className) ||
        !["midterm", "endterm"].includes(assessmentType)
      ) {
        return NextResponse.json({ error: "Choose a valid term, class and examination type." }, { status: 400 });
      }

      result = await db.from("academic_assessments").insert({
        term_id: termId,
        class_name: className,
        assessment_type: assessmentType,
        assessment_date: body.assessment_date || null,
        status: "draft",
      }).select().single();
    } else {
      return NextResponse.json({ error: "Invalid academic report action." }, { status: 400 });
    }

    if (result.error) {
      if (result.error.code === "23505") {
        return NextResponse.json({ error: "This record already exists." }, { status: 409 });
      }
      throw result.error;
    }

    return NextResponse.json({ success: true, record: result.data });
  } catch (error) {
    console.error("Academic reports POST error:", error);
    return NextResponse.json({ error: "Could not save the academic report record." }, { status: 500 });
  }
}


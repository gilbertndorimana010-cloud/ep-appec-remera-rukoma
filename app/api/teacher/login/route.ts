import { NextResponse } from "next/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient as createServerSupabaseClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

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
    const body = await request.json();
    const phone = normalizePhone(String(body.phone || ""));
    const password = String(body.password || "");

    if (!phone || !password) {
      return NextResponse.json(
        { error: "Enter your phone number and password." },
        { status: 400 }
      );
    }

    if (phone.length < 9 || phone.length > 15) {
      return NextResponse.json(
        { error: "Enter a valid phone number." },
        { status: 400 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secret) {
      return NextResponse.json(
        { error: "Server authentication is not configured." },
        { status: 500 }
      );
    }

    const admin = createSupabaseAdminClient(url, secret, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: teachers, error: lookupError } = await admin
      .from("teachers")
      .select("id,email,phone")
      .not("phone", "is", null);

    if (lookupError) throw lookupError;

    const teacher = (teachers || []).find(
      (item) => normalizePhone(String(item.phone || "")) === phone
    );

    if (!teacher?.email) {
      return NextResponse.json(
        { error: "Invalid teacher phone number or password." },
        { status: 401 }
      );
    }

    const auth = await createServerSupabaseClient();
    const { data, error } = await auth.auth.signInWithPassword({
      email: teacher.email,
      password,
    });

    if (error || !data.user || data.user.id !== teacher.id) {
      return NextResponse.json(
        { error: "Invalid teacher phone number or password." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Teacher signed in successfully.",
    });
  } catch (error) {
    console.error("Teacher phone login error:", error);
    return NextResponse.json(
      { error: "Unable to sign in. Please try again." },
      { status: 500 }
    );
  }
}

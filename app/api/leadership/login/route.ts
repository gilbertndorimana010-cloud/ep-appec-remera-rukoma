import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";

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
    const requestedRole = String(body.role || "");

    if (!phone || !password || !["headteacher", "dos"].includes(requestedRole)) {
      return NextResponse.json(
        { error: "Enter your phone number, password and valid portal." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    const { data: links, error: lookupError } = await admin
      .from("staff_account_links")
      .select("staff_member_id, auth_user_id, phone, role");

    if (lookupError) throw lookupError;

    const account = (links || []).find(
      (item) =>
        normalizePhone(String(item.phone || "")) === phone &&
        item.role === requestedRole
    );

    if (!account) {
      return NextResponse.json(
        { error: "Invalid phone number or password." },
        { status: 401 }
      );
    }

    const { data: staff, error: staffError } = await admin
      .from("staff_members")
      .select("is_active")
      .eq("id", account.staff_member_id)
      .maybeSingle();

    if (staffError) throw staffError;

    if (!staff || !staff.is_active) {
      return NextResponse.json(
        { error: "This staff account is inactive." },
        { status: 403 }
      );
    }

    const { data: authUser, error: authUserError } =
      await admin.auth.admin.getUserById(account.auth_user_id);

    if (authUserError || !authUser.user?.email) {
      return NextResponse.json(
        { error: "The leadership account is not configured correctly." },
        { status: 403 }
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: authUser.user.email,
      password,
    });

    if (error || !data.user || data.user.id !== account.auth_user_id) {
      return NextResponse.json(
        { error: "Invalid phone number or password." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      role: account.role,
    });
  } catch (error) {
    console.error("Leadership login error:", error);
    return NextResponse.json(
      { error: "Unable to sign in. Please try again." },
      { status: 500 }
    );
  }
}

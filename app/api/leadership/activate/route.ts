import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

const LEADERS = {
  "2a78855d-1d36-4b2b-b1c6-cb3a99d03919": {
    role: "headteacher",
    phone: "0788598431",
  },
  "ec5cc74e-5159-4cfb-8322-ccca97e8fb0c": {
    role: "dos",
    phone: "0789963209",
  },
} as const;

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
  let createdUserId: string | null = null;

  try {
    const body = await request.json();
    const token = String(body.token || "").trim();
    const password = String(body.password || "");

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return NextResponse.json(
        { error: "This activation link is invalid." },
        { status: 400 }
      );
    }

    if (password.length < 10) {
      return NextResponse.json(
        { error: "Choose a password with at least 10 characters." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const tokenHash = createHash("sha256").update(token).digest("hex");

    const { data: claimed, error: claimError } = await admin
      .from("leadership_activation_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("token_hash", tokenHash)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("staff_member_id")
      .maybeSingle();

    if (claimError) throw claimError;

    if (!claimed) {
      return NextResponse.json(
        { error: "This activation link is invalid, expired or already used. Ask the administrator for a new link." },
        { status: 400 }
      );
    }

    const leader =
      LEADERS[claimed.staff_member_id as keyof typeof LEADERS];

    if (!leader) {
      return NextResponse.json(
        { error: "The staff record is not configured for leadership access." },
        { status: 400 }
      );
    }

    const { data: staff, error: staffError } = await admin
      .from("staff_members")
      .select("id, is_active")
      .eq("id", claimed.staff_member_id)
      .maybeSingle();

    if (staffError) throw staffError;

    if (!staff || !staff.is_active) {
      return NextResponse.json(
        { error: "This staff account is inactive." },
        { status: 403 }
      );
    }

    const { data: existing, error: existingError } = await admin
      .from("staff_account_links")
      .select("id")
      .eq("staff_member_id", claimed.staff_member_id)
      .maybeSingle();

    if (existingError) throw existingError;

    if (existing) {
      return NextResponse.json(
        { error: "This leadership account has already been activated." },
        { status: 409 }
      );
    }

    const phone = normalizePhone(leader.phone);
    const email = `leadership.${phone}@auth.epappec-remera-rukoma.rw`;

    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          leadership_role: leader.role,
          staff_member_id: claimed.staff_member_id,
        },
      });

    if (createError) throw createError;
    if (!created.user) throw new Error("The authentication account was not created.");

    createdUserId = created.user.id;

    const { error: linkError } = await admin
      .from("staff_account_links")
      .insert({
        staff_member_id: claimed.staff_member_id,
        auth_user_id: created.user.id,
        phone: leader.phone,
        role: leader.role,
      });

    if (linkError) throw linkError;

    return NextResponse.json({
      success: true,
      role: leader.role,
      message: "Your account is activated. You can now sign in with your phone number and password.",
    });
  } catch (error) {
    console.error("Leadership activation error:", error);

    if (createdUserId) {
      try {
        const admin = createAdminClient();
        await admin.auth.admin.deleteUser(createdUserId);
      } catch (cleanupError) {
        console.error("Leadership account cleanup error:", cleanupError);
      }
    }

    return NextResponse.json(
      { error: "Unable to activate the account. Ask the administrator to generate a new activation link." },
      { status: 500 }
    );
  }
}

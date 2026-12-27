import { NextResponse } from "next/server";
import { randomBytes, createHash } from "crypto";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

const LEADERS = {
  headteacher: {
    staffId: "2a78855d-1d36-4b2b-b1c6-cb3a99d03919",
    phone: "0788598431",
  },
  dos: {
    staffId: "ec5cc74e-5159-4cfb-8322-ccca97e8fb0c",
    phone: "0789963209",
  },
} as const;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (
      !user ||
      !adminEmail ||
      user.email?.trim().toLowerCase() !== adminEmail
    ) {
      return NextResponse.json(
        { error: "Only the school administrator can create invitations." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const role = String(body.role || "");

    if (role !== "headteacher" && role !== "dos") {
      return NextResponse.json(
        { error: "Choose a valid leadership role." },
        { status: 400 }
      );
    }

    const leader = LEADERS[role];
    const admin = createAdminClient();

    const { data: staff, error: staffError } = await admin
      .from("staff_members")
      .select("id, is_active")
      .eq("id", leader.staffId)
      .maybeSingle();

    if (staffError) throw staffError;

    if (!staff || !staff.is_active) {
      return NextResponse.json(
        { error: "The selected staff record is missing or inactive." },
        { status: 404 }
      );
    }

    const { data: existing, error: existingError } = await admin
      .from("staff_account_links")
      .select("id")
      .eq("staff_member_id", leader.staffId)
      .maybeSingle();

    if (existingError) throw existingError;

    if (existing) {
      return NextResponse.json(
        { error: "This leadership account has already been activated." },
        { status: 409 }
      );
    }

    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const { error: invalidateError } = await admin
      .from("leadership_activation_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("staff_member_id", leader.staffId)
      .is("used_at", null);

    if (invalidateError) throw invalidateError;

    const { error: insertError } = await admin
      .from("leadership_activation_tokens")
      .insert({
        staff_member_id: leader.staffId,
        token_hash: tokenHash,
        expires_at: expiresAt,
      });

    if (insertError) throw insertError;

    const origin = "https://epappec-remera-rukoma.rw";
    const activationUrl = `${origin}/${role}/activate?token=${token}`;

    return NextResponse.json({
      success: true,
      role,
      phone: leader.phone,
      activationUrl,
      expiresAt,
    });
  } catch (error) {
    console.error("Leadership invitation error:", error);
    return NextResponse.json(
      { error: "Unable to create the invitation. Please try again." },
      { status: 500 }
    );
  }
}


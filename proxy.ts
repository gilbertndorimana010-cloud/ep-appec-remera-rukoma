import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  const loginPages = [
    "/login",
    "/teacher/login",
    "/admin/login",
    "/headteacher/login",
    "/dos/login",
    "/headteacher/activate",
    "/dos/activate",
  ];

  if (loginPages.includes(pathname)) return response;

  if (pathname.startsWith("/student")) {
    if (!user) return NextResponse.redirect(new URL("/login", request.url));

    const { data: student, error } = await supabase
      .from("students")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (error || !student) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  if (pathname.startsWith("/teacher")) {
    if (!user) {
      return NextResponse.redirect(new URL("/teacher/login", request.url));
    }

    const { data: teacher } = await supabase
      .from("teachers")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (!teacher) return NextResponse.redirect(new URL("/", request.url));
  }

  if (pathname.startsWith("/admin")) {
    if (!user) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (!adminEmail || user.email?.trim().toLowerCase() !== adminEmail) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  const leadershipArea = pathname.startsWith("/headteacher")
    ? "headteacher"
    : pathname.startsWith("/dos")
      ? "dos"
      : null;

  if (leadershipArea) {
    if (!user) {
      return NextResponse.redirect(
        new URL(`/${leadershipArea}/login`, request.url)
      );
    }

    try {
      const admin = createAdminClient();
      const { data: account, error } = await admin
        .from("staff_account_links")
        .select("staff_member_id, role")
        .eq("auth_user_id", user.id)
        .eq("role", leadershipArea)
        .maybeSingle();

      if (error || !account) {
        return NextResponse.redirect(new URL("/", request.url));
      }

      const { data: staff, error: staffError } = await admin
        .from("staff_members")
        .select("is_active")
        .eq("id", account.staff_member_id)
        .maybeSingle();

      if (staffError || !staff?.is_active) {
        return NextResponse.redirect(new URL("/", request.url));
      }
    } catch (error) {
      console.error("Leadership access verification failed:", error);
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/teacher/:path*",
    "/student/:path*",
    "/headteacher/:path*",
    "/dos/:path*",
  ],
};


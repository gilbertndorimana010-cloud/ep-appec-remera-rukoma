import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const now = new Date().toISOString();

    const [announcementsResult, eventsResult] = await Promise.all([
      supabase
        .from("announcements")
        .select("id,title,content,audience,publish_at,expires_at,created_at")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(5),

      supabase
        .from("school_events")
        .select("id,title,description,venue,event_date,end_date,audience")
        .eq("is_published", true)
        .gte("event_date", now)
        .order("event_date", { ascending: true })
        .limit(5),
    ]);

    if (announcementsResult.error) {
      console.error("Public announcements query failed:", announcementsResult.error);
    }

    if (eventsResult.error) {
      console.error("Public events query failed:", eventsResult.error);
    }

    return NextResponse.json(
      {
        announcements: announcementsResult.error ? [] : announcementsResult.data || [],
        events: eventsResult.error ? [] : eventsResult.data || [],
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Public school updates API failed:", error);
    return NextResponse.json(
      { announcements: [], events: [], error: "School updates are temporarily unavailable." },
      { status: 500 }
    );
  }
}

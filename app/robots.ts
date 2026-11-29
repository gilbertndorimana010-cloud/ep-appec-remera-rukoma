import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/teacher/",
        "/student/",
        "/api/",
      ],
    },
    sitemap: "https://ep-appec-remera-rukoma.vercel.app/sitemap.xml",
  };
}

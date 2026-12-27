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
    sitemap: "https://epappec-remera-rukoma.rw/sitemap.xml",
  };
}

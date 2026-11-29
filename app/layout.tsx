import type { Metadata } from "next";
import "./globals.css";

const siteUrl = "https://ep-appec-remera-rukoma.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "EP APPEC Remera Rukoma | E-Learning Platform",
    template: "%s | EP APPEC Remera Rukoma",
  },
  description:
    "Official EP APPEC Remera Rukoma E-Learning Platform in Rukoma Sector, Kamonyi District, Rwanda. Access lessons, online courses, learning resources and school information.",
  applicationName: "EP APPEC Remera Rukoma E-Learning Platform",
  authors: [{ name: "IT GILBERT NDORIMANA" }],
  creator: "IT GILBERT NDORIMANA",
  keywords: [
    "EP APPEC Remera Rukoma",
    "EP APPEC",
    "Remera Rukoma School",
    "Rukoma Sector",
    "Kamonyi District",
    "Rwanda school",
    "Rwanda e-learning",
    "online lessons",
    "primary education",
  ],
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: "/school-logo.png",
    apple: "/school-logo.png",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "EP APPEC Remera Rukoma",
    title: "EP APPEC Remera Rukoma | E-Learning Platform",
    description:
      "Access school lessons, online courses and educational resources from EP APPEC Remera Rukoma, Kamonyi District, Rwanda.",
    images: [
      {
        url: "/school-logo.png",
        width: 1050,
        height: 1065,
        alt: "EP APPEC Remera Rukoma official school logo",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "EP APPEC Remera Rukoma | E-Learning Platform",
    description:
      "Official school e-learning platform in Rukoma Sector, Kamonyi District, Rwanda.",
    images: ["/school-logo.png"],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "School",
      "@id": `${siteUrl}/#school`,
      name: "EP APPEC Remera Rukoma",
      url: siteUrl,
      logo: `${siteUrl}/school-logo.png`,
      image: `${siteUrl}/school-logo.png`,
      description:
        "EP APPEC Remera Rukoma is a school located in Rukoma Sector, Kamonyi District, Rwanda.",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Rukoma Sector",
        addressRegion: "Kamonyi District",
        addressCountry: "RW",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: "EP APPEC Remera Rukoma E-Learning Platform",
      url: siteUrl,
      publisher: {
        "@id": `${siteUrl}/#school`,
      },
      creator: {
        "@type": "Person",
        name: "IT GILBERT NDORIMANA",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
          }}
        />
        {children}
      </body>
    </html>
  );
}

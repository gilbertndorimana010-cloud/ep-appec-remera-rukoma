import DosAcademicDashboard from "./dos/academic-dashboard";
import Image from "next/image";

type LeadershipRole = "headteacher" | "dos";

export default function LeadershipDashboard({
  role,
}: {
  role: LeadershipRole;
}) {
  const isHeadteacher = role === "headteacher";
  const title = isHeadteacher ? "Headteacher Dashboard" : "DOS Dashboard";
  const description = isHeadteacher
    ? "School leadership and administration."
    : "Academic supervision, class performance and examination results.";

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "32px 20px",
        background: "#f4f7fb",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <header
          style={{
            background: "#123c69",
            color: "#fff",
            padding: 28,
            borderRadius: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <Image src="/school-logo.png" alt="EP APPEC Remera Rukoma school logo" width={64} height={65} style={{ objectFit: "contain" }} />
            <div>
              <h1 style={{ margin: 0, fontSize: 26 }}>
                EP APPEC Remera Rukoma
              </h1>
              <p style={{ marginBottom: 0 }}>{title}</p>
            </div>
          </div>
        </header>

        <section
          style={{
            background: "#fff",
            marginTop: 24,
            padding: 28,
            borderRadius: 12,
            boxShadow: "0 4px 18px rgba(0,0,0,0.05)",
          }}
        >
          <h2 style={{ color: "#123c69", marginTop: 0 }}>Welcome</h2>
          <p style={{ color: "#475569" }}>{description}</p>

          {isHeadteacher ? (
            <p style={{ color: "#64748b", fontSize: 14 }}>
              Your leadership portal is ready for the next stage of setup.
            </p>
          ) : (
            <DosAcademicDashboard />
          )}
        </section>

        <p
          style={{
            textAlign: "center",
            color: "#64748b",
            fontSize: 12,
            marginTop: 32,
          }}
        >
          Developed by IT GILBERT NDORIMANA
        </p>
      </div>
    </main>
  );
}

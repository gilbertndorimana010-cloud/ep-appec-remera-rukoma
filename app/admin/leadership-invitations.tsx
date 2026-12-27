"use client";

import { useState } from "react";

type Role = "headteacher" | "dos";

export default function LeadershipInvitations() {
  const [loading, setLoading] = useState<Role | null>(null);
  const [links, setLinks] = useState<Partial<Record<Role, string>>>({});
  const [error, setError] = useState("");

  async function generate(role: Role) {
    setLoading(role);
    setError("");
    setLinks((previous) => ({ ...previous, [role]: undefined }));

    try {
      const response = await fetch("/api/leadership/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to generate invitation.");
      }

      setLinks((previous) => ({
        ...previous,
        [role]: result.activationUrl,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setLoading(null);
    }
  }

  async function copyLink(role: Role) {
    const link = links[role];
    if (!link) return;

    try {
      await navigator.clipboard.writeText(link);
      alert("Invitation link copied. Share it privately with the staff member.");
    } catch {
      setError("Could not copy automatically. Select and copy the displayed link.");
    }
  }

  const leaders: { role: Role; title: string; phone: string }[] = [
    { role: "headteacher", title: "Headteacher — KALISA Jean Baptiste", phone: "0788598431" },
    { role: "dos", title: "DOS — CYUZUZO Gisele", phone: "0789963209" },
  ];

  return (
    <section
      style={{
        background: "white",
        padding: "28px",
        borderRadius: "12px",
        boxShadow: "0 3px 15px rgba(0,0,0,0.06)",
        marginBottom: "30px",
      }}
    >
      <h2 style={{ color: "#123c69", marginTop: 0 }}>
        Leadership Account Invitations
      </h2>

      <p style={{ color: "#666", lineHeight: 1.6 }}>
        Generate a private, one-time activation link for each school leader.
        Each person will use the link to choose their own password.
        Links expire after 24 hours.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
          gap: "18px",
          marginTop: "20px",
        }}
      >
        {leaders.map((leader) => (
          <div
            key={leader.role}
            style={{
              border: "1px solid #e5e7eb",
              borderRadius: "10px",
              padding: "20px",
            }}
          >
            <h3 style={{ color: "#123c69", marginTop: 0 }}>
              {leader.title}
            </h3>

            <p style={{ color: "#666", marginBottom: "16px" }}>
              Phone: {leader.phone}
            </p>

            <button
              type="button"
              disabled={loading !== null}
              onClick={() => generate(leader.role)}
              style={{
                width: "100%",
                padding: "12px",
                border: 0,
                borderRadius: "7px",
                background: loading === leader.role ? "#8495a8" : "#123c69",
                color: "white",
                fontWeight: 600,
                cursor: loading !== null ? "not-allowed" : "pointer",
              }}
            >
              {loading === leader.role ? "Generating..." : "Generate Activation Link"}
            </button>

            {links[leader.role] && (
              <div style={{ marginTop: "16px" }}>
                <p style={{ color: "#166534", fontSize: "13px" }}>
                  Invitation generated. Share it privately within 24 hours.
                </p>

                <textarea
                  readOnly
                  value={links[leader.role]}
                  rows={3}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "10px",
                    border: "1px solid #ccd5df",
                    borderRadius: "6px",
                    overflowWrap: "anywhere",
                  }}
                />

                <button
                  type="button"
                  onClick={() => copyLink(leader.role)}
                  style={{
                    width: "100%",
                    marginTop: "8px",
                    padding: "10px",
                    border: "1px solid #123c69",
                    borderRadius: "7px",
                    background: "white",
                    color: "#123c69",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Copy Invitation Link
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" style={{
          marginTop: "18px",
          padding: "12px",
          borderRadius: "7px",
          color: "#b42318",
          background: "#fef3f2",
        }}>
          {error}
        </p>
      )}
    </section>
  );
}

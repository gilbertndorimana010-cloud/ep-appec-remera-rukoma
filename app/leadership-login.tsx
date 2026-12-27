"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

type LeadershipRole = "headteacher" | "dos";

export default function LeadershipLogin({
  role,
}: {
  role: LeadershipRole;
}) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const title = role === "headteacher" ? "Headteacher Portal" : "DOS Portal";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/leadership/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password, role }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setError(result.error || "Unable to sign in.");
        return;
      }

      router.push(`/${role}`);
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        background: "#f4f7fb",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 430,
          background: "#fff",
          padding: 40,
          borderRadius: 12,
          boxShadow: "0 8px 30px rgba(0,0,0,0.08)",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            margin: "0 auto 18px",
            borderRadius: "50%",
            background: "#123c69",
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 20,
            fontWeight: 700,
          }}
        >
          <Image src="/school-logo.png" alt="EP APPEC Remera Rukoma school logo" width={64} height={65} style={{ objectFit: "contain" }} />
        </div>

        <h1 style={{ textAlign: "center", color: "#123c69", fontSize: 23 }}>
          EP APPEC Remera Rukoma
        </h1>
        <p style={{ textAlign: "center", color: "#64748b", marginBottom: 28 }}>
          {title}
        </p>

        <form onSubmit={handleSubmit}>
          <label style={{ display: "block", marginBottom: 8, fontWeight: 600 }}>
            Phone number
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="Enter your registered phone number"
            required
            autoComplete="username"
            style={{
              width: "100%",
              padding: 13,
              border: "1px solid #cbd5e1",
              borderRadius: 7,
              marginBottom: 18,
              boxSizing: "border-box",
              fontSize: 15,
            }}
          />

          <label style={{ display: "block", marginBottom: 8, fontWeight: 600 }}>
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
            autoComplete="current-password"
            style={{
              width: "100%",
              padding: 13,
              border: "1px solid #cbd5e1",
              borderRadius: 7,
              marginBottom: 18,
              boxSizing: "border-box",
              fontSize: 15,
            }}
          />

          {error && (
            <p style={{ color: "#b91c1c", fontSize: 14 }}>{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: 14,
              background: "#123c69",
              color: "#fff",
              border: 0,
              borderRadius: 7,
              fontSize: 16,
              fontWeight: 600,
              cursor: loading ? "wait" : "pointer",
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p
          style={{
            textAlign: "center",
            color: "#64748b",
            fontSize: 12,
            marginTop: 28,
          }}
        >
          Developed by IT GILBERT NDORIMANA
        </p>
      </section>
    </main>
  );
}

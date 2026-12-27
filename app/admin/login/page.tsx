"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../utils/supabase/client";
import Image from "next/image";

export default function AdminLoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (loginError) {
      setError("Invalid email or password.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/role", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      const destinations: Record<string, string> = {
        admin: "/admin",
        headteacher: "/headteacher",
        dos: "/dos",
      };

      const destination = response.ok
        ? destinations[result.role]
        : undefined;

      if (!destination) {
        await supabase.auth.signOut();
        setError(
          "This account does not have Administrator, Headteacher or DOS access."
        );
        setLoading(false);
        return;
      }

      router.replace(destination);
      router.refresh();
    } catch {
      await supabase.auth.signOut();
      setError("Unable to verify your account. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        background: "#f4f7fb",
        fontFamily: "Arial, sans-serif",
        padding: "20px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "#ffffff",
          padding: "40px",
          borderRadius: "12px",
          boxShadow: "0 4px 20px rgba(0,0,0,0.1)",
        }}
      >
        <div
          style={{
            textAlign: "center",
            marginBottom: "30px",
          }}
        >
          <div
            style={{
              width: "64px",
              height: "64px",
              margin: "0 auto 15px",
              borderRadius: "50%",
              background: "#123c69",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "22px",
              fontWeight: "bold",
            }}
          >
            <Image src="/school-logo.png" alt="EP APPEC Remera Rukoma school logo" width={64} height={65} style={{ objectFit: "contain" }} />
          </div>

          <h1
            style={{
              margin: "10px 0 5px",
              color: "#123c69",
              fontSize: "26px",
            }}
          >
            EP APPEC Remera Rukoma
          </h1>

          <p style={{ color: "#666", margin: 0 }}>
            Administrator & Leadership Login
          </p>
        </div>

        <form onSubmit={handleLogin}>
          <label
            htmlFor="admin-email"
            style={{
              display: "block",
              marginBottom: "8px",
              fontWeight: "bold",
              color: "#333",
            }}
          >
            Email
          </label>

          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Enter your registered email"
            required
            autoComplete="email"
            style={{
              width: "100%",
              padding: "12px",
              marginBottom: "20px",
              border: "1px solid #ccc",
              borderRadius: "6px",
              boxSizing: "border-box",
              fontSize: "16px",
            }}
          />

          <label
            htmlFor="admin-password"
            style={{
              display: "block",
              marginBottom: "8px",
              fontWeight: "bold",
              color: "#333",
            }}
          >
            Password
          </label>

          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
            autoComplete="current-password"
            style={{
              width: "100%",
              padding: "12px",
              marginBottom: "20px",
              border: "1px solid #ccc",
              borderRadius: "6px",
              boxSizing: "border-box",
              fontSize: "16px",
            }}
          />

          {error && (
            <div
              style={{
                color: "#b91c1c",
                background: "#fee2e2",
                padding: "12px",
                borderRadius: "6px",
                marginBottom: "20px",
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: "13px",
              background: loading ? "#7a91a8" : "#123c69",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              fontSize: "16px",
              fontWeight: "bold",
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading ? "Verifying account..." : "Sign In"}
          </button>
        </form>

        <div
          style={{
            textAlign: "center",
            marginTop: "25px",
          }}
        >
          <a
            href="/"
            style={{
              color: "#123c69",
              textDecoration: "none",
            }}
          >
            ← Back to Website
          </a>
        </div>
      </div>
    </main>
  );
}

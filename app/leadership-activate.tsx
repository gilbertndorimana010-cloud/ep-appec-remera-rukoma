"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Props = {
  role: "headteacher" | "dos";
};

export default function LeadershipActivate({ role }: Props) {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const title = role === "headteacher" ? "Headteacher" : "Director of Studies";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token") || "");
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!token) {
      setError("The activation link is missing its token. Request a new link from the administrator.");
      return;
    }

    if (password.length < 10) {
      setError("Your password must contain at least 10 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/leadership/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Account activation failed. Please try again.");
        return;
      }

      setMessage("Your account has been activated successfully. You can now sign in using your registered phone number and new password.");
      setPassword("");
      setConfirmPassword("");
    } catch {
      setError("Unable to connect. Please check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "24px",
      background: "#f4f7fb",
      fontFamily: "Arial, sans-serif",
    }}>
      <section style={{
        width: "100%",
        maxWidth: "440px",
        background: "#ffffff",
        padding: "32px",
        borderRadius: "12px",
        boxShadow: "0 8px 30px rgba(18, 60, 105, 0.10)",
      }}>
        <h1 style={{
          color: "#123c69",
          fontSize: "25px",
          margin: "0 0 8px",
          textAlign: "center",
        }}>
          {title} Account Activation
        </h1>

        <p style={{
          color: "#5b6573",
          textAlign: "center",
          lineHeight: 1.6,
          marginBottom: "26px",
        }}>
          Create your private password to activate your school leadership account.
        </p>

        {message ? (
          <div>
            <p style={{
              color: "#166534",
              background: "#f0fdf4",
              padding: "14px",
              borderRadius: "8px",
              lineHeight: 1.6,
            }}>
              {message}
            </p>
            <Link
              href={`/${role}/login`}
              style={{
                display: "block",
                marginTop: "20px",
                padding: "13px",
                background: "#123c69",
                color: "#ffffff",
                textAlign: "center",
                borderRadius: "7px",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              Go to {title} Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label style={{ display: "block", color: "#263445", marginBottom: "8px", fontWeight: 600 }}>
              Create password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 10 characters"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "13px",
                border: "1px solid #ccd5df",
                borderRadius: "7px",
                marginBottom: "18px",
                fontSize: "15px",
              }}
            />

            <label style={{ display: "block", color: "#263445", marginBottom: "8px", fontWeight: 600 }}>
              Confirm password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Enter the same password again"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "13px",
                border: "1px solid #ccd5df",
                borderRadius: "7px",
                marginBottom: "18px",
                fontSize: "15px",
              }}
            />

            {error && (
              <p role="alert" style={{
                color: "#b42318",
                background: "#fef3f2",
                padding: "12px",
                borderRadius: "7px",
                lineHeight: 1.5,
              }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || !token}
              style={{
                width: "100%",
                padding: "14px",
                border: 0,
                borderRadius: "7px",
                background: loading || !token ? "#8495a8" : "#123c69",
                color: "#ffffff",
                fontSize: "16px",
                fontWeight: 600,
                cursor: loading || !token ? "not-allowed" : "pointer",
              }}
            >
              {loading ? "Activating account..." : "Activate Account"}
            </button>

            {!token && (
              <p style={{ color: "#b45309", fontSize: "13px", marginTop: "14px" }}>
                Waiting for the activation link token. If it does not load, ask the administrator for a new link.
              </p>
            )}
          </form>
        )}

        <p style={{
          textAlign: "center",
          color: "#667085",
          fontSize: "12px",
          marginTop: "28px",
        }}>
          EP APPEC Remera Rukoma E-Learning Platform
        </p>
        <p style={{
          textAlign: "center",
          color: "#667085",
          fontSize: "11px",
          marginTop: "8px",
        }}>
          Developed by IT GILBERT NDORIMANA
        </p>
      </section>
    </main>
  );
}

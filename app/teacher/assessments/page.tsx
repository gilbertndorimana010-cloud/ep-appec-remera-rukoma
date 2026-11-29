"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Assessment = {
  id: string;
  title: string;
  class_name: string;
  total_marks: number;
  assessment_type: string;
  scope: string;
  status: string;
  created_at: string;
  lessons?: {
    lesson_id: string;
    lessons?: {
      title: string;
      lesson_number: number;
    } | null;
  }[];
};

export default function TeacherAssessmentsPage() {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadAssessments() {
      try {
        const response = await fetch("/api/quizzes", { cache: "no-store" });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load assessments.");
        }

        setAssessments(data.quizzes || []);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Could not load assessments.");
      } finally {
        setLoading(false);
      }
    }

    loadAssessments();
  }, []);

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16, marginBottom: 28 }}>
        <div>
          <p style={{ color: "#64748b", fontWeight: 700, fontSize: 12, letterSpacing: 1 }}>TEACHER PORTAL</p>
          <h1 style={{ fontSize: 30, fontWeight: 800 }}>Assessments</h1>
          <p style={{ color: "#64748b", marginTop: 6 }}>Create and manage quizzes, tests and course assessments.</p>
        </div>
        <Link href="/teacher/assessments/review" style={{ background: "#0f766e", color: "white", padding: "12px 18px", borderRadius: 9, textDecoration: "none", fontWeight: 700 }}>
          Review Submissions
        </Link>
        <Link href="/teacher/courses/mathematics/lessons/1/quiz/add" style={{ background: "#155eef", color: "white", padding: "12px 18px", borderRadius: 9, textDecoration: "none", fontWeight: 700 }}>
          + Create Assessment
        </Link>
      </header>

      {message && <p role="alert" style={{ background: "#fef2f2", color: "#b91c1c", padding: 14, borderRadius: 8 }}>{message}</p>}

      {loading ? (
        <p>Loading assessments...</p>
      ) : assessments.length === 0 ? (
        <section style={{ padding: 36, textAlign: "center", border: "1px solid #e2e8f0", borderRadius: 12 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>No assessments yet</h2>
          <p style={{ color: "#64748b", margin: "10px 0 20px" }}>Create an assessment and save it for your learners.</p>
          <Link href="/teacher/courses/mathematics/lessons/1/quiz/add" style={{ color: "#155eef", fontWeight: 700 }}>Create your first assessment</Link>
        </section>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {assessments.map((assessment) => (
            <article key={assessment.id} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 20, background: "white" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <h2 style={{ fontSize: 19, fontWeight: 750 }}>{assessment.title}</h2>
                  <p style={{ color: "#64748b", marginTop: 5 }}>
                    {assessment.class_name || "Class not specified"} · {assessment.assessment_type || "Quiz"} · {assessment.total_marks} marks
                  </p>
                </div>
                <span style={{ background: assessment.status === "published" ? "#dcfce7" : "#fef3c7", color: assessment.status === "published" ? "#166534" : "#92400e", padding: "5px 10px", borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
                  {assessment.status === "published" ? "PUBLISHED" : "DRAFT"}
                </span>
              </div>

              <p style={{ marginTop: 12, color: "#475569", fontSize: 14 }}>
                Scope: {assessment.scope || "single"} lesson(s)
              </p>

              {assessment.lessons && assessment.lessons.length > 0 && (
                <p style={{ marginTop: 6, color: "#64748b", fontSize: 13 }}>
                  Lessons: {assessment.lessons.map((item) => item.lessons?.title || "Lesson").join(", ")}
                </p>
              )}

              <p style={{ marginTop: 10, color: "#94a3b8", fontSize: 12 }}>
                Created: {new Date(assessment.created_at).toLocaleDateString()}
              </p>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}



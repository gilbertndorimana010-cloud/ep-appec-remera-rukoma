"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type GradedAnswer = {
  questionId: string;
  question?: {
    question_text: string;
    question_type: string;
    options?: string[] | null;
    marks: number;
  } | null;
  answer: unknown;
  correct: boolean | null;
  marksAwarded: number | null;
  marksAvailable: number;
  awaitingReview: boolean;
  explanation?: string;
  teacherFeedback?: string;
};

type Attempt = {
  id: string;
  quiz_id: string;
  student_id: string;
  score: number;
  total_marks: number;
  percentage: number;
  attempt_number: number;
  submitted_at: string;
  feedback: string;
  answers: {
    submitted?: Record<string, unknown>;
    graded?: GradedAnswer[];
    pendingReview?: boolean;
  };
  quiz?: { id: string; title: string; class_name: string } | null;
  student?: { id: string; full_name: string; class_name: string } | null;
};

export default function AssessmentReviewPage() {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  const loadAttempts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/teacher/assessment-results", {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load submissions.");
      }

      setAttempts(data.results || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load submissions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAttempts();
  }, [loadAttempts]);

  async function saveMark(attempt: Attempt, answer: GradedAnswer) {
    const key = `${attempt.id}:${answer.questionId}`;
    const enteredMarks = Number(marks[key] ?? answer.marksAvailable);

    if (!Number.isFinite(enteredMarks) || enteredMarks < 0 || enteredMarks > answer.marksAvailable) {
      setMessage(`Enter a mark between 0 and ${answer.marksAvailable}.`);
      return;
    }

    setSaving(key);
    setMessage("");

    try {
      const response = await fetch("/api/teacher/assessment-results", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resultId: attempt.id,
          questionId: answer.questionId,
          marksAwarded: enteredMarks,
          feedback: feedback[key] || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not save marks.");
      }

      setMessage(`Marks saved for ${attempt.student?.full_name || "learner"}.`);
      await loadAttempts();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save marks.");
    } finally {
      setSaving("");
    }
  }

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 28 }}>
        <div>
          <p style={{ color: "#64748b", fontSize: 12, fontWeight: 700, letterSpacing: 1 }}>TEACHER PORTAL</p>
          <h1 style={{ fontSize: 30, fontWeight: 800 }}>Assessment Submissions</h1>
          <p style={{ color: "#64748b", marginTop: 6 }}>Review learner attempts, mark written answers and give feedback.</p>
        </div>
        <Link href="/teacher/assessments" style={{ color: "#155eef", fontWeight: 700, textDecoration: "none" }}>
          ← Back to Assessments
        </Link>
      </header>

      {message && <p role="status" style={{ padding: 12, background: "#eff6ff", borderRadius: 8, marginBottom: 16 }}>{message}</p>}
      {error && <p role="alert" style={{ padding: 12, background: "#fef2f2", color: "#b91c1c", borderRadius: 8 }}>{error}</p>}

      {loading ? (
        <p>Loading learner submissions...</p>
      ) : attempts.length === 0 ? (
        <section style={{ padding: 32, border: "1px solid #e2e8f0", borderRadius: 12, textAlign: "center" }}>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>No submissions yet</h2>
          <p style={{ color: "#64748b", marginTop: 8 }}>Learner attempts will appear here after they submit published assessments.</p>
        </section>
      ) : (
        <div style={{ display: "grid", gap: 18 }}>
          {attempts.map((attempt) => {
            const graded = attempt.answers?.graded || [];
            const pending = graded.filter((answer) => answer.awaitingReview).length;

            return (
              <article key={attempt.id} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 20, background: "white" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <h2 style={{ fontSize: 19, fontWeight: 750 }}>{attempt.quiz?.title || "Assessment"}</h2>
                    <p style={{ color: "#475569", marginTop: 5 }}>
                      Learner: <strong>{attempt.student?.full_name || "Unknown learner"}</strong>
                    </p>
                    <p style={{ color: "#64748b", fontSize: 13 }}>
                      Class: {attempt.student?.class_name || attempt.quiz?.class_name || "—"} · Attempt {attempt.attempt_number || 1} · {attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleString() : "Date unavailable"}
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong style={{ fontSize: 22 }}>{attempt.score}/{attempt.total_marks}</strong>
                    <p style={{ color: "#64748b", fontSize: 13 }}>{attempt.percentage}%</p>
                    <p style={{ color: pending ? "#b45309" : "#15803d", fontSize: 12, fontWeight: 700 }}>
                      {pending ? `${pending} answer(s) awaiting review` : "Review complete"}
                    </p>
                  </div>
                </div>

                <div style={{ marginTop: 18, display: "grid", gap: 12 }}>
                  {graded.map((answer, index) => {
                    const key = `${attempt.id}:${answer.questionId}`;

                    return (
                      <section key={answer.questionId} style={{ padding: 14, border: "1px solid #e2e8f0", borderRadius: 9 }}>
                        <p style={{ fontWeight: 700 }}>Question {index + 1}: {answer.question?.question_text || "Question text unavailable"}</p>
<p style={{ color: "#64748b", fontSize: 12, marginTop: 5 }}>
  Type: {answer.question?.question_type?.replace("_", " ") || "Short answer"}
</p>
                        <p style={{ marginTop: 7, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                          {String(answer.answer ?? "No answer submitted")}
                        </p>
                        <p style={{ color: "#64748b", fontSize: 13, marginTop: 6 }}>
                          {answer.awaitingReview
                            ? `Awaiting review · ${answer.marksAvailable} marks available`
                            : `Awarded: ${answer.marksAwarded ?? 0}/${answer.marksAvailable} marks`}
                        </p>

                        {answer.awaitingReview ? (
                          <div style={{ display: "grid", gap: 9, marginTop: 12 }}>
                            <label style={{ fontSize: 13, fontWeight: 700 }}>
                              Marks awarded (maximum {answer.marksAvailable})
                              <input
                                type="number"
                                min="0"
                                max={answer.marksAvailable}
                                step="0.5"
                                value={marks[key] ?? ""}
                                onChange={(event) => setMarks((old) => ({ ...old, [key]: event.target.value }))}
                                style={{ display: "block", width: "100%", padding: 10, marginTop: 5, border: "1px solid #cbd5e1", borderRadius: 7 }}
                              />
                            </label>
                            <label style={{ fontSize: 13, fontWeight: 700 }}>
                              Feedback for learner
                              <textarea
                                value={feedback[key] ?? ""}
                                onChange={(event) => setFeedback((old) => ({ ...old, [key]: event.target.value }))}
                                rows={2}
                                placeholder="Explain the mark awarded or suggest improvements..."
                                style={{ display: "block", width: "100%", padding: 10, marginTop: 5, border: "1px solid #cbd5e1", borderRadius: 7 }}
                              />
                            </label>
                            <button
                              type="button"
                              disabled={saving === key}
                              onClick={() => saveMark(attempt, answer)}
                              style={{ justifySelf: "start", padding: "10px 16px", border: 0, borderRadius: 7, background: "#155eef", color: "white", fontWeight: 700, cursor: "pointer" }}
                            >
                              {saving === key ? "Saving..." : "Save Mark"}
                            </button>
                          </div>
                        ) : answer.teacherFeedback ? (
                          <p style={{ marginTop: 9, color: "#475569", fontSize: 13 }}>
                            Teacher feedback: {answer.teacherFeedback}
                          </p>
                        ) : null}
                      </section>
                    );
                  })}
                </div>

                <p style={{ marginTop: 14, color: "#64748b", fontSize: 13 }}>
                  Overall feedback: {attempt.feedback || "No feedback yet."}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}



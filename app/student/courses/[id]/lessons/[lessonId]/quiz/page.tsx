"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Question = {
  id: string;
  question_text: string;
  question_type: "multiple_choice" | "true_false" | "short_answer";
  options: string[];
  marks: number;
  explanation?: string;
  position: number;
};

type Assessment = {
  id: string;
  status: string;
  title: string;
  instructions?: string;
  time_limit_minutes?: number;
  total_marks: number;
  assessment_type: string;
  scope: string;
  questions: Question[];
  lessons?: {
    lesson_id: string;
    lessons?: { title: string; lesson_number: number } | null;
  }[];
  lesson_id?: string;
};

type Result = {
  score: number;
  totalMarks: number;
  percentage: number;
  feedback: string;
  pendingReview: boolean;
  answers?: {
    graded?: {
      questionId: string;
      correct: boolean | null;
      marksAwarded: number | null;
      marksAvailable: number;
      awaitingReview: boolean;
      explanation: string;
    }[];
  };
};

export default function StudentQuizPage() {
  const params = useParams();
  const courseId = String(params.id);
  const lessonId = String(params.lessonId);

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadAssessments() {
      try {
        const response = await fetch("/api/quizzes", { cache: "no-store" });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load assessments.");
        }

        const available = (data.quizzes || []).filter((item: Assessment) =>
          item.status === "published" &&
          (
            item.lessons?.some((link) => String(link.lesson_id) === lessonId) ||
            String(item.lesson_id || "") === lessonId
          )
        );

        setAssessments(available);

        if (available.length > 0) {
          setSelectedId(available[0].id);
        } else {
          setMessage("No published assessment is available for this lesson.");
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Unable to load assessments.");
      } finally {
        setLoading(false);
      }
    }

    loadAssessments();
  }, [lessonId]);

  const assessment = assessments.find((item) => item.id === selectedId);
  const questions = assessment?.questions || [];

  function updateAnswer(questionId: string, value: string) {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  }

  async function submitAssessment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!assessment || submitting) return;

    const unanswered = questions.filter(
      (question) => !String(answers[question.id] ?? "").trim()
    );

    if (unanswered.length > 0) {
      setMessage(`Please answer all questions. ${unanswered.length} remaining.`);
      return;
    }

    setSubmitting(true);
    setMessage("");

    try {
      const response = await fetch("/api/quiz-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quizId: assessment.id,
          answers,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || data.message || "Could not submit assessment.");
      }

      setResult(data.result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <main className="student-lesson-page"><section className="student-lesson-content"><h2>Loading assessments...</h2></section></main>;
  }

  return (
    <main className="student-lesson-page">
      <nav className="student-lesson-navbar">
        <div className="student-lesson-logo">
          🎓 EP APPEC <span>Remera Rukoma</span>
        </div>
        <Link href={`/student/courses/${courseId}/lessons/${lessonId}`} className="teacher-content-secondary">
          Back to Lesson
        </Link>
      </nav>

      <section className="student-lesson-content">
        {result ? (
          <div className="teacher-content-card" style={{ maxWidth: 760, margin: "35px auto", padding: 28 }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 48 }}>🎉</div>
              <h1 style={{ fontSize: 28, fontWeight: 800 }}>Assessment Submitted</h1>
              <p style={{ marginTop: 8, color: "#64748b" }}>{assessment?.title}</p>
              <div style={{ padding: 25, marginTop: 22, border: "1px solid #ddd", borderRadius: 12 }}>
                <h2>Your provisional score</h2>
                <p style={{ fontSize: 38, fontWeight: 800, margin: "12px 0" }}>
                  {result.score} / {result.totalMarks}
                </p>
                <p style={{ fontSize: 24, fontWeight: 700 }}>{result.percentage}%</p>
                {result.pendingReview && (
                  <p style={{ marginTop: 12, color: "#92400e" }}>
                    Some written answers are awaiting teacher review. Your final score may change.
                  </p>
                )}
              </div>
              <p style={{ marginTop: 18 }}>{result.feedback}</p>
            </div>

            <h2 style={{ fontSize: 20, fontWeight: 750, marginTop: 28 }}>Answer feedback</h2>
            {questions.map((question, index) => {
              const graded = result.answers?.graded?.find(
                (item) => item.questionId === question.id
              );

              return (
                <div key={question.id} style={{ border: "1px solid #e2e8f0", borderRadius: 9, padding: 15, marginTop: 12 }}>
                  <strong>Question {index + 1}: {question.question_text}</strong>
                  <p style={{ marginTop: 8 }}>Your answer: {answers[question.id]}</p>
                  {graded?.awaitingReview ? (
                    <p style={{ color: "#92400e", marginTop: 6 }}>Awaiting teacher review</p>
                  ) : (
                    <p style={{ color: graded?.correct ? "#15803d" : "#b91c1c", fontWeight: 700, marginTop: 6 }}>
                      {graded?.correct ? "✓ Correct" : "✗ Incorrect"}
                      {" · "}{graded?.marksAwarded ?? 0}/{graded?.marksAvailable ?? question.marks} marks
                    </p>
                  )}
                  {graded?.explanation && <p style={{ marginTop: 7, color: "#475569" }}>Explanation: {graded.explanation}</p>}
                </div>
              );
            })}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
              <Link href="/student/performance" className="teacher-content-primary">View My Performance</Link>
              <Link href={`/student/courses/${courseId}/lessons/${lessonId}`} className="teacher-content-secondary">Back to Lesson</Link>
            </div>
          </div>
        ) : assessments.length === 0 ? (
          <div className="teacher-content-empty">
            <div className="teacher-content-empty-icon">QUIZ</div>
            <h2>No Assessment Available</h2>
            <p>{message || "Your teacher has not published an assessment for this lesson yet."}</p>
          </div>
        ) : (
          <>
            <div className="student-lesson-header">
              <span>EP APPEC · LEARNER ASSESSMENTS</span>
              <h1>{assessment?.title || "Available Assessments"}</h1>
              {assessment?.instructions && <p>{assessment.instructions}</p>}
              <p>
                Questions: {questions.length} · Total marks: {assessment?.total_marks}
                {assessment?.time_limit_minutes ? ` · Time limit: ${assessment.time_limit_minutes} minutes` : ""}
              </p>
              {assessment?.lessons?.length ? (
                <p style={{ marginTop: 8 }}>
                  Covers: {assessment.lessons.map((item) => item.lessons?.title || "Lesson").join(", ")}
                </p>
              ) : null}
            </div>

            {assessments.length > 1 && (
              <div className="teacher-content-card" style={{ marginBottom: 18 }}>
                <label htmlFor="assessment-choice"><strong>Available assessments</strong></label>
                <select
                  id="assessment-choice"
                  value={selectedId}
                  onChange={(event) => {
                    setSelectedId(event.target.value);
                    setAnswers({});
                    setMessage("");
                  }}
                  style={{ display: "block", width: "100%", padding: 12, marginTop: 9, borderRadius: 8 }}
                >
                  {assessments.map((item) => (
                    <option key={item.id} value={item.id}>{item.title}</option>
                  ))}
                </select>
              </div>
            )}

            <form onSubmit={submitAssessment}>
              {questions.map((question, index) => (
                <div key={question.id} className="teacher-content-card" style={{ marginBottom: 18, padding: 20 }}>
                  <h2>Question {index + 1} <span style={{ fontSize: 13, color: "#64748b" }}>({question.marks} marks)</span></h2>
                  <p style={{ marginTop: 10, fontWeight: 600 }}>{question.question_text}</p>

                  {question.question_type === "short_answer" ? (
                    <textarea
                      value={answers[question.id] || ""}
                      onChange={(event) => updateAnswer(question.id, event.target.value)}
                      rows={4}
                      placeholder="Write your answer here..."
                      required
                      style={{ width: "100%", padding: 12, marginTop: 14, border: "1px solid #cbd5e1", borderRadius: 8 }}
                    />
                  ) : (
                    <div style={{ marginTop: 14 }}>
                      {(question.options || (question.question_type === "true_false" ? ["True", "False"] : [])).map((option, optionIndex) => (
                        <label key={optionIndex} style={{ display: "flex", gap: 10, alignItems: "center", padding: 12, marginBottom: 9, border: "1px solid #ddd", borderRadius: 8, cursor: "pointer" }}>
                          <input
                            type="radio"
                            name={question.id}
                            value={String(optionIndex)}
                            checked={answers[question.id] === String(optionIndex)}
                            onChange={() => updateAnswer(question.id, String(optionIndex))}
                          />
                          {String.fromCharCode(65 + optionIndex)}. {option}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {message && <p role="alert" style={{ color: "#b91c1c", marginBottom: 15 }}>{message}</p>}

              <div className="teacher-content-form-actions">
                <Link href={`/student/courses/${courseId}/lessons/${lessonId}`} className="teacher-content-secondary">Cancel</Link>
                <button type="submit" disabled={submitting} className="teacher-content-primary">
                  {submitting ? "Submitting..." : "Submit Assessment"}
                </button>
              </div>
            </form>
          </>
        )}
      </section>

      <footer className="teacher-content-footer">
        <strong>EP APPEC Remera Rukoma</strong>
        <span>E-Learning Platform · © 2026</span>
      </footer>
    </main>
  );
}



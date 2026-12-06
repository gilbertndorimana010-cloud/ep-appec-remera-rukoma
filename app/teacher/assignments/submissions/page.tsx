"use client";

import { useEffect, useState } from "react";

type Student = {
  id: string;
  full_name: string | null;
  class_name: string | null;
};

type QuestionReview = {
  id: string;
  question_text: string;
  question_type: string;
  options: string[];
  marks: number;
  marking: {
    marking_mode: string;
    correct_answer: unknown;
    accepted_answers: unknown[];
    explanation: string | null;
  } | null;
  student_answer: {
    answer: unknown;
    auto_score: number;
    manual_score: number | null;
    is_correct: boolean | null;
    awaiting_review: boolean;
    feedback: string | null;
  } | null;
};

type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  answer: string | null;
  submitted_at: string;
  score: number | null;
  feedback: string | null;
  status: string;
  attachment_name: string | null;
  attachment_path: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
  student: Student;
  questions?: QuestionReview[];
};

type Assignment = {
  id: string;
  title: string;
  instructions: string;
  due_date: string | null;
  results_released: boolean;
  subject: {
    class_name: string;
    subject_name: string;
    max_marks: number;
  };
};

type MarkForm = {
  score: string;
  feedback: string;
  status: string;
};

export default function ReviewSubmissionsPage() {
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [marks, setMarks] = useState<Record<string, MarkForm>>({});
  const [questionMarks, setQuestionMarks] = useState<Record<string, string>>({});
  const [questionFeedback, setQuestionFeedback] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadSubmissions() {
      const assignmentId = new URLSearchParams(window.location.search)
        .get("assignment_id");

      if (!assignmentId) {
        setError("The homework ID is missing. Please return to Homework and Exercises and select Review Submissions again.");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/teacher/assignments/submissions?assignment_id=${encodeURIComponent(assignmentId)}`,
          { cache: "no-store" }
        );
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Could not load student submissions.");
        }

        setAssignment(result.assignment);
        setSubmissions(result.submissions || []);

        const initialMarks: Record<string, MarkForm> = {};
        for (const item of result.submissions || []) {
          initialMarks[item.id] = {
            score: item.score === null ? "" : String(item.score),
            feedback: item.feedback || "",
            status: item.status === "returned" ? "returned" : "graded",
          };
        }
        setMarks(initialMarks);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load submissions.");
      } finally {
        setLoading(false);
      }
    }

    void loadSubmissions();
  }, []);

  async function toggleResultsRelease() {
    if (!assignment) return;

    setSavingId("results-release");
    setMessage("");
    setError("");

    try {
      const nextValue = !assignment.results_released;
      const response = await fetch("/api/teacher/assignments/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignment_id: assignment.id,
          results_released: nextValue,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update results visibility.");
      }

      setAssignment((previous) =>
        previous ? { ...previous, results_released: nextValue } : previous
      );
      setMessage(nextValue ? "Results released to students." : "Results hidden from students.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update results visibility.");
    } finally {
      setSavingId(null);
    }
  }

  function updateMark(id: string, field: keyof MarkForm, value: string) {
    setMarks((previous) => ({
      ...previous,
      [id]: {
        ...(previous[id] || { score: "", feedback: "", status: "graded" }),
        [field]: value,
      },
    }));
  }

  async function saveMark(submission: Submission) {
    const mark = marks[submission.id];

    if (!mark || mark.score.trim() === "") {
      setMessage("Please enter a mark before saving.");
      return;
    }

    setSavingId(submission.id);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/teacher/assignments/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignment_id: submission.assignment_id,
          submission_id: submission.id,
          score: mark.score,
          feedback: mark.feedback,
          status: mark.status,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save the mark.");
      }

      setSubmissions((previous) =>
        previous.map((item) =>
          item.id === submission.id
            ? {
                ...item,
                score: result.submission.score,
                feedback: result.submission.feedback,
                status: result.submission.status,
              }
            : item
        )
      );

      setMessage(`Mark saved for ${submission.student.full_name || "student"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the mark.");
    } finally {
      setSavingId(null);
    }
  }

  async function saveQuestionMarks(submission: Submission) {
    const pending = (submission.questions || []).filter(
      (question) => question.student_answer?.awaiting_review
    );

    const question_marks = pending
      .filter((question) => {
        const key = `${submission.id}:${question.id}`;
        return (questionMarks[key] || "").trim() !== "";
      })
      .map((question) => {
        const key = `${submission.id}:${question.id}`;
        return {
          question_id: question.id,
          manual_score: Number(questionMarks[key]),
          feedback: questionFeedback[key] || "",
          max_marks: Number(question.marks),
        };
      });

    if (question_marks.length === 0) {
      setMessage("Enter at least one question mark before saving.");
      return;
    }

    const invalid = question_marks.some(
      (item) =>
        !Number.isFinite(item.manual_score) ||
        item.manual_score < 0 ||
        item.manual_score > item.max_marks ||
        item.feedback.length > 3000
    );

    if (invalid) {
      setError("Check the question marks and feedback. Marks must be between zero and each question's maximum.");
      return;
    }

    setSavingId(submission.id);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/teacher/assignments/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignment_id: submission.assignment_id,
          submission_id: submission.id,
          question_marks: question_marks.map(({ question_id, manual_score, feedback }) => ({
            question_id,
            manual_score,
            feedback,
          })),
          feedback: marks[submission.id]?.feedback || "",
          status: marks[submission.id]?.status || "graded",
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save question marks.");
      }

      const savedMap = new Map(
        question_marks.map((item) => [item.question_id, item])
      );

      setSubmissions((previous) =>
        previous.map((item) =>
          item.id === submission.id
            ? {
                ...item,
                score: result.submission.score,
                feedback: result.submission.feedback,
                status: result.submission.status,
                questions: (item.questions || []).map((question) => {
                  const saved = savedMap.get(question.id);
                  if (!saved || !question.student_answer) return question;

                  return {
                    ...question,
                    student_answer: {
                      ...question.student_answer,
                      manual_score: saved.manual_score,
                      awaiting_review: false,
                      feedback: saved.feedback || null,
                    },
                  };
                }),
              }
            : item
        )
      );

      setMessage(result.message || "Question marks saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save question marks.");
    } finally {
      setSavingId(null);
    }
  }

  async function openStudentFile(submission: Submission) {
    if (!assignment || !submission.attachment_path) return;

    setOpeningId(submission.id);
    setMessage("");
    setError("");

    try {
      const params = new URLSearchParams({
        assignment_id: assignment.id,
        path: submission.attachment_path,
      });

      const response = await fetch(
        `/api/teacher/assignments/files/download?${params.toString()}`
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not open the student's file.");
      }

      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the file.");
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "30px 20px", color: "#172033" }}>
      <header style={{ marginBottom: 28 }}>
        <a href="/teacher/assignments" style={{ color: "#155eef", fontWeight: 700, textDecoration: "none" }}>
          Back to Homework and Exercises
        </a>
        <p style={{ color: "#64748b", fontSize: 12, fontWeight: 800, letterSpacing: 1, marginTop: 20 }}>
          EP APPEC REMERA RUKOMA
        </p>
        <h1 style={{ fontSize: 30, fontWeight: 800 }}>Review Student Submissions</h1>
        <p style={{ color: "#64748b", marginTop: 8 }}>
          View students' work, mark their answers and provide feedback.
        </p>
      </header>

      {message && (
        <div role="status" style={{ padding: 14, borderRadius: 10, background: "#eff6ff", color: "#1e40af", marginBottom: 20 }}>
          {message}
        </div>
      )}

      {error && (
        <div role="alert" style={{ padding: 14, borderRadius: 10, background: "#fef2f2", color: "#b91c1c", marginBottom: 20 }}>
          {error}
        </div>
      )}

      {loading ? (
        <p>Loading student submissions...</p>
      ) : assignment ? (
        <>
          <section style={{ border: "1px solid #e2e8f0", borderRadius: 14, padding: 22, marginBottom: 24, background: "white" }}>
            <p style={{ color: "#155eef", fontSize: 13, fontWeight: 800 }}>
              {assignment.subject.class_name} - {assignment.subject.subject_name}
            </p>
            <h2 style={{ fontSize: 23, fontWeight: 800, marginTop: 7 }}>
              {assignment.title}
            </h2>
            <p style={{ color: "#64748b", fontSize: 14, marginTop: 10 }}>
              Maximum marks: {assignment.subject.max_marks}
            </p>
            <p style={{ color: "#64748b", fontSize: 14, marginTop: 5 }}>
              Deadline: {assignment.due_date ? new Date(assignment.due_date).toLocaleString() : "No deadline set"}
            </p>
            <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, marginTop: 14 }}>
              {assignment.instructions}
            </p>
            <div style={{ marginTop: 18 }}>
              <button
                type="button"
                disabled={savingId === "results-release"}
                onClick={toggleResultsRelease}
                style={buttonStyle}
              >
                {savingId === "results-release"
                  ? "Saving..."
                  : assignment.results_released
                    ? "Hide Results from Students"
                    : "Release Results to Students"}
              </button>
              <p style={{ color: "#64748b", fontSize: 13, marginTop: 8 }}>
                Results are currently {assignment.results_released ? "visible" : "hidden"} to students.
              </p>
            </div>
          </section>

          <section>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
              <h2 style={{ fontSize: 22, fontWeight: 800 }}>Student Submissions</h2>
              <span style={{ color: "#64748b", fontSize: 14, fontWeight: 700 }}>
                {submissions.length} submission{submissions.length === 1 ? "" : "s"}
              </span>
            </div>

            {submissions.length === 0 ? (
              <div style={{ padding: 28, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, textAlign: "center" }}>
                <h3 style={{ fontSize: 18, fontWeight: 800, color: "#334155" }}>
                  No student submissions yet
                </h3>
                <p style={{ color: "#64748b", marginTop: 9, lineHeight: 1.6 }}>
                  When students in {assignment.subject.class_name} submit their homework, their answers will appear here for you to review and mark.
                </p>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 18 }}>
                {submissions.map((submission) => {
                  const mark = marks[submission.id] || {
                    score: "",
                    feedback: "",
                    status: "graded",
                  };

                  return (
                    <article key={submission.id} style={{ border: "1px solid #e2e8f0", borderRadius: 14, padding: 22, background: "white" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                        <div>
                          <h3 style={{ fontSize: 19, fontWeight: 800 }}>
                            {submission.student.full_name || "Student"}
                          </h3>
                          <p style={{ color: "#64748b", fontSize: 13, marginTop: 5 }}>
                            Class: {submission.student.class_name || assignment.subject.class_name}
                          </p>
                        </div>
                        <span style={{ padding: "6px 10px", borderRadius: 20, background: submission.status === "graded" || submission.status === "returned" ? "#dcfce7" : "#fef3c7", color: submission.status === "graded" || submission.status === "returned" ? "#166534" : "#92400e", fontSize: 12, fontWeight: 800 }}>
                          {submission.status || "Submitted"}
                        </span>
                      </div>

                      <p style={{ color: "#64748b", fontSize: 13, marginTop: 12 }}>
                        Submitted: {new Date(submission.submitted_at).toLocaleString()}
                      </p>

                      <div style={{ marginTop: 18 }}>
                        <h4 style={{ fontWeight: 800, marginBottom: 8 }}>Student's Answer</h4>
                        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, padding: 14, borderRadius: 9, background: "#f8fafc", color: "#334155", minHeight: 55 }}>
                          {submission.answer || "No written answer provided."}
                        </div>
                      </div>

                      {submission.attachment_path && submission.attachment_name && (
                        <div style={{ marginTop: 14 }}>
                          <p style={{ color: "#475569", fontSize: 14, marginBottom: 8 }}>
                            Attached file: {submission.attachment_name}
                          </p>
                          <button type="button" disabled={openingId === submission.id} onClick={() => openStudentFile(submission)} style={secondaryButtonStyle}>
                            {openingId === submission.id ? "Opening..." : "Open Student Attachment"}
                          </button>
                        </div>
                      )}

                      {submission.questions && submission.questions.length > 0 && (
                        <div style={{ borderTop: "1px solid #e2e8f0", marginTop: 22, paddingTop: 20 }}>
                          <h4 style={{ fontSize: 17, fontWeight: 800, marginBottom: 14 }}>
                            Online Questions and Answers
                          </h4>
                          <div style={{ display: "grid", gap: 14 }}>
                            {submission.questions.map((question, index) => {
                              const answer = question.student_answer;
                              const key = `${submission.id}:${question.id}`;
                              const answerText = answer?.answer == null
                                ? "No answer submitted."
                                : typeof answer.answer === "string"
                                  ? answer.answer
                                  : JSON.stringify(answer.answer);

                              return (
                                <div key={question.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 16, background: "#f8fafc" }}>
                                  <p style={{ fontWeight: 800, color: "#1e293b" }}>
                                    Question {index + 1}: {question.question_text}
                                  </p>
                                  <p style={{ color: "#64748b", fontSize: 13, marginTop: 5 }}>
                                    {question.question_type.replace("_", " ")} · {question.marks} marks
                                  </p>

                                  {question.options?.length > 0 && (
                                    <div style={{ marginTop: 9, color: "#475569", fontSize: 14 }}>
                                      {question.options.map((option, optionIndex) => (
                                        <p key={optionIndex}>{optionIndex + 1}. {option}</p>
                                      ))}
                                    </div>
                                  )}

                                  <div style={{ marginTop: 12, padding: 12, background: "white", borderRadius: 8 }}>
                                    <strong>Student's answer:</strong>
                                    <p style={{ whiteSpace: "pre-wrap", marginTop: 6, color: "#334155" }}>
                                      {answerText}
                                    </p>
                                  </div>

                                  {answer ? (
                                    answer.awaiting_review ? (
                                      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                                        <label style={{ display: "grid", gap: 6, fontWeight: 700 }}>
                                          Teacher's mark (out of {question.marks})
                                          <input
                                            type="number"
                                            min="0"
                                            max={question.marks}
                                            step="any"
                                            value={questionMarks[key] || ""}
                                            onChange={(event) => setQuestionMarks((previous) => ({ ...previous, [key]: event.target.value }))}
                                            placeholder="Enter mark"
                                            style={inputStyle}
                                          />
                                        </label>
                                        <label style={{ display: "grid", gap: 6, fontWeight: 700 }}>
                                          Feedback for this answer
                                          <textarea
                                            rows={2}
                                            maxLength={3000}
                                            value={questionFeedback[key] || ""}
                                            onChange={(event) => setQuestionFeedback((previous) => ({ ...previous, [key]: event.target.value }))}
                                            placeholder="Explain the mark or give corrections..."
                                            style={inputStyle}
                                          />
                                        </label>
                                      </div>
                                    ) : (
                                      <p style={{ marginTop: 12, color: "#166534", fontWeight: 700 }}>
                                        Question mark: {Number(answer.auto_score || 0) + Number(answer.manual_score || 0)} / {question.marks} (Automatic: {answer.auto_score}, Teacher: {answer.manual_score ?? 0})
                                        {answer.is_correct === true ? " · Correct" : answer.is_correct === false ? " · Incorrect" : ""}
                                      </p>
                                    )
                                  ) : (
                                    <p style={{ marginTop: 10, color: "#92400e" }}>No answer record found for this question.</p>
                                  )}

                                  {answer?.feedback && (
                                    <p style={{ marginTop: 8, color: "#475569", fontSize: 14 }}>
                                      Feedback: {answer.feedback}
                                    </p>
                                  )}
                                  {question.marking?.explanation && (
                                    <p style={{ marginTop: 8, color: "#475569", fontSize: 14 }}>
                                      Answer explanation: {question.marking.explanation}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {submission.questions.some((question) => question.student_answer?.awaiting_review) && (
                            <button
                              type="button"
                              disabled={savingId === submission.id}
                              onClick={() => saveQuestionMarks(submission)}
                              style={{ ...buttonStyle, marginTop: 14 }}
                            >
                              {savingId === submission.id ? "Saving Question Marks..." : "Save Question Marks"}
                            </button>
                          )}
                        </div>
                      )}

                      <div style={{ display: submission.questions?.length ? "none" : "block", borderTop: "1px solid #e2e8f0", marginTop: 22, paddingTop: 20 }}>
                        <h4 style={{ fontSize: 17, fontWeight: 800, marginBottom: 14 }}>
                          Mark Student Work
                        </h4>

                        <div style={{ display: "grid", gap: 14 }}>
                          <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
                            Score (out of {assignment.subject.max_marks})
                            <input type="number" min="0" max={assignment.subject.max_marks} step="any" value={mark.score} onChange={(event) => updateMark(submission.id, "score", event.target.value)} placeholder="Enter student's mark" style={inputStyle} />
                          </label>

                          <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
                            Feedback for student
                            <textarea rows={3} maxLength={5000} value={mark.feedback} onChange={(event) => updateMark(submission.id, "feedback", event.target.value)} placeholder="Write feedback or corrections for the student..." style={inputStyle} />
                          </label>

                          <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
                            Marking status
                            <select value={mark.status} onChange={(event) => updateMark(submission.id, "status", event.target.value)} style={inputStyle}>
                              <option value="graded">Graded</option>
                              <option value="returned">Return to student</option>
                            </select>
                          </label>

                          <div>
                            <button type="button" disabled={savingId === submission.id} onClick={() => saveMark(submission)} style={buttonStyle}>
                              {savingId === submission.id ? "Saving Mark..." : "Save Mark and Feedback"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: 12,
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 15,
  background: "white",
  color: "#172033",
};

const buttonStyle: React.CSSProperties = {
  padding: "12px 20px",
  border: 0,
  borderRadius: 8,
  background: "#155eef",
  color: "white",
  fontWeight: 800,
  cursor: "pointer",
};

const secondaryButtonStyle: React.CSSProperties = {
  padding: "10px 16px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  background: "#f8fafc",
  color: "#334155",
  fontWeight: 700,
  cursor: "pointer",
};

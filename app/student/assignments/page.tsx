"use client";

import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { useCallback, useEffect, useState } from "react";

type Submission = {
  id: string;
  answer: string | null;
  submitted_at: string | null;
  score: number | null;
  feedback: string | null;
  status: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_size?: number | null;
};

type Assignment = {
  id: string;
  title: string;
  description: string | null;
  instructions: string;
  due_date: string | null;
  subject_name: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type?: string | null;
  attachment_size?: number | null;
  submission: Submission | null;
};

export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [student, setStudent] = useState<{ full_name: string; class_name: string } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const loadAssignments = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/student/assignments", {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load assignments.");
      }

      setStudent(result.student || null);
      setAssignments(result.assignments || []);

      const savedAnswers: Record<string, string> = {};
      for (const item of result.assignments || []) {
        savedAnswers[item.id] = item.submission?.answer || "";
      }
      setAnswers(savedAnswers);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load assignments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  async function submitAnswer(assignmentId: string) {
    const answer = (answers[assignmentId] || "").trim();
    const selectedFile = files[assignmentId] || null;

    if (!answer && !selectedFile) {
      setMessage("Please write an answer or choose a file to submit.");
      return;
    }

    setSaving(assignmentId);
    setMessage("");

    try {
      let attachment: Record<string, any> = {};

      if (selectedFile) {
        const preparation = await fetch("/api/student/assignments/files", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assignment_id: assignmentId,
            file_name: selectedFile.name,
            file_type: selectedFile.type,
            file_size: selectedFile.size,
          }),
        });

        const details = await preparation.json();
        if (!preparation.ok) {
          throw new Error(details.error || "Could not prepare the file upload.");
        }

        const supabase = createClient();
        const { error: uploadError } = await supabase.storage
          .from("assignment-files")
          .uploadToSignedUrl(details.path, details.token, selectedFile);

        if (uploadError) throw uploadError;

        attachment = {
          attachment_path: details.path,
          attachment_name: details.file_name,
          attachment_type: details.file_type,
          attachment_size: details.file_size,
        };
      }

      const response = await fetch("/api/student/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignment_id: assignmentId,
          answer,
          ...attachment,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Your homework could not be submitted.");
      }

      setFiles((previous) => ({ ...previous, [assignmentId]: null }));
      setMessage("Your homework has been submitted successfully.");
      await loadAssignments();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Submission failed.");
    } finally {
      setSaving(null);
    }
  }
  async function openAttachment(assignmentId: string, path: string) {
    setMessage("");
    try {
      const query = new URLSearchParams({ assignment_id: assignmentId, path });
      const response = await fetch(`/api/student/assignments/files/download?${query.toString()}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not open this attachment.");
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not open attachment.");
    }
  }

  return (
    <main className="student-feature-page">
      <nav className="student-feature-navbar">
        <Link href="/student" className="student-feature-logo">
          <div>EP</div>
          <span>
            <strong>EP APPEC</strong>
            Remera Rukoma
          </span>
        </Link>

        <div className="student-feature-nav">
          <Link href="/student">Home</Link>
          <Link href="/student/courses">My Courses</Link>
          <Link href="/student/assignments">Assignments</Link>
          <Link href="/">Logout</Link>
        </div>
      </nav>

      <section className="student-feature-hero">
        <span>STUDENT LEARNING PLATFORM</span>
        <h1>Your Assignments</h1>
        <p>
          Complete your academic activities and keep track of
          the work assigned by your teacher.
        </p>
        {student && (
          <p style={{ marginTop: 12, fontWeight: 700 }}>
            {student.full_name} | {student.class_name}
          </p>
        )}
      </section>

      <section className="student-feature-content">
        <div className="feature-page-heading">
          <span>ACADEMIC WORK</span>
          <h2>Homework and Exercises</h2>
          <p>
            Your teachers' assignments, submission deadlines and feedback.
          </p>
        </div>

        {message && (
          <div role="status" style={{
            padding: 14,
            marginBottom: 20,
            borderRadius: 8,
            background: "#eff6ff",
            color: "#1e40af",
          }}>
            {message}
          </div>
        )}

        {loading ? (
          <p>Loading your assignments...</p>
        ) : assignments.length === 0 ? (
          <div style={{
            padding: 25,
            background: "#f8fafc",
            borderRadius: 12,
            textAlign: "center",
          }}>
            <h3>No homework available</h3>
            <p>Your teachers have not published any homework for your class yet.</p>
          </div>
        ) : (
          <div className="assignment-grid">
            {assignments.map((item) => {
              const submitted = Boolean(item.submission);
              const overdue = item.due_date
                ? new Date(item.due_date).getTime() < Date.now()
                : false;

              return (
                <article className="assignment-card" key={item.id}>
                  <div className="assignment-icon">HOMEWORK</div>

                  <div className="assignment-info">
                    <span className="assignment-status">
                      {submitted
                        ? "SUBMITTED"
                        : overdue
                          ? "DEADLINE PASSED"
                          : "AVAILABLE"}
                    </span>

                    <h3>{item.title}</h3>

                    {item.description && <p>{item.description}</p>}

                    <div style={{ marginTop: 12 }}>
                      <strong>Subject:</strong> {item.subject_name}
                    </div>

                    <div style={{ marginTop: 8 }}>
                      <strong>Deadline:</strong>{" "}
                      {item.due_date
                        ? new Date(item.due_date).toLocaleString()
                        : "No deadline"}
                    </div>

                    <div style={{
                      marginTop: 16,
                      padding: 14,
                      background: "#f8fafc",
                      borderRadius: 8,
                    }}>
                      <strong>Teacher's instructions</strong>
                      <p style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>
                        {item.instructions}
                      </p>
                    </div>

                    {item.attachment_path && item.attachment_name && (
                      <div style={{ marginTop: 12 }}>
                        <p>Teacher attachment: {item.attachment_name}</p>
                        <button
                          type="button"
                          onClick={() => openAttachment(item.id, item.attachment_path!)}
                          style={{ marginTop: 8, padding: "9px 14px", cursor: "pointer" }}
                        >
                          Open Teacher Attachment
                        </button>
                      </div>
                    )}

                    <label style={{
                      display: "grid",
                      gap: 8,
                      marginTop: 18,
                      fontWeight: 700,
                    }}>
                      Your answer
                      <textarea
                        rows={5}
                        maxLength={20000}
                        value={answers[item.id] || ""}
                        onChange={(event) =>
                          setAnswers((previous) => ({
                            ...previous,
                            [item.id]: event.target.value,
                          }))
                        }
                        placeholder="Write your answer here..."
                        style={{
                          width: "100%",
                          padding: 12,
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          fontSize: 15,
                        }}
                      />
                    </label>
                    <label style={{
                      display: "grid",
                      gap: 8,
                      marginTop: 16,
                      fontWeight: 700,
                    }}>
                      Attach your homework file (optional)
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png"
                        disabled={saving === item.id || item.submission?.status === "graded"}
                        onChange={(event) =>
                          setFiles((previous) => ({
                            ...previous,
                            [item.id]: event.target.files?.[0] || null,
                          }))
                        }
                        style={{
                          width: "100%",
                          padding: 10,
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          background: "#ffffff",
                        }}
                      />
                      <span style={{ fontSize: 12, fontWeight: 400 }}>
                        PDF, Word, Excel, PowerPoint, text, JPG or PNG. Maximum 25 MB.
                      </span>
                      {files[item.id] && (
                        <span style={{ fontSize: 13, color: "#1e40af" }}>
                          Selected: {files[item.id]?.name}
                        </span>
                      )}
                    </label>

                    <button
                      type="button"
                      className="assignment-btn"
                      disabled={saving === item.id || (overdue && !submitted)}
                      onClick={() => submitAnswer(item.id)}
                      style={{ marginTop: 12, cursor: "pointer" }}
                    >
                      {saving === item.id
                        ? "Submitting..."
                        : submitted
                          ? "Update My Answer"
                          : "Submit Homework"}
                    </button>

                    {submitted && item.submission && (
                      <div style={{
                        marginTop: 18,
                        padding: 14,
                        background: "#f0fdf4",
                        borderRadius: 8,
                      }}>
                        <strong>Your submission</strong>
                        {item.submission.attachment_path && item.submission.attachment_name && (
                          <div style={{ marginTop: 10 }}>
                            <p>Submitted file: {item.submission.attachment_name}</p>
                            <button
                              type="button"
                              onClick={() => openAttachment(item.id, item.submission!.attachment_path!)}
                              style={{ marginTop: 8, padding: "9px 14px", cursor: "pointer" }}
                            >
                              Open My Submitted File
                            </button>
                          </div>
                        )}
                        <p style={{ marginTop: 8 }}>
                          Status: {item.submission.status || "Submitted"}
                        </p>
                        <p>
                          Submitted: {item.submission.submitted_at
                            ? new Date(item.submission.submitted_at).toLocaleString()
                            : "Recorded"}
                        </p>
                        <p>
                          Mark: {item.submission.score === null
                            ? "Not marked yet"
                            : item.submission.score}
                        </p>
                        {item.submission.feedback && (
                          <p style={{ marginTop: 8 }}>
                            Teacher feedback: {item.submission.feedback}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="student-feature-footer">
        <strong>EP APPEC Remera Rukoma</strong>
        <span>2026 | District Kamonyi | Sector Rukoma</span>
      </footer>
    </main>
  );
}

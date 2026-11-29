"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Assessment = {
  id: string;
  class_name: string;
  assessment_type: string;
  assessment_date: string;
  status: string;
  term_id: string;
};

type Subject = {
  id: string;
  subject_name: string;
  max_marks: number;
};

type Student = {
  id: string;
  full_name: string;
  class_name: string;
};

type Mark = {
  student_id: string;
  subject_id: string;
  marks_obtained: number | string;
  teacher_remark?: string;
};

export default function AcademicMarksPage() {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [assessmentId, setAssessmentId] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadAssessments() {
      try {
        const response = await fetch("/api/teacher/academic-marks", {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load examinations.");
        setAssessments(data.assessments || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load examinations.");
      } finally {
        setLoading(false);
      }
    }
    loadAssessments();
  }, []);

  async function loadAssessment(id: string) {
    setAssessmentId(id);
    setSubjects([]);
    setStudents([]);
    setMarks({});
    setMessage("");
    setError("");
    if (!id) return;

    setLoading(true);
    try {
      const response = await fetch(
        `/api/teacher/academic-marks?assessment_id=${encodeURIComponent(id)}`,
        { cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load examination details.");

      setSubjects(data.subjects || []);
      setStudents(data.students || []);

      const existing: Record<string, string> = {};
      (data.marks || []).forEach((mark: Mark) => {
        existing[`${mark.student_id}:${mark.subject_id}`] =
          String(mark.marks_obtained);
      });
      setMarks(existing);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load examination details.");
    } finally {
      setLoading(false);
    }
  }

  function updateMark(studentId: string, subjectId: string, value: string) {
    setMarks((previous) => ({
      ...previous,
      [`${studentId}:${subjectId}`]: value,
    }));
  }

  async function saveMarks() {
    if (!assessmentId) return;

    const entries = Object.entries(marks)
      .filter(([, value]) => value.trim() !== "")
      .map(([key, value]) => {
        const [student_id, subject_id] = key.split(":");
        return {
          student_id,
          subject_id,
          marks_obtained: Number(value),
        };
      });

    if (!entries.length) {
      setError("Enter at least one mark before saving.");
      return;
    }

    if (entries.some((item) => !Number.isFinite(item.marks_obtained))) {
      setError("Every entered mark must be a valid number.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/teacher/academic-marks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assessment_id: assessmentId,
          marks: entries,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save marks.");
      setMessage(`${data.saved_count} mark entries saved successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save marks.");
    } finally {
      setSaving(false);
    }
  }

  const selected = assessments.find((item) => item.id === assessmentId);

  return (
    <main style={{ maxWidth: 1200, margin: "0 auto", padding: "28px 18px", color: "#172033" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
        <div>
          <p style={{ color: "#64748b", fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>TEACHER PORTAL</p>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Official Examination Marks</h1>
          <p style={{ color: "#64748b", marginTop: 5 }}>Mid-term and end-of-term examination marks.</p>
        </div>
        <Link href="/teacher" style={{ color: "#155eef", fontWeight: 700 }}>Back to Dashboard</Link>
      </header>

      {error && <p role="alert" style={{ padding: 13, background: "#fef2f2", color: "#b91c1c", borderRadius: 8, marginBottom: 14 }}>{error}</p>}
      {message && <p role="status" style={{ padding: 13, background: "#ecfdf5", color: "#047857", borderRadius: 8, marginBottom: 14 }}>{message}</p>}

      <section style={{ padding: 18, border: "1px solid #e2e8f0", borderRadius: 12, marginBottom: 20 }}>
        <label htmlFor="assessment" style={{ display: "block", fontWeight: 700, marginBottom: 8 }}>Select examination</label>
        <select
          id="assessment"
          value={assessmentId}
          onChange={(event) => loadAssessment(event.target.value)}
          style={{ width: "100%", maxWidth: 520, padding: 12, border: "1px solid #cbd5e1", borderRadius: 8 }}
        >
          <option value="">Choose an available examination</option>
          {assessments.map((item) => (
            <option key={item.id} value={item.id}>
              {item.class_name} - {item.assessment_type} - {item.assessment_date}
            </option>
          ))}
        </select>
        {!loading && assessments.length === 0 && (
          <p style={{ color: "#64748b", marginTop: 10 }}>No draft examinations are currently available for your assigned classes. Ask the administration to create an examination.</p>
        )}
      </section>

      {loading && <p>Loading examination information...</p>}

      {selected && !loading && (
        <>
          <section style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 20, fontWeight: 800 }}>{selected.class_name} | {selected.assessment_type}</h2>
            <p style={{ color: "#64748b" }}>Examination date: {selected.assessment_date}</p>
            <p style={{ color: "#64748b" }}>Enter marks only for the subjects assigned to you. Blank cells are not submitted.</p>
          </section>

          {subjects.length === 0 ? (
            <p style={{ padding: 18, background: "#fff7ed", borderRadius: 8 }}>You have no subject assignments for this class.</p>
          ) : students.length === 0 ? (
            <p style={{ padding: 18, background: "#fff7ed", borderRadius: 8 }}>No learners were found in this class.</p>
          ) : (
            <>
              <div style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: 10 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 650 }}>
                  <thead>
                    <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                      <th style={{ padding: 12 }}>No.</th>
                      <th style={{ padding: 12 }}>Learner Name</th>
                      {subjects.map((subject) => (
                        <th key={subject.id} style={{ padding: 12 }}>
                          {subject.subject_name}
                          <span style={{ display: "block", fontSize: 11, color: "#64748b" }}> / {subject.max_marks}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student, index) => (
                      <tr key={student.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                        <td style={{ padding: 10 }}>{index + 1}</td>
                        <td style={{ padding: 10, minWidth: 180 }}>{student.full_name}</td>
                        {subjects.map((subject) => (
                          <td key={subject.id} style={{ padding: 8 }}>
                            <input
                              type="number"
                              min="0"
                              max={subject.max_marks}
                              step="any"
                              aria-label={`${student.full_name} ${subject.subject_name} marks`}
                              value={marks[`${student.id}:${subject.id}`] ?? ""}
                              onChange={(event) => updateMark(student.id, subject.id, event.target.value)}
                              style={{ width: 85, padding: 9, border: "1px solid #cbd5e1", borderRadius: 6 }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: 18 }}>
                <span style={{ color: "#64748b" }}>{students.length} learners | {subjects.length} assigned subjects</span>
                <button
                  type="button"
                  onClick={saveMarks}
                  disabled={saving}
                  style={{ padding: "12px 22px", border: 0, borderRadius: 8, background: saving ? "#94a3b8" : "#155eef", color: "white", fontWeight: 800, cursor: saving ? "wait" : "pointer" }}
                >
                  {saving ? "Saving..." : "Save Entered Marks"}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";

type Assessment = {
  id: string;
  class_name: string;
  assessment_type: string;
  assessment_date: string | null;
  status: string;
  term_id: string | null;
};

type Student = {
  id: string;
  full_name: string;
  class_name: string;
};

type Subject = {
  id: string;
  class_name: string;
  subject_name: string;
  max_marks: number;
};

type Mark = {
  assessment_id: string;
  student_id: string;
  subject_id: string;
  marks_obtained: number;
  max_marks: number;
};

type ReportData = {
  assessments: Assessment[];
  marks: Mark[];
  students: Student[];
  subjects: Subject[];
  terms: { id: string; term_number: number; term_name: string; academic_year_id: string }[];
};

const classes = [
  "P1A", "P1B", "P2A", "P2B", "P3A", "P3B", "P4A",
  "P4B", "P5A", "P5B", "P5C", "P6A", "P6B", "P6C",
];

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "#fff",
    borderRadius: 12,
    padding: 20,
    boxShadow: "0 4px 18px rgba(0,0,0,0.05)",
  },
  label: { color: "#64748b", fontSize: 13, margin: 0 },
  value: { color: "#123c69", fontSize: 28, fontWeight: 700, margin: "8px 0 0" },
  select: {
    padding: "10px 12px",
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    background: "#fff",
    minWidth: 160,
    color: "#123c69",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: 14,
    textAlign: "left",
  },
  cell: {
    padding: "12px 10px",
    borderBottom: "1px solid #e2e8f0",
  },
};

export default function DosAcademicDashboard() {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [classFilter, setClassFilter] = useState("All classes");
  const [assessmentFilter, setAssessmentFilter] = useState("All assessments");

  useEffect(() => {
    let active = true;

    async function loadReports() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch("/api/dos/academic-reports", {
          cache: "no-store",
        });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load academic reports.");
        }

        if (active) setData(result);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "An unexpected error occurred.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadReports();
    return () => {
      active = false;
    };
  }, []);

  const visibleAssessments = useMemo(() => {
    if (!data) return [];

    return data.assessments.filter((assessment) => {
      const matchesClass =
        classFilter === "All classes" || assessment.class_name === classFilter;
      const matchesAssessment =
        assessmentFilter === "All assessments" || assessment.id === assessmentFilter;

      return matchesClass && matchesAssessment;
    });
  }, [data, classFilter, assessmentFilter]);

  const summary = useMemo(() => {
    if (!data) {
      return { assessments: 0, completed: 0, entered: 0, missing: 0, average: 0 };
    }

    let expected = 0;
    let entered = 0;
    let totalScore = 0;
    let scoredCount = 0;

    for (const assessment of visibleAssessments) {
      const students = data.students.filter(
        (student) => student.class_name === assessment.class_name
      );
      const subjects = data.subjects.filter(
        (subject) => subject.class_name === assessment.class_name
      );

      expected += students.length * subjects.length;

      for (const student of students) {
        for (const subject of subjects) {
          const mark = data.marks.find(
            (item) =>
              item.assessment_id === assessment.id &&
              item.student_id === student.id &&
              item.subject_id === subject.id
          );

          if (mark) {
            entered += 1;
            totalScore += Number(mark.max_marks) > 0 ? (Number(mark.marks_obtained) / Number(mark.max_marks)) * 100 : 0;
            scoredCount += 1;
          }
        }
      }
    }

    return {
      assessments: visibleAssessments.length,
      completed: visibleAssessments.filter((item) => item.status === "completed").length,
      entered,
      missing: Math.max(0, expected - entered),
      average: scoredCount ? totalScore / scoredCount : 0,
    };
  }, [data, visibleAssessments]);

  const subjectProgress = useMemo(() => {
    if (!data) return [];

    const rows: {
      className: string;
      subjectName: string;
      entered: number;
      expected: number;
      average: number | null;
    }[] = [];

    for (const assessment of visibleAssessments) {
      const students = data.students.filter(
        (student) => student.class_name === assessment.class_name
      );
      const subjects = data.subjects.filter(
        (subject) => subject.class_name === assessment.class_name
      );

      for (const subject of subjects) {
        const marks = data.marks.filter(
          (mark) =>
            mark.assessment_id === assessment.id &&
            mark.subject_id === subject.id
        );
        const scoreTotal = marks.reduce(
          (sum, mark) => sum + (Number(mark.max_marks) > 0 ? (Number(mark.marks_obtained) / Number(mark.max_marks)) * 100 : 0),
          0
        );

        rows.push({
          className: assessment.class_name,
          subjectName: subject.subject_name,
          entered: marks.length,
          expected: students.length,
          average: marks.length ? scoreTotal / marks.length : null,
        });
      }
    }

    return rows;
  }, [data, visibleAssessments]);

  if (loading) {
    return <p style={{ color: "#64748b" }}>Loading academic supervision data...</p>;
  }

  if (error) {
    return (
      <section style={styles.card}>
        <h3 style={{ color: "#b91c1c", marginTop: 0 }}>Unable to load reports</h3>
        <p style={{ color: "#475569" }}>{error}</p>
        <button
          onClick={() => window.location.reload()}
          style={{ padding: "10px 16px", border: 0, borderRadius: 8, background: "#123c69", color: "#fff", cursor: "pointer" }}
        >
          Try again
        </button>
      </section>
    );
  }

  return (
    <section style={{ marginTop: 24 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <select
          aria-label="Filter by class"
          value={classFilter}
          onChange={(event) => {
            setClassFilter(event.target.value);
            setAssessmentFilter("All assessments");
          }}
          style={styles.select}
        >
          <option>All classes</option>
          {classes.map((name) => <option key={name}>{name}</option>)}
        </select>

        <select
          aria-label="Filter by assessment"
          value={assessmentFilter}
          onChange={(event) => setAssessmentFilter(event.target.value)}
          style={{ ...styles.select, minWidth: 220 }}
        >
          <option value="All assessments">All assessments</option>
          {data?.assessments
            .filter((item) => classFilter === "All classes" || item.class_name === classFilter)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.class_name} — {item.assessment_type}
              </option>
            ))}
        </select>
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
        gap: 14,
        marginBottom: 24,
      }}>
        <div style={styles.card}>
          <p style={styles.label}>Assessments</p>
          <p style={styles.value}>{summary.assessments}</p>
        </div>
        <div style={styles.card}>
          <p style={styles.label}>Completed assessments</p>
          <p style={styles.value}>{summary.completed}</p>
        </div>
        <div style={styles.card}>
          <p style={styles.label}>Marks entered</p>
          <p style={styles.value}>{summary.entered}</p>
        </div>
        <div style={styles.card}>
          <p style={styles.label}>Missing marks</p>
          <p style={{ ...styles.value, color: summary.missing ? "#b45309" : "#15803d" }}>
            {summary.missing}
          </p>
        </div>
        <div style={styles.card}>
          <p style={styles.label}>Average mark entered</p>
          <p style={styles.value}>{summary.average.toFixed(1)}%</p>
        </div>
      </div>

      <div style={{ ...styles.card, marginBottom: 24 }}>
        <h3 style={{ color: "#123c69", marginTop: 0 }}>Assessment monitoring</h3>
        <div style={{ overflowX: "auto" }}>
          <table style={styles.table}>
            <thead>
              <tr style={{ background: "#f1f5f9", color: "#334155" }}>
                {["Class", "Assessment", "Date", "Status", "Term"].map((heading) => (
                  <th key={heading} style={styles.cell}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleAssessments.map((item) => {
                const term = data?.terms.find((entry) => entry.id === item.term_id);
                return (
                  <tr key={item.id}>
                    <td style={styles.cell}>{item.class_name}</td>
                    <td style={styles.cell}>{item.assessment_type}</td>
                    <td style={styles.cell}>{item.assessment_date || "—"}</td>
                    <td style={styles.cell}>{item.status}</td>
                    <td style={styles.cell}>{term?.term_name || (term ? `Term ${term.term_number}` : "—")}</td>
                  </tr>
                );
              })}
              {visibleAssessments.length === 0 && (
                <tr><td style={styles.cell} colSpan={5}>No assessments found for this selection.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={styles.card}>
        <h3 style={{ color: "#123c69", marginTop: 0 }}>Subject mark-entry progress</h3>
        <p style={{ color: "#64748b", fontSize: 13 }}>
          Progress is calculated against the students and active subjects in each selected class.
        </p>
        <div style={{ overflowX: "auto" }}>
          <table style={styles.table}>
            <thead>
              <tr style={{ background: "#f1f5f9", color: "#334155" }}>
                {["Class", "Subject", "Marks entered", "Expected", "Average"].map((heading) => (
                  <th key={heading} style={styles.cell}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subjectProgress.map((row, index) => (
                <tr key={`${row.className}-${row.subjectName}-${index}`}>
                  <td style={styles.cell}>{row.className}</td>
                  <td style={styles.cell}>{row.subjectName}</td>
                  <td style={styles.cell}>
                    <span style={{ color: row.entered < row.expected ? "#b45309" : "#15803d", fontWeight: 600 }}>
                      {row.entered}
                    </span>
                  </td>
                  <td style={styles.cell}>{row.expected}</td>
                  <td style={styles.cell}>{row.average === null ? "—" : `${row.average.toFixed(1)}%`}</td>
                </tr>
              ))}
              {subjectProgress.length === 0 && (
                <tr><td style={styles.cell} colSpan={5}>No subject progress to display.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}


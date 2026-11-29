"use client";

import { useEffect, useState } from "react";

type AcademicYear = {
  id: string;
  name: string;
};

type AcademicTerm = {
  id: string;
  academic_year_id: string;
  term_number: number;
  term_name: string;
};

type Assessment = {
  id: string;
  term_id: string;
  class_name: string;
  assessment_type: string;
  assessment_date: string | null;
  status: string;
};

type Subject = {
  id: string;
  class_name: string;
  subject_name: string;
};

const classes = [
  "P1A","P1B","P2A","P2B","P3A","P3B","P4A",
  "P4B","P5A","P5B","P5C","P6A","P6B","P6C",
];

export default function AdminBulletinsPage() {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScale[]>([]);
  const [gradingYear, setGradingYear] = useState("2026/2027");
  const [gradeMin, setGradeMin] = useState("0");
  const [gradeMax, setGradeMax] = useState("100");
  const [gradeName, setGradeName] = useState("");
  const [gradeRemark, setGradeRemark] = useState("");
  const [yearName, setYearName] = useState("");
  const [yearId, setYearId] = useState("");
  const [termNumber, setTermNumber] = useState("1");
  const [termName, setTermName] = useState("Term 1");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [termId, setTermId] = useState("");
  const [className, setClassName] = useState("P1A");
  const [assessmentType, setAssessmentType] = useState("midterm");
  const [assessmentDate, setAssessmentDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const inputStyle = {
    width: "100%",
    padding: "11px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    marginTop: "6px",
    boxSizing: "border-box" as const,
    font: "inherit",
    background: "#fff",
  };

  async function loadData() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/academic-reports", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load academic records.");

      setYears(data.years || []);
      setTerms(data.terms || []);
      setAssessments(data.assessments || []);
      setSubjects(data.subjects || []);
      setGradingScales(data.gradingScales || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load academic records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function createRecord(payload: Record<string, string>) {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/academic-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save record.");

      setMessage("Record created successfully.");
      await loadData();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save record.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveYear(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await createRecord({ kind: "year", name: yearName })) {
      setYearName("");
    }
  }

  async function saveTerm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!yearId) {
      setMessage("Create and select an academic year first.");
      return;
    }
    const saved = await createRecord({
      kind: "term",
      academic_year_id: yearId,
      term_number: termNumber,
      term_name: termName,
      start_date: startDate,
      end_date: endDate,
    });
    if (saved) {
      setStartDate("");
      setEndDate("");
    }
  }

  async function saveAssessment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!termId) {
      setMessage("Create and select an academic term first.");
      return;
    }
    await createRecord({
      kind: "assessment",
      term_id: termId,
      class_name: className,
      assessment_type: assessmentType,
      assessment_date: assessmentDate,
    });
  }

  async function saveGradingScale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!gradingYear) {
      setMessage("Select an academic year for this grading rule.");
      return;
    }
    const saved = await createRecord({
      kind: "grading",
      academic_year: gradingYear,
      min_percentage: gradeMin,
      max_percentage: gradeMax,
      grade: gradeName,
      remark: gradeRemark,
    });
    if (saved) {
      setGradeName("");
      setGradeRemark("");
      setGradeMin("0");
      setGradeMax("100");
    }
  }
  function termLabel(term: AcademicTerm) {
    const year = years.find((item) => item.id === term.academic_year_id);
    return `${term.term_name} - ${year?.name || "Academic year"}`;
  }

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "30px 18px", color: "#172033" }}>
      <a href="/admin" style={{ color: "#2563eb", textDecoration: "none" }}>← Admin dashboard</a>
      <h1 style={{ fontSize: 30, marginBottom: 8 }}>Academic Reports / Bulletins</h1>
      <p style={{ color: "#64748b", marginTop: 0 }}>
        Manage academic years, terms, mid-term and end-of-term examinations for EP APPEC Remera Rukoma.
      </p>

      {message && (
        <div role="status" style={{ padding: 12, margin: "16px 0", borderRadius: 9, background: "#eff6ff", color: "#1e40af" }}>
          {message}
        </div>
      )}

      {loading ? <p>Loading academic records...</p> : (
        <>
          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
            <form onSubmit={saveYear} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 20 }}>
              <h2 style={{ marginTop: 0 }}>1. Academic years</h2>
              <label style={{ display: "block", fontWeight: 600 }}>
                Academic year
                <input required value={yearName} onChange={(e) => setYearName(e.target.value)} placeholder="Example: 2026" style={inputStyle} />
              </label>
              <button disabled={saving} type="submit" style={{ marginTop: 16, padding: "11px 18px", border: 0, borderRadius: 8, background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                {saving ? "Saving..." : "Create academic year"}
              </button>
              <p style={{ color: "#64748b" }}>Created years: {years.length}</p>
              {years.map((year) => (
                <div key={year.id} style={{ padding: "8px 0", borderTop: "1px solid #e2e8f0" }}>{year.name}</div>
              ))}
            </form>

            <form onSubmit={saveTerm} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 20 }}>
              <h2 style={{ marginTop: 0 }}>2. Academic terms</h2>
              <label style={{ display: "block", fontWeight: 600 }}>
                Academic year
                <select required value={yearId} onChange={(e) => setYearId(e.target.value)} style={inputStyle}>
                  <option value="">Select academic year</option>
                  {years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
                </select>
              </label>
              <label style={{ display: "block", fontWeight: 600, marginTop: 12 }}>
                Term
                <select value={termNumber} onChange={(e) => { setTermNumber(e.target.value); setTermName(`Term ${e.target.value}`); }} style={inputStyle}>
                  <option value="1">Term 1</option>
                  <option value="2">Term 2</option>
                  <option value="3">Term 3</option>
                </select>
              </label>
              <label style={{ display: "block", fontWeight: 600, marginTop: 12 }}>
                Term name
                <input required value={termName} onChange={(e) => setTermName(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: "block", fontWeight: 600, marginTop: 12 }}>
                Start date
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: "block", fontWeight: 600, marginTop: 12 }}>
                End date
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} style={inputStyle} />
              </label>
              <button disabled={saving || years.length === 0} type="submit" style={{ marginTop: 16, padding: "11px 18px", border: 0, borderRadius: 8, background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                Create term
              </button>
              <p style={{ color: "#64748b" }}>Created terms: {terms.length}</p>
            </form>

            <form onSubmit={saveAssessment} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 20 }}>
              <h2 style={{ marginTop: 0 }}>3. Examinations</h2>
              <label style={{ display: "block", fontWeight: 600 }}>
                Academic term
                <select required value={termId} onChange={(e) => setTermId(e.target.value)} style={inputStyle}>
                  <option value="">Select term</option>
                  {terms.map((term) => <option key={term.id} value={term.id}>{termLabel(term)}</option>)}
                </select>
              </label>
              <label style={{ display: "block", fontWeight: 600, marginTop: 12 }}>
                Class
                <select value={className} onChange={(e) => setClassName(e.target.value)} style={inputStyle}>
                  {classes.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <label style={{ display: "block", fontWeight: 600, marginTop: 12 }}>
                Examination type
                <select value={assessmentType} onChange={(e) => setAssessmentType(e.target.value)} style={inputStyle}>
                  <option value="midterm">Mid-term examination</option>
                  <option value="endterm">End-of-term examination</option>
                </select>
              </label>
              <label style={{ display: "block", fontWeight: 600, marginTop: 12 }}>
                Examination date
                <input type="date" value={assessmentDate} onChange={(e) => setAssessmentDate(e.target.value)} style={inputStyle} />
              </label>
              <button disabled={saving || terms.length === 0} type="submit" style={{ marginTop: 16, padding: "11px 18px", border: 0, borderRadius: 8, background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                Create examination
              </button>
            </form>
          </section>

          <section style={{ marginTop: 24, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 20 }}>
            <h2 style={{ marginTop: 0 }}>4. Official grading scale</h2>
            <p style={{ color: "#64748b" }}>
              Enter the grading ranges and remarks approved by the school. These rules will be used to calculate official examination reports.
            </p>
            <form onSubmit={saveGradingScale} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, alignItems: "end" }}>
              <label style={{ display: "block", fontWeight: 600 }}>
                Academic year
                <select required value={gradingYear} onChange={(e) => setGradingYear(e.target.value)} style={inputStyle}>
                  <option value="">Select academic year</option>
                  {years.map((year) => <option key={year.id} value={year.name}>{year.name}</option>)}
                </select>
              </label>
              <label style={{ display: "block", fontWeight: 600 }}>
                Minimum percentage
                <input required type="number" min="0" max="100" step="0.01" value={gradeMin} onChange={(e) => setGradeMin(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: "block", fontWeight: 600 }}>
                Maximum percentage
                <input required type="number" min="0" max="100" step="0.01" value={gradeMax} onChange={(e) => setGradeMax(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: "block", fontWeight: 600 }}>
                Grade
                <input required maxLength={20} value={gradeName} onChange={(e) => setGradeName(e.target.value)} placeholder="Example: A" style={inputStyle} />
              </label>
              <label style={{ display: "block", fontWeight: 600 }}>
                Official remark
                <input required maxLength={100} value={gradeRemark} onChange={(e) => setGradeRemark(e.target.value)} placeholder="School-approved remark" style={inputStyle} />
              </label>
              <button disabled={saving || years.length === 0} type="submit" style={{ padding: "11px 18px", border: 0, borderRadius: 8, background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                {saving ? "Saving..." : "Save grading rule"}
              </button>
            </form>
            <h3>Saved grading rules ({gradingScales.length})</h3>
            {gradingScales.length === 0 ? <p>No grading rules have been entered yet.</p> : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                  <thead>
                    <tr>
                      {["Academic year", "Minimum %", "Maximum %", "Grade", "Official remark"].map((heading) => (
                        <th key={heading} style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {gradingScales.map((scale) => (
                      <tr key={scale.id}>
                        <td style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>{scale.academic_year}</td>
                        <td style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>{scale.min_percentage}</td>
                        <td style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>{scale.max_percentage}</td>
                        <td style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>{scale.grade}</td>
                        <td style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>{scale.remark}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section style={{ marginTop: 30, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 20 }}>
            <h2 style={{ marginTop: 0 }}>Examination records ({assessments.length})</h2>
            {assessments.length === 0 ? <p>No examinations created yet.</p> : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                  <thead>
                    <tr>
                      {["Class","Term","Examination","Date","Status","Subjects"].map((heading) => (
                        <th key={heading} style={{ padding: 11, borderBottom: "1px solid #e2e8f0" }}>{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {assessments.map((item) => {
                      const term = terms.find((entry) => entry.id === item.term_id);
                      const subjectCount = subjects.filter((subject) => subject.class_name === item.class_name).length;
                      return (
                        <tr key={item.id}>
                          <td style={{ padding: 11, borderBottom: "1px solid #e2e8f0" }}>{item.class_name}</td>
                          <td style={{ padding: 11, borderBottom: "1px solid #e2e8f0" }}>{term ? termLabel(term) : "—"}</td>
                          <td style={{ padding: 11, borderBottom: "1px solid #e2e8f0" }}>{item.assessment_type === "midterm" ? "Mid-term" : "End-of-term"}</td>
                          <td style={{ padding: 11, borderBottom: "1px solid #e2e8f0" }}>{item.assessment_date || "—"}</td>
                          <td style={{ padding: 11, borderBottom: "1px solid #e2e8f0" }}>{item.status}</td>
                          <td style={{ padding: 11, borderBottom: "1px solid #e2e8f0" }}>{subjectCount} subjects</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}


type GradingScale = { id: string; academic_year: string; min_percentage: number; max_percentage: number; grade: string; remark: string; };


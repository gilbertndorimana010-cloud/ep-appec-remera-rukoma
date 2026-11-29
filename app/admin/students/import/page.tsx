"use client";

import { useState } from "react";
import Link from "next/link";

const INITIAL_PASSWORD = "P5B@2026Start";

const CLASSES = [
  "P1A", "P1B", "P2A", "P2B",
  "P3A", "P3B", "P4A", "P4B",
  "P5A", "P5B", "P5C",
  "P6A", "P6B", "P6C",
];

type StudentInput = {
  full_name: string;
  username: string;
};

type ImportResult = {
  full_name: string;
  username: string;
  email: string;
  class_name: string;
  status: "created" | "skipped" | "failed";
  message: string;
};

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if ((char === "," || char === "\t") && !quoted) {
      row.push(field.trim());
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  row.push(field.trim());
  if (row.some((value) => value !== "")) rows.push(row);

  return rows;
}

function convertRows(rows: string[][]): StudentInput[] {
  if (!rows.length) return [];

  const normalize = (value: string) =>
    value.toLowerCase().replace(/[\s_-]/g, "");

  const headers = rows[0].map(normalize);

  const nameHeaders = ["fullname", "name", "studentname", "learnername"];
  const usernameHeaders = [
    "username",
    "learn number",
    "learn ernumber",
    "learnernumber",
    "admissionnumber",
    "registrationnumber",
  ];

  let nameIndex = headers.findIndex((item) => nameHeaders.includes(item));
  let usernameIndex = headers.findIndex((item) =>
    usernameHeaders.includes(item)
  );

  let startIndex = 0;

  if (nameIndex >= 0 && usernameIndex >= 0) {
    startIndex = 1;
  } else {
    nameIndex = 0;
    usernameIndex = 1;
  }

  return rows
    .slice(startIndex)
    .filter((row) => row[nameIndex]?.trim() && row[usernameIndex]?.trim())
    .map((row) => ({
      full_name: row[nameIndex].trim(),
      username: row[usernameIndex].trim().toUpperCase(),
    }));
}

export default function ImportStudentsPage() {
  const [className, setClassName] = useState("P5B");
  const [students, setStudents] = useState<StudentInput[]>([]);
  const [pastedText, setPastedText] = useState("");
  const [results, setResults] = useState<ImportResult[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  function loadRows(text: string) {
    const rows = parseCSV(text);
    const parsed = convertRows(rows);

    setStudents(parsed);
    setResults([]);
    setMessage(
      parsed.length
        ? `${parsed.length} learner(s) ready for review.`
        : "No valid learners found. Check the names and learner numbers."
    );
  }

  async function handleFile(file?: File) {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setMessage("Please upload a CSV file. Excel files can be saved as CSV first.");
      return;
    }

    try {
      const text = await file.text();
      setPastedText(text);
      loadRows(text);
    } catch {
      setMessage("Could not read this file.");
    }
  }

  function parsePastedList() {
    loadRows(pastedText);
  }

  function downloadTemplate() {
    const csv = [
      "full_name,username",
      "Example Student One,B8100001",
      "Example Student Two,B8100002",
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "student-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importStudents() {
    if (!students.length) {
      setMessage("Upload a CSV file or paste a learner list first.");
      return;
    }

    if (students.length > 100) {
      setMessage("Please import no more than 100 learners per batch.");
      return;
    }

    const usernames = students.map((student) => student.username.toUpperCase());

    if (new Set(usernames).size !== usernames.length) {
      setMessage("Your list contains duplicate learner numbers. Correct them before importing.");
      return;
    }

    const confirmed = window.confirm(
      `Create ${students.length} student account(s) in ${className}? Existing learner numbers will be skipped.`
    );

    if (!confirmed) return;

    setLoading(true);
    setMessage("");
    setResults([]);

    try {
      const response = await fetch("/api/admin/import-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ className, students }),
      });

      const result = await response.json();

      if (!response.ok) {
        setMessage("Error: " + (result.error || "Import failed."));
        return;
      }

      setResults(result.results || []);
      setMessage(
        `Import finished for ${className}. Created: ${result.summary.created}, skipped: ${result.summary.skipped}, failed: ${result.summary.failed}.`
      );
    } catch (error) {
      console.error("Student import error:", error);
      setMessage("Could not connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  function downloadCredentials() {
    const created = results.filter((item) => item.status === "created");

    if (!created.length) {
      setMessage("There are no newly created accounts to download.");
      return;
    }

    const rows = [
      ["Student Name", "Class", "Username", "Initial Password", "Internal Login Email"],
      ...created.map((item) => [
        item.full_name,
        item.class_name,
        item.username,
        INITIAL_PASSWORD,
        item.email,
      ]),
    ];

    const csv = rows
      .map((row) =>
        row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${className}-student-credentials.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const createdCount = results.filter((item) => item.status === "created").length;
  const skippedCount = results.filter((item) => item.status === "skipped").length;
  const failedCount = results.filter((item) => item.status === "failed").length;

  return (
    <main style={{ minHeight: "100vh", background: "#f1f5f9", padding: "30px 16px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: "1100px", margin: "auto" }}>
        <Link href="/admin/students" style={{ color: "#123c69", fontWeight: "bold", textDecoration: "none" }}>
          ← Back to Manage Students
        </Link>

        <header style={{ margin: "24px 0" }}>
          <p style={{ color: "#0f766e", fontWeight: "bold", marginBottom: 8 }}>STUDENT MANAGEMENT</p>
          <h1 style={{ color: "#123c69", fontSize: 32, margin: "0 0 8px" }}>
            Bulk Import Students
          </h1>
          <p style={{ color: "#64748b", lineHeight: 1.6 }}>
            Import a whole class together using a CSV file or a pasted learner list.
            You can also add a single new learner from the Manage Students page.
          </p>
        </header>

        <section style={panelStyle}>
          <h2 style={headingStyle}>1. Choose the class</h2>
          <label style={labelStyle} htmlFor="student-class">Destination class</label>
          <select
            id="student-class"
            value={className}
            onChange={(event) => {
              setClassName(event.target.value);
              setResults([]);
            }}
            style={{ ...inputStyle, maxWidth: 360 }}
          >
            {CLASSES.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          <p style={{ color: "#64748b", fontSize: 13 }}>
            Every new account in this batch will be assigned to {className}.
          </p>
        </section>

        <section style={panelStyle}>
          <h2 style={headingStyle}>2. Upload a CSV file</h2>
          <p style={{ color: "#64748b", lineHeight: 1.6 }}>
            Your file should contain two columns: <strong>full_name</strong> and
            <strong> username</strong>. You can export an Excel spreadsheet as CSV.
          </p>

          <button type="button" onClick={downloadTemplate} style={secondaryButton}>
            Download CSV template
          </button>

          <div style={{ marginTop: 18, padding: 22, border: "2px dashed #94a3b8", borderRadius: 12, background: "#f8fafc" }}>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => handleFile(event.target.files?.[0])}
              style={{ width: "100%" }}
            />
            <p style={{ color: "#64748b", fontSize: 13, marginBottom: 0 }}>
              CSV files only. For Excel, use Save As → CSV UTF-8.
            </p>
          </div>
        </section>

        <section style={panelStyle}>
          <h2 style={headingStyle}>3. Or paste a learner list</h2>
          <p style={{ color: "#64748b", lineHeight: 1.6 }}>
            Paste one learner per line. Separate the full name and learner number with a comma or tab.
          </p>
          <textarea
            value={pastedText}
            onChange={(event) => setPastedText(event.target.value)}
            rows={8}
            placeholder={"full_name,username\nStudent One,B8100001\nStudent Two,B8100002"}
            style={{ ...inputStyle, minHeight: 170, resize: "vertical", fontFamily: "monospace" }}
          />
          <button type="button" onClick={parsePastedList} style={secondaryButton}>
            Read pasted list
          </button>
        </section>

        {students.length > 0 && (
          <section style={panelStyle}>
            <h2 style={headingStyle}>4. Review before importing</h2>
            <p style={{ color: "#475569" }}>
              {students.length} learner(s) prepared for {className}. Maximum 100 per batch.
            </p>
            <div style={{ overflowX: "auto", maxHeight: 360 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={cellStyle}>#</th>
                    <th style={cellStyle}>Student name</th>
                    <th style={cellStyle}>Learner number</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student, index) => (
                    <tr key={`${student.username}-${index}`}>
                      <td style={cellStyle}>{index + 1}</td>
                      <td style={cellStyle}>{student.full_name}</td>
                      <td style={cellStyle}>{student.username}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: 18, padding: 16, background: "#fff7ed", color: "#9a3412", borderRadius: 8 }}>
              <strong>Initial account password</strong>
              <p style={{ margin: "7px 0" }}>{INITIAL_PASSWORD}</p>
              <small>
                All accounts in this batch receive this initial password. The generated
                @example.com addresses are internal identifiers, not working mailboxes.
                Keep the downloaded credentials secure and arrange individual password
                changes with learners.
              </small>
            </div>

            <button
              type="button"
              disabled={loading || students.length > 100}
              onClick={importStudents}
              style={{
                ...primaryButton,
                opacity: loading || students.length > 100 ? 0.6 : 1,
              }}
            >
              {loading ? "Creating accounts..." : `Import ${students.length} learners into ${className}`}
            </button>
          </section>
        )}

        {message && (
          <div style={{
            padding: 15,
            borderRadius: 8,
            marginBottom: 20,
            background: message.startsWith("Error") || message.startsWith("Could") || message.startsWith("No ") ? "#fee2e2" : "#dcfce7",
            color: message.startsWith("Error") || message.startsWith("Could") || message.startsWith("No ") ? "#991b1b" : "#166534",
          }}>
            {message}
          </div>
        )}

        {results.length > 0 && (
          <section style={panelStyle}>
            <h2 style={headingStyle}>Import report</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 12, marginBottom: 18 }}>
              <div style={statStyle}><strong>{createdCount}</strong><span>Created</span></div>
              <div style={statStyle}><strong>{skippedCount}</strong><span>Skipped</span></div>
              <div style={statStyle}><strong>{failedCount}</strong><span>Failed</span></div>
            </div>

            <button type="button" onClick={downloadCredentials} style={secondaryButton}>
              Download created account credentials (CSV)
            </button>

            <div style={{ overflowX: "auto", marginTop: 16 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={cellStyle}>Student</th>
                    <th style={cellStyle}>Learner number</th>
                    <th style={cellStyle}>Class</th>
                    <th style={cellStyle}>Status</th>
                    <th style={cellStyle}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((item) => (
                    <tr key={item.username}>
                      <td style={cellStyle}>{item.full_name}</td>
                      <td style={cellStyle}>{item.username}</td>
                      <td style={cellStyle}>{item.class_name}</td>
                      <td style={cellStyle}>{item.status}</td>
                      <td style={cellStyle}>{item.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

const panelStyle = {
  background: "white",
  padding: 22,
  borderRadius: 14,
  marginBottom: 20,
  boxShadow: "0 4px 18px rgba(15,23,42,0.05)",
};

const headingStyle = {
  color: "#123c69",
  marginTop: 0,
};

const labelStyle = {
  display: "block",
  color: "#334155",
  fontWeight: 700,
  marginBottom: 8,
};

const inputStyle = {
  display: "block",
  width: "100%",
  padding: 12,
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  boxSizing: "border-box" as const,
  fontSize: 15,
};

const primaryButton = {
  marginTop: 18,
  padding: "13px 20px",
  background: "#123c69",
  color: "white",
  border: 0,
  borderRadius: 8,
  fontWeight: 700,
  cursor: "pointer",
};

const secondaryButton = {
  padding: "10px 15px",
  background: "#e8eef5",
  color: "#123c69",
  border: "1px solid #cbd5e1",
  borderRadius: 7,
  cursor: "pointer",
  fontWeight: 700,
};

const cellStyle = {
  textAlign: "left" as const,
  padding: 11,
  borderBottom: "1px solid #e5e7eb",
  color: "#334155",
};

const statStyle = {
  display: "flex",
  flexDirection: "column" as const,
  gap: 5,
  padding: 15,
  borderRadius: 9,
  background: "#f1f5f9",
  color: "#123c69",
};

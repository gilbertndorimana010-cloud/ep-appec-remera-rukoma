"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type Subject = {
  id: string;
  class_name: string;
  subject_name: string;
  max_marks: number | null;
};

type Assignment = {
  id: string;
  title: string;
  description: string | null;
  instructions: string;
  due_date: string | null;
  class_subject_id: string;
  teacher_id: string;
  created_at: string;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_size?: number | null;
};

const emptyForm = {
  title: "",
  description: "",
  instructions: "",
  class_subject_id: "",
  due_date: "",
};

export default function TeacherAssignmentsPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/teacher/assignments", {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load homework.");
      }

      setSubjects(result.subjects || []);
      setAssignments(result.assignments || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load homework.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function updateField(field: keyof typeof emptyForm, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function startEdit(item: Assignment) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description || "",
      instructions: item.instructions || "",
      class_subject_id: item.class_subject_id,
      due_date: item.due_date
        ? new Date(item.due_date).toISOString().slice(0, 16)
        : "",
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
  }

  async function saveAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      if (selectedFile && selectedFile.size > 25 * 1024 * 1024) {
        throw new Error("The attachment must not exceed 25 MB.");
      }

      const wasEditing = Boolean(editingId);
      const response = await fetch("/api/teacher/assignments", {
        method: wasEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          id: editingId,
          due_date: form.due_date
            ? new Date(form.due_date).toISOString()
            : null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save homework.");
      }

      const assignmentId = editingId || result.assignment?.id;
      if (!assignmentId) {
        throw new Error("Homework was saved, but its ID was not returned.");
      }

      if (selectedFile) {
        const extension = selectedFile.name.split(".").pop()?.toLowerCase() || "";
        const mimeByExtension: Record<string, string> = {
          pdf: "application/pdf",
          doc: "application/msword",
          docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          xls: "application/vnd.ms-excel",
          xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          ppt: "application/vnd.ms-powerpoint",
          pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          txt: "text/plain",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          png: "image/png",
        };
        const fileType = selectedFile.type || mimeByExtension[extension];

        if (!fileType) {
          throw new Error("This file type is not supported.");
        }

        const uploadResponse = await fetch("/api/teacher/assignments/files", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assignment_id: assignmentId,
            file_name: selectedFile.name,
            file_type: fileType,
            file_size: selectedFile.size,
          }),
        });

        const uploadDetails = await uploadResponse.json();
        if (!uploadResponse.ok) {
          throw new Error(uploadDetails.error || "Could not prepare the attachment upload.");
        }

        const supabase = createClient();
        const { error: storageError } = await supabase.storage
          .from("assignment-files")
          .uploadToSignedUrl(uploadDetails.path, uploadDetails.token, selectedFile);

        if (storageError) {
          throw new Error(storageError.message || "Could not upload the attachment.");
        }

        const saveFileResponse = await fetch("/api/teacher/assignments", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            id: assignmentId,
            due_date: form.due_date
              ? new Date(form.due_date).toISOString()
              : null,
            attachment_path: uploadDetails.path,
            attachment_name: uploadDetails.file_name,
            attachment_type: uploadDetails.file_type,
            attachment_size: uploadDetails.file_size,
          }),
        });

        const saveFileResult = await saveFileResponse.json();
        if (!saveFileResponse.ok) {
          throw new Error(saveFileResult.error || "File uploaded, but its details could not be saved.");
        }
      }

      setForm(emptyForm);
      setEditingId(null);
      setSelectedFile(null);
      setMessage(
        selectedFile
          ? wasEditing ? "Homework and attachment updated successfully." : "Homework and attachment published successfully."
          : wasEditing ? "Homework updated successfully." : "Homework created successfully."
      );
      await loadData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save homework.");
    } finally {
      setSaving(false);
    }
  }
  async function openAttachment(assignmentId: string, path: string) {
    setMessage("");

    try {
      const params = new URLSearchParams({
        assignment_id: assignmentId,
        path,
      });

      const response = await fetch(
        `/api/teacher/assignments/files/download?${params.toString()}`
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not open the attachment.");
      }

      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not open the attachment.");
    }
  }
  async function deleteAssignment(id: string) {
    if (!window.confirm("Are you sure you want to delete this homework?")) {
      return;
    }

    setMessage("");

    try {
      const response = await fetch("/api/teacher/assignments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not delete homework.");
      }

      setMessage("Homework deleted successfully.");
      await loadData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete homework.");
    }
  }

  function subjectLabel(id: string) {
    const subject = subjects.find((item) => item.id === id);
    return subject
      ? `${subject.class_name} - ${subject.subject_name}`
      : "Assigned subject";
  }

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "30px 20px", color: "#172033" }}>
      <header style={{ marginBottom: 28 }}>
        <a href="/teacher" style={{ color: "#155eef", fontWeight: 700, textDecoration: "none" }}>
          Back to Teacher Dashboard
        </a>
        <p style={{ color: "#64748b", fontSize: 12, fontWeight: 800, letterSpacing: 1, marginTop: 20 }}>
          EP APPEC REMERA RUKOMA
        </p>
        <h1 style={{ fontSize: 30, fontWeight: 800 }}>Homework and Exercises</h1>
        <p style={{ color: "#64748b", marginTop: 8 }}>
          Prepare daily learning activities for your assigned classes and subjects.
        </p>
      </header>

      {message && (
        <div role="status" style={{ padding: 14, borderRadius: 10, background: "#eff6ff", color: "#1e40af", marginBottom: 20 }}>
          {message}
        </div>
      )}

      <section style={{ border: "1px solid #e2e8f0", borderRadius: 14, padding: 22, marginBottom: 30, background: "white" }}>
        <h2 style={{ fontSize: 21, fontWeight: 800, marginBottom: 18 }}>
          {editingId ? "Edit Homework" : "Create New Homework"}
        </h2>

        {subjects.length === 0 && !loading ? (
          <p style={{ padding: 16, background: "#fff7ed", borderRadius: 10, color: "#9a3412" }}>
            No class subjects are assigned to your account yet. Please contact the school administrator to assign your classes and subjects.
          </p>
        ) : (
          <form onSubmit={saveAssignment} style={{ display: "grid", gap: 15 }}>
            <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
              Homework title
              <input
                required
                maxLength={200}
                value={form.title}
                onChange={(event) => updateField("title", event.target.value)}
                placeholder="For example: Mathematics exercises"
                style={inputStyle}
              />
            </label>

            <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
              Assigned class and subject
              <select
                required
                value={form.class_subject_id}
                onChange={(event) => updateField("class_subject_id", event.target.value)}
                style={inputStyle}
              >
                <option value="">Choose a class and subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.class_name} - {subject.subject_name}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
              Short description
              <textarea
                rows={2}
                maxLength={5000}
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                placeholder="Briefly describe this homework"
                style={inputStyle}
              />
            </label>

            <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
              Instructions for students
              <textarea
                required
                rows={6}
                maxLength={15000}
                value={form.instructions}
                onChange={(event) => updateField("instructions", event.target.value)}
                placeholder="Write the questions, activities and instructions students must follow..."
                style={inputStyle}
              />
            </label>

            <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
              Attach homework file (optional, maximum 25 MB)
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png"
                onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
                style={inputStyle}
              />
              {selectedFile && (
                <span style={{ color: "#475569", fontSize: 13 }}>
                  Selected: {selectedFile.name}
                </span>
              )}
            </label>

            <label style={{ display: "grid", gap: 7, fontWeight: 700 }}>
              Submission deadline
              <input
                type="datetime-local"
                value={form.due_date}
                onChange={(event) => updateField("due_date", event.target.value)}
                style={inputStyle}
              />
            </label>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button type="submit" disabled={saving || subjects.length === 0} style={buttonStyle}>
                {saving ? "Saving..." : editingId ? "Save Changes" : "Publish Homework"}
              </button>
              {editingId && (
                <button type="button" onClick={cancelEdit} style={secondaryButtonStyle}>
                  Cancel Editing
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 16 }}>Your Published Homework</h2>

        {loading ? (
          <p>Loading homework...</p>
        ) : assignments.length === 0 ? (
          <p style={{ padding: 20, background: "#f8fafc", borderRadius: 10, color: "#64748b" }}>
            No homework has been created yet.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            {assignments.map((item) => (
              <article key={item.id} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 20, background: "white" }}>
                <p style={{ color: "#155eef", fontSize: 13, fontWeight: 800 }}>
                  {subjectLabel(item.class_subject_id)}
                </p>
                <h3 style={{ fontSize: 19, fontWeight: 800, marginTop: 6 }}>{item.title}</h3>
                {item.description && (
                  <p style={{ color: "#475569", marginTop: 8 }}>{item.description}</p>
                )}
                <p style={{ whiteSpace: "pre-wrap", marginTop: 10, lineHeight: 1.6 }}>
                  {item.instructions}
                </p>
                <p style={{ color: "#64748b", fontSize: 13, marginTop: 12 }}>
                  Due: {item.due_date ? new Date(item.due_date).toLocaleString() : "No deadline set"}
                </p>
                {item.attachment_path && item.attachment_name && (
                  <div style={{ marginTop: 12 }}>
                    <p style={{ color: "#475569", fontSize: 14 }}>
                      Attached file: {item.attachment_name}
                    </p>
                    <button
                      type="button"
                      onClick={() => openAttachment(item.id, item.attachment_path!)}
                      style={secondaryButtonStyle}
                    >
                      Open Homework Attachment
                    </button>
                  </div>
                )}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
                  <a
                    href={`/teacher/assignments/questions?assignment_id=${encodeURIComponent(item.id)}`}
                    style={{ ...secondaryButtonStyle, textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                  >
                    Manage Questions
                  </a>
                  <a
                    href={`/teacher/assignments/submissions?assignment_id=${encodeURIComponent(item.id)}`}
                    style={{ ...secondaryButtonStyle, textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                  >
                    Review Submissions
                  </a>
                  <button type="button" onClick={() => startEdit(item)} style={secondaryButtonStyle}>
                    Edit Homework
                  </button>
                  <button type="button" onClick={() => deleteAssignment(item.id)} style={deleteButtonStyle}>
                    Delete Homework
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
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

const deleteButtonStyle: React.CSSProperties = {
  ...secondaryButtonStyle,
  borderColor: "#fecaca",
  background: "#fef2f2",
  color: "#b91c1c",
};

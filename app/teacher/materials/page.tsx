"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/utils/supabase/client";

type Subject = { id: string; class_name: string; subject_name: string };
type Material = { id: string; title: string; description: string | null; class_name: string; subject_name: string; material_type: string; file_name: string; file_size: number; created_at: string };
const BUCKET = "reb-pupil-books";

export default function TeacherMaterialsPage() {
  const supabase = createClient();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState("Book");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/teacher/materials", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) { setMessage(payload.error || "Could not load materials."); return; }
    setSubjects(payload.subjects || []);
    setMaterials(payload.materials || []);
    if (!subjectId && payload.subjects?.length) setSubjectId(payload.subjects[0].id);
  }

  useEffect(() => { void load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) { setMessage("Please select a PDF file."); return; }
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setMessage("Only PDF files are accepted."); return;
    }
    if (file.size < 1 || file.size > 100 * 1024 * 1024) {
      setMessage("Choose a PDF no larger than 100 MB."); return;
    }

    setBusy(true);
    setMessage("Preparing secure upload...");
    try {
      const metadata = {
        title, description, class_subject_id: subjectId, material_type: kind,
        file_name: file.name, file_size: file.size, content_type: "application/pdf",
      };
      const prepareResponse = await fetch("/api/teacher/materials", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...metadata, action: "prepare" }),
      });
      const prepared = await prepareResponse.json();
      if (!prepareResponse.ok) throw new Error(prepared.error || "Could not prepare upload.");

      setMessage("Uploading PDF to secure storage...");
      const { error: uploadError } = await supabase.storage.from(BUCKET)
        .uploadToSignedUrl(prepared.path, prepared.token, file, { contentType: "application/pdf", upsert: false });
      if (uploadError) throw uploadError;

      setMessage("Verifying and publishing material...");
      const completeResponse = await fetch("/api/teacher/materials", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...metadata, action: "complete", path: prepared.path }),
      });
      const completed = await completeResponse.json();
      if (!completeResponse.ok) throw new Error(completed.error || "The PDF uploaded but could not be published.");

      setMessage("Material uploaded successfully.");
      setTitle(""); setDescription(""); setFile(null);
      const input = document.getElementById("teacher-material-pdf") as HTMLInputElement | null;
      if (input) input.value = "";
      await load();
    } catch (error: any) {
      setMessage(error.message || "Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function removeMaterial(material: Material) {
    if (!window.confirm(`Delete "${material.title}"? This cannot be undone.`)) return;
    setDeletingId(material.id);
    setMessage("");
    try {
      const response = await fetch("/api/teacher/materials", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: material.id }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not delete material.");
      setMaterials(current => current.filter(item => item.id !== material.id));
      setMessage("Material deleted.");
    } catch (error: any) {
      setMessage(error.message || "Could not delete material.");
    } finally {
      setDeletingId("");
    }
  }

  return (
    <main style={{ maxWidth: 1050, margin: "0 auto", padding: "30px 20px", color: "#172033" }}>
      <header style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div><p style={{ color: "#64748b", fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>EP APPEC REMERA RUKOMA</p><h1 style={{ fontSize: 28, fontWeight: 800 }}>My Learning Materials</h1><p style={{ color: "#64748b" }}>Upload and manage books, notes, exercises and revision PDFs for your assigned classes.</p></div>
        <Link href="/teacher" style={{ color: "#155eef", fontWeight: 700 }}>← Teacher Dashboard</Link>
      </header>
      <form onSubmit={submit} style={{ marginTop: 24, padding: 22, border: "1px solid #e2e8f0", borderRadius: 14, display: "grid", gap: 14, background: "white" }}>
        <h2 style={{ fontSize: 20, fontWeight: 800 }}>Upload a learning material</h2>
        <label>Title<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} style={field} /></label>
        <label>Class and subject<select required value={subjectId} onChange={e => setSubjectId(e.target.value)} style={field}><option value="">Select assigned class and subject</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.class_name} — {s.subject_name}</option>)}</select></label>
        <label>Material type<select value={kind} onChange={e => setKind(e.target.value)} style={field}>{["Book", "Notes", "Exercise", "Revision"].map(x => <option key={x}>{x}</option>)}</select></label>
        <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={3000} rows={3} style={field} /></label>
        <label>PDF file (maximum 100 MB)<input id="teacher-material-pdf" required type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] || null)} style={{ display: "block", marginTop: 8 }} /></label>
        <button disabled={busy || !subjects.length} style={{ background: "#123c69", color: "white", padding: "12px 18px", border: 0, borderRadius: 8, fontWeight: 800, cursor: "pointer" }}>{busy ? "Uploading..." : "Upload PDF"}</button>
        {!subjects.length && <p style={{ color: "#b45309" }}>No assigned class/subject combinations were found. Please contact the administrator.</p>}
        {message && <p role="status">{message}</p>}
      </form>
      <section style={{ marginTop: 30 }}>
        <h2 style={{ fontSize: 21, fontWeight: 800, marginBottom: 14 }}>Materials you uploaded</h2>
        {materials.length === 0 ? <p style={{ color: "#64748b" }}>No materials uploaded yet.</p> :
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}>
            {materials.map(m => <article key={m.id} style={{ padding: 18, border: "1px solid #e2e8f0", borderRadius: 12 }}>
              <strong>{m.title}</strong>
              <p style={{ color: "#64748b", marginTop: 8 }}>{m.class_name} · {m.subject_name} · {m.material_type}</p>
              <small>{m.file_name} · {(m.file_size / (1024 * 1024)).toFixed(1)} MB</small>
              <div style={{ marginTop: 12 }}>
                <button type="button" disabled={!!deletingId} onClick={() => void removeMaterial(m)}
                  style={{ background: "#b42318", color: "white", padding: "8px 12px", border: 0, borderRadius: 7, fontWeight: 700, cursor: "pointer" }}>
                  {deletingId === m.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            </article>)}
          </div>}
      </section>
    </main>
  );
}

const field: React.CSSProperties = { display: "block", width: "100%", padding: 11, marginTop: 6, border: "1px solid #cbd5e1", borderRadius: 7, background: "white", color: "#172033" };

"use client";

import { useEffect, useMemo, useState } from "react";

type SchoolLog = {
  id: string;
  log_date: string;
  category: string;
  class_name: string | null;
  person_name: string | null;
  title: string;
  details: string;
  confidentiality: string;
  created_at: string;
};

const categories = [
  { value: "daily", label: "Daily activities" },
  { value: "academic", label: "Academic matters" },
  { value: "attendance", label: "Attendance" },
  { value: "discipline", label: "Discipline" },
  { value: "administration", label: "Administration" },
];

const classes = [
  "P1A","P1B","P2A","P2B","P3A","P3B","P4A",
  "P4B","P5A","P5B","P5C","P6A","P6B","P6C",
];

const emptyForm = {
  log_date: new Date().toLocaleDateString("en-CA"),
  category: "daily",
  class_name: "",
  person_name: "",
  title: "",
  details: "",
  confidentiality: "normal",
};

export default function AdminSchoolLogPage() {
  const [logs, setLogs] = useState<SchoolLog[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterClass, setFilterClass] = useState("all");
  const [search, setSearch] = useState("");

  async function loadLogs() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/school-log", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load school records.");
      setLogs(data.logs || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load school records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs();
  }, []);

  function updateField(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm() {
    setEditingId(null);
    setForm({ ...emptyForm, log_date: new Date().toLocaleDateString("en-CA") });
  }

  function editLog(item: SchoolLog) {
    setEditingId(item.id);
    setForm({
      log_date: item.log_date,
      category: item.category,
      class_name: item.class_name || "",
      person_name: item.person_name || "",
      title: item.title,
      details: item.details,
      confidentiality: item.confidentiality || "normal",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveLog(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/school-log", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { ...form, id: editingId } : form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the record.");

      setMessage(editingId ? "School record updated successfully." : "School record saved successfully.");
      resetForm();
      await loadLogs();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the record.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteLog(item: SchoolLog) {
    if (!window.confirm(`Permanently delete "${item.title}"?`)) return;

    try {
      const response = await fetch("/api/admin/school-log", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete the record.");

      setMessage("School record deleted.");
      if (editingId === item.id) resetForm();
      await loadLogs();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete the record.");
    }
  }

  const filteredLogs = useMemo(() => logs.filter((item) => {
    const matchesCategory = filterCategory === "all" || item.category === filterCategory;
    const matchesClass = filterClass === "all" || item.class_name === filterClass;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [
      item.title, item.details, item.person_name || "", item.class_name || "",
    ].some((value) => value.toLowerCase().includes(term));
    return matchesCategory && matchesClass && matchesSearch;
  }), [logs, filterCategory, filterClass, search]);

  const inputStyle = {
    width: "100%",
    padding: "12px",
    border: "1px solid #cbd5e1",
    borderRadius: "9px",
    marginTop: "6px",
    font: "inherit",
    boxSizing: "border-box" as const,
    background: "#fff",
  };

  const buttonStyle = {
    padding: "9px 13px",
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    background: "#fff",
    cursor: "pointer",
    fontWeight: 600 as const,
  };

  function categoryLabel(value: string) {
    return categories.find((item) => item.value === value)?.label || value;
  }

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 18px", color: "#172033", fontFamily: "Arial, sans-serif" }}>
      <a href="/admin" style={{ color: "#2563eb", textDecoration: "none" }}>← Admin dashboard</a>

      <h1 style={{ fontSize: 30, marginBottom: 8 }}>School Log</h1>
      <p style={{ color: "#64748b", marginTop: 0 }}>
        Record, organize and review important daily activities and school matters.
      </p>

      {message && (
        <div role="status" style={{ padding: 12, margin: "16px 0", borderRadius: 9, background: "#eff6ff", color: "#1e40af" }}>
          {message}
        </div>
      )}

      <form onSubmit={saveLog} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 22, boxShadow: "0 4px 16px #0f172a0a" }}>
        <h2 style={{ marginTop: 0 }}>{editingId ? "Edit school record" : "New school record"}</h2>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 16 }}>
          <label style={{ fontWeight: 600 }}>Record date
            <input type="date" required value={form.log_date} onChange={(e) => updateField("log_date", e.target.value)} style={inputStyle} />
          </label>

          <label style={{ fontWeight: 600 }}>Category
            <select value={form.category} onChange={(e) => updateField("category", e.target.value)} style={inputStyle}>
              {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>

          <label style={{ fontWeight: 600 }}>Class (optional)
            <select value={form.class_name} onChange={(e) => updateField("class_name", e.target.value)} style={inputStyle}>
              <option value="">School-wide / not applicable</option>
              {classes.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>

          <label style={{ fontWeight: 600 }}>Person involved (optional)
            <input maxLength={150} value={form.person_name} onChange={(e) => updateField("person_name", e.target.value)} style={inputStyle} placeholder="Learner, teacher or staff name" />
          </label>
        </div>

        <label style={{ display: "block", fontWeight: 600, marginTop: 16 }}>Record title
          <input required maxLength={180} value={form.title} onChange={(e) => updateField("title", e.target.value)} style={inputStyle} placeholder="Short description of the event or matter" />
        </label>

        <label style={{ display: "block", fontWeight: 600, marginTop: 16 }}>Full details
          <textarea required rows={6} maxLength={10000} value={form.details} onChange={(e) => updateField("details", e.target.value)} style={{ ...inputStyle, resize: "vertical" }} placeholder="Write the complete record, observations, actions taken and follow-up required..." />
        </label>

        <label style={{ display: "block", fontWeight: 600, marginTop: 16 }}>Confidentiality
          <select value={form.confidentiality} onChange={(e) => updateField("confidentiality", e.target.value)} style={inputStyle}>
            <option value="normal">Normal school record</option>
            <option value="restricted">Restricted / confidential record</option>
          </select>
        </label>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 20 }}>
          <button disabled={saving} type="submit" style={{ background: "#1d4ed8", color: "#fff", border: 0, borderRadius: 9, padding: "12px 20px", fontWeight: 700, cursor: "pointer", opacity: saving ? 0.6 : 1 }}>
            {saving ? "Saving..." : editingId ? "Save changes" : "Save school record"}
          </button>
          {editingId && <button type="button" onClick={resetForm} style={buttonStyle}>Cancel editing</button>}
        </div>
      </form>

      <section style={{ marginTop: 32 }}>
        <h2>School records ({filteredLogs.length})</h2>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12, marginBottom: 20, background: "#f8fafc", padding: 16, borderRadius: 12 }}>
          <label style={{ fontWeight: 600 }}>Search records
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, details or person..." style={inputStyle} />
          </label>
          <label style={{ fontWeight: 600 }}>Filter by category
            <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} style={inputStyle}>
              <option value="all">All categories</option>
              {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label style={{ fontWeight: 600 }}>Filter by class
            <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} style={inputStyle}>
              <option value="all">All classes</option>
              {classes.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        </div>

        {loading ? <p>Loading school records...</p> : filteredLogs.length === 0 ? (
          <div style={{ padding: 25, textAlign: "center", border: "1px dashed #cbd5e1", borderRadius: 12, color: "#64748b" }}>
            No school records found. Create your first record above.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            {filteredLogs.map((item) => (
              <article key={item.id} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 18, background: "#fff" }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ flex: "1 1 280px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 9, fontSize: 13 }}>
                      <span style={{ background: "#eff6ff", color: "#1d4ed8", padding: "4px 9px", borderRadius: 20 }}>{categoryLabel(item.category)}</span>
                      {item.class_name && <span style={{ background: "#f1f5f9", color: "#334155", padding: "4px 9px", borderRadius: 20 }}>{item.class_name}</span>}
                      <span style={{ color: "#64748b", padding: "4px 0" }}>{item.log_date}</span>
                      {item.confidentiality === "restricted" && <span style={{ background: "#fff1f2", color: "#be123c", padding: "4px 9px", borderRadius: 20 }}>Restricted</span>}
                    </div>
                    <h3 style={{ margin: "0 0 8px", fontSize: 19 }}>{item.title}</h3>
                    {item.person_name && <p style={{ margin: "0 0 8px", color: "#475569", fontSize: 14 }}>Person involved: {item.person_name}</p>}
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
                    <button type="button" onClick={() => editLog(item)} style={buttonStyle}>Edit</button>
                    <button type="button" onClick={() => deleteLog(item)} style={{ ...buttonStyle, color: "#b91c1c", borderColor: "#fecaca" }}>Delete</button>
                  </div>
                </div>
                <p style={{ whiteSpace: "pre-wrap", color: "#334155", lineHeight: 1.6, marginBottom: 0 }}>{item.details}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

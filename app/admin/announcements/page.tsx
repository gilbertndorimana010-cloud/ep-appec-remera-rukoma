"use client";

import { useEffect, useState } from "react";

type Announcement = {
  id: string;
  title: string;
  content: string;
  audience: string;
  is_published: boolean;
  publish_at: string | null;
  expires_at: string | null;
  created_at: string;
};

const emptyForm = {
  title: "",
  content: "",
  audience: "all",
  is_published: false,
  publish_at: "",
  expires_at: "",
};

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadAnnouncements() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/announcements", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load announcements.");
      setItems(data.announcements || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load announcements.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnnouncements();
  }, []);

  function updateField(field: string, value: string | boolean) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function editAnnouncement(item: Announcement) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      content: item.content,
      audience: item.audience || "all",
      is_published: item.is_published,
      publish_at: item.publish_at ? item.publish_at.slice(0, 16) : "",
      expires_at: item.expires_at ? item.expires_at.slice(0, 16) : "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function saveAnnouncement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const payload = {
        ...form,
        publish_at: form.publish_at ? new Date(form.publish_at).toISOString() : null,
        expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      };

      const response = await fetch("/api/admin/announcements", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { ...payload, id: editingId } : payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save announcement.");

      setMessage(editingId ? "Announcement updated successfully." : "Announcement created successfully.");
      resetForm();
      await loadAnnouncements();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save announcement.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(item: Announcement) {
    const response = await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, is_published: !item.is_published }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || "Could not change publication status.");
      return;
    }
    setMessage(item.is_published ? "Announcement unpublished." : "Announcement published.");
    await loadAnnouncements();
  }

  async function deleteAnnouncement(item: Announcement) {
    if (!window.confirm(`Delete "${item.title}" permanently?`)) return;
    const response = await fetch("/api/admin/announcements", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || "Could not delete announcement.");
      return;
    }
    setMessage("Announcement deleted.");
    if (editingId === item.id) resetForm();
    await loadAnnouncements();
  }

  const inputStyle = {
    width: "100%",
    padding: "12px",
    border: "1px solid #cbd5e1",
    borderRadius: "9px",
    marginTop: "6px",
    font: "inherit",
    boxSizing: "border-box" as const,
  };

  return (
    <main style={{ maxWidth: 1050, margin: "0 auto", padding: "32px 18px", color: "#172033" }}>
      <a href="/admin" style={{ color: "#2563eb", textDecoration: "none" }}>← Admin dashboard</a>
      <h1 style={{ fontSize: 30, marginBottom: 8 }}>School Announcements</h1>
      <p style={{ color: "#64748b", marginTop: 0 }}>Create and manage official school notices for the website.</p>

      {message && (
        <div role="status" style={{ padding: 12, margin: "16px 0", borderRadius: 9, background: "#eff6ff", color: "#1e40af" }}>
          {message}
        </div>
      )}

      <form onSubmit={saveAnnouncement} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 22, boxShadow: "0 4px 16px #0f172a0a" }}>
        <h2 style={{ marginTop: 0 }}>{editingId ? "Edit announcement" : "Create announcement"}</h2>

        <label style={{ display: "block", fontWeight: 600 }}>Announcement title
          <input required maxLength={180} value={form.title} onChange={(e) => updateField("title", e.target.value)} style={inputStyle} placeholder="Enter announcement title" />
        </label>

        <label style={{ display: "block", fontWeight: 600, marginTop: 16 }}>Full announcement
          <textarea required rows={6} value={form.content} onChange={(e) => updateField("content", e.target.value)} style={{ ...inputStyle, resize: "vertical" }} placeholder="Write the announcement details..." />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginTop: 16 }}>
          <label style={{ fontWeight: 600 }}>Audience
            <select value={form.audience} onChange={(e) => updateField("audience", e.target.value)} style={inputStyle}>
              <option value="all">Everyone</option>
              <option value="students">Students</option>
              <option value="teachers">Teachers</option>
              <option value="parents">Parents</option>
            </select>
          </label>
          <label style={{ fontWeight: 600 }}>Publish from (optional)
            <input type="datetime-local" value={form.publish_at} onChange={(e) => updateField("publish_at", e.target.value)} style={inputStyle} />
          </label>
          <label style={{ fontWeight: 600 }}>Expiry date (optional)
            <input type="datetime-local" value={form.expires_at} onChange={(e) => updateField("expires_at", e.target.value)} style={inputStyle} />
          </label>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 18 }}>
          <input type="checkbox" checked={form.is_published} onChange={(e) => updateField("is_published", e.target.checked)} />
          Publish this announcement
        </label>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 20 }}>
          <button disabled={saving} type="submit" style={{ background: "#1d4ed8", color: "#fff", border: 0, borderRadius: 9, padding: "12px 20px", fontWeight: 700, cursor: "pointer" }}>
            {saving ? "Saving..." : editingId ? "Save changes" : "Create announcement"}
          </button>
          {editingId && <button type="button" onClick={resetForm} style={{ padding: "12px 18px", border: "1px solid #cbd5e1", borderRadius: 9, background: "#fff", cursor: "pointer" }}>Cancel editing</button>}
        </div>
      </form>

      <section style={{ marginTop: 32 }}>
        <h2>All announcements ({items.length})</h2>
        {loading ? <p>Loading announcements...</p> : items.length === 0 ? <p>No announcements have been created yet.</p> : (
          <div style={{ display: "grid", gap: 14 }}>
            {items.map((item) => (
              <article key={item.id} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 18, background: "#fff" }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
                  <div>
                    <h3 style={{ margin: "0 0 8px" }}>{item.title}</h3>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, color: "#64748b", fontSize: 13 }}>
                      <span>Audience: {item.audience}</span>
                      <span>•</span>
                      <span>{item.is_published ? "Published" : "Draft / unpublished"}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button onClick={() => togglePublished(item)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>{item.is_published ? "Unpublish" : "Publish"}</button>
                    <button onClick={() => editAnnouncement(item)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Edit</button>
                    <button onClick={() => deleteAnnouncement(item)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #fecaca", color: "#b91c1c", background: "#fff", cursor: "pointer" }}>Delete</button>
                  </div>
                </div>
                <p style={{ whiteSpace: "pre-wrap", color: "#334155", marginBottom: 0 }}>{item.content}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

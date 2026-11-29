"use client";

import { useEffect, useState } from "react";

type SchoolEvent = {
  id: string;
  title: string;
  description: string | null;
  venue: string | null;
  event_date: string;
  end_date: string | null;
  audience: string;
  is_published: boolean;
};

const emptyForm = {
  title: "",
  description: "",
  venue: "",
  event_date: "",
  end_date: "",
  audience: "all",
  is_published: false,
};

export default function AdminEventsPage() {
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadEvents() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/events", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load events.");
      setEvents(data.events || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load events.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, []);

  function updateField(field: string, value: string | boolean) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
  }

  function editEvent(item: SchoolEvent) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description || "",
      venue: item.venue || "",
      event_date: item.event_date ? item.event_date.slice(0, 16) : "",
      end_date: item.end_date ? item.end_date.slice(0, 16) : "",
      audience: item.audience || "all",
      is_published: item.is_published,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const payload = {
        ...form,
        event_date: new Date(form.event_date).toISOString(),
        end_date: form.end_date ? new Date(form.end_date).toISOString() : null,
      };

      const response = await fetch("/api/admin/events", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { ...payload, id: editingId } : payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save event.");

      setMessage(editingId ? "Event updated successfully." : "Event created successfully.");
      resetForm();
      await loadEvents();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save event.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(item: SchoolEvent) {
    const response = await fetch("/api/admin/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, is_published: !item.is_published }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || "Could not change publication status.");
      return;
    }
    setMessage(item.is_published ? "Event unpublished." : "Event published.");
    await loadEvents();
  }

  async function deleteEvent(item: SchoolEvent) {
    if (!window.confirm(`Delete "${item.title}" permanently?`)) return;

    const response = await fetch("/api/admin/events", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || "Could not delete event.");
      return;
    }

    setMessage("Event deleted.");
    if (editingId === item.id) resetForm();
    await loadEvents();
  }

  const inputStyle = {
    width: "100%",
    padding: 12,
    border: "1px solid #cbd5e1",
    borderRadius: 9,
    marginTop: 6,
    font: "inherit",
    boxSizing: "border-box" as const,
  };

  return (
    <main style={{ maxWidth: 1050, margin: "0 auto", padding: "32px 18px", color: "#172033" }}>
      <a href="/admin" style={{ color: "#2563eb", textDecoration: "none" }}>← Admin dashboard</a>
      <h1 style={{ fontSize: 30, marginBottom: 8 }}>School Events</h1>
      <p style={{ color: "#64748b", marginTop: 0 }}>Schedule and publish school activities, meetings, examinations, and important dates.</p>

      {message && (
        <div role="status" style={{ padding: 12, margin: "16px 0", borderRadius: 9, background: "#eff6ff", color: "#1e40af" }}>
          {message}
        </div>
      )}

      <form onSubmit={saveEvent} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 22, boxShadow: "0 4px 16px #0f172a0a" }}>
        <h2 style={{ marginTop: 0 }}>{editingId ? "Edit event" : "Create school event"}</h2>

        <label style={{ display: "block", fontWeight: 600 }}>Event title
          <input required maxLength={180} value={form.title} onChange={(e) => updateField("title", e.target.value)} style={inputStyle} placeholder="Enter event title" />
        </label>

        <label style={{ display: "block", fontWeight: 600, marginTop: 16 }}>Description
          <textarea rows={5} value={form.description} onChange={(e) => updateField("description", e.target.value)} style={{ ...inputStyle, resize: "vertical" }} placeholder="Describe the event and important information..." />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginTop: 16 }}>
          <label style={{ fontWeight: 600 }}>Venue
            <input value={form.venue} onChange={(e) => updateField("venue", e.target.value)} style={inputStyle} placeholder="e.g. School assembly hall" />
          </label>
          <label style={{ fontWeight: 600 }}>Start date and time
            <input required type="datetime-local" value={form.event_date} onChange={(e) => updateField("event_date", e.target.value)} style={inputStyle} />
          </label>
          <label style={{ fontWeight: 600 }}>End date and time (optional)
            <input type="datetime-local" value={form.end_date} onChange={(e) => updateField("end_date", e.target.value)} style={inputStyle} />
          </label>
          <label style={{ fontWeight: 600 }}>Audience
            <select value={form.audience} onChange={(e) => updateField("audience", e.target.value)} style={inputStyle}>
              <option value="all">Everyone</option>
              <option value="students">Students</option>
              <option value="teachers">Teachers</option>
              <option value="parents">Parents</option>
            </select>
          </label>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 18 }}>
          <input type="checkbox" checked={form.is_published} onChange={(e) => updateField("is_published", e.target.checked)} />
          Publish this event
        </label>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 20 }}>
          <button disabled={saving} type="submit" style={{ background: "#1d4ed8", color: "#fff", border: 0, borderRadius: 9, padding: "12px 20px", fontWeight: 700, cursor: "pointer" }}>
            {saving ? "Saving..." : editingId ? "Save changes" : "Create event"}
          </button>
          {editingId && <button type="button" onClick={resetForm} style={{ padding: "12px 18px", border: "1px solid #cbd5e1", borderRadius: 9, background: "#fff", cursor: "pointer" }}>Cancel editing</button>}
        </div>
      </form>

      <section style={{ marginTop: 32 }}>
        <h2>All school events ({events.length})</h2>
        {loading ? <p>Loading events...</p> : events.length === 0 ? <p>No events have been created yet.</p> : (
          <div style={{ display: "grid", gap: 14 }}>
            {events.map((item) => (
              <article key={item.id} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 18, background: "#fff" }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
                  <div>
                    <h3 style={{ margin: "0 0 8px" }}>{item.title}</h3>
                    <div style={{ color: "#64748b", fontSize: 13 }}>
                      {new Date(item.event_date).toLocaleString()} · {item.venue || "Venue not specified"} · {item.audience} · {item.is_published ? "Published" : "Unpublished"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button onClick={() => togglePublished(item)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>{item.is_published ? "Unpublish" : "Publish"}</button>
                    <button onClick={() => editEvent(item)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Edit</button>
                    <button onClick={() => deleteEvent(item)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #fecaca", color: "#b91c1c", background: "#fff", cursor: "pointer" }}>Delete</button>
                  </div>
                </div>
                {item.description && <p style={{ whiteSpace: "pre-wrap", color: "#334155", marginBottom: 0 }}>{item.description}</p>}
                {item.end_date && <p style={{ color: "#64748b", fontSize: 13 }}>Ends: {new Date(item.end_date).toLocaleString()}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

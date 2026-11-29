"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

type Teacher = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  classes: string[];
};

type ClassSubject = {
  id: string;
  class_name: string;
  subject_name: string;
  max_marks: number;
};

type SubjectAssignment = {
  id: string;
  teacher_id: string;
  class_subject_id: string;
};

type StaffMember = {
  id: string;
  staff_code: string;
  full_name: string;
  gender: string;
  category: string;
  qualification: string;
  periods_per_week: number;
  academic_year: string;
  teacher_id: string | null;
  is_active: boolean;
};

type ClassTeacherAssignment = { id: string; class_name: string; teacher_id: string; academic_year: string };

const classOptions = [
  "P1A", "P1B", "P2A", "P2B",
  "P3A", "P3B", "P4A", "P4B",
  "P5A", "P5B", "P5C",
  "P6A", "P6B", "P6C",
];

export default function AdminTeachersPage() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [subjects, setSubjects] = useState<ClassSubject[]>([]);
  const [subjectAssignments, setSubjectAssignments] = useState<SubjectAssignment[]>([]);
  const [staffRecords, setStaffRecords] = useState<StaffMember[]>([]);
  const [classTeacherAssignments, setClassTeacherAssignments] = useState<ClassTeacherAssignment[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<Record<string, string>>({});
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState("");
  const [editingPhone, setEditingPhone] = useState<Record<string, string>>({});
  const [savingPhone, setSavingPhone] = useState("");

  async function loadTeachers() {
    setLoading(true);

    try {
      const [classResponse, subjectResponse, staffResponse, classTeacherResponse] = await Promise.all([
        fetch("/api/admin/teacher-classes", { cache: "no-store" }),
        fetch("/api/admin/teacher-subject-assignments", { cache: "no-store" }),
        fetch("/api/admin/staff?academic_year=2026%2F2027", { cache: "no-store" }),
        fetch("/api/admin/class-teachers?academic_year=2026%2F2027", { cache: "no-store" }),
      ]);

      const classData = await classResponse.json();
      const subjectData = await subjectResponse.json();
      const staffData = await staffResponse.json();
      const classTeacherData = await classTeacherResponse.json();

      if (!classResponse.ok) {
        throw new Error(classData.error || "Could not load teachers.");
      }

      if (!subjectResponse.ok) {
        throw new Error(subjectData.error || "Could not load subject assignments.");
      }

      if (!staffResponse.ok) {
        throw new Error(staffData.error || "Could not load the Staff Register.");
      }

      setTeachers(classData.teachers || []);
      setSubjects(subjectData.subjects || []);
      setSubjectAssignments(subjectData.subjectAssignments || []);
      setStaffRecords(staffData.staff || []);
      setClassTeacherAssignments(classTeacherData.assignments || []);

      setSelectedClasses((previous) => {
        const next = { ...previous };

        for (const teacher of classData.teachers || []) {
          if (
            !next[teacher.id] ||
            !teacher.classes.includes(next[teacher.id])
          ) {
            next[teacher.id] = teacher.classes[0] || "";
          }
        }

        return next;
      });
    } catch (error) {
      setMessage(
        "Error loading teacher information: " +
        (error instanceof Error ? error.message : "Request failed.")
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTeachers();
  }, []);


  const availableStaff = staffRecords.filter((member) =>
    member.category === "Teacher" &&
    member.is_active &&
    !member.teacher_id &&
    !teachers.some((teacher) => {
      const staffName = member.full_name.trim().toLowerCase();
      const teacherName = teacher.full_name.trim().toLowerCase();
      return staffName === teacherName || staffName.endsWith(" " + teacherName);
    })
  );
  async function assignClassTeacher(className: string, teacherId: string) {
    setMessage("");
    setSavingAssignment("class-teacher:" + className);

    try {
      const response = await fetch("/api/admin/class-teachers", {
        method: teacherId ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          className,
          teacherId,
          academicYear: "2026/2027",
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save class-teacher assignment.");
      }

      setMessage(
        teacherId
          ? "Class teacher assigned to " + className + "."
          : "Class-teacher assignment removed for " + className + "."
      );

      await loadTeachers();
    } catch (error) {
      setMessage("Error: " + (error instanceof Error ? error.message : "Could not save assignment."));
    } finally {
      setSavingAssignment("");
    }
  }
  async function handleAddTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!selectedStaffId || !phone.trim() || !password) {
      setMessage("Please select a teacher and enter their phone number and password.");
      return;
    }

    if (password.length < 6) {
      setMessage("Password must be at least 6 characters.");
      return;
    }

    setCreating(true);

    try {
      const response = await fetch("/api/admin/create-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staff_member_id: selectedStaffId,
          phone: phone.trim(),
          password,
          role: "teacher",
          subject: subject.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setMessage("Error: " + (result.error || "Failed to create teacher."));
        return;
      }

      setSelectedStaffId("");
      setPhone("");
      setPassword("");
      setSubject("");
      setMessage("Teacher account created and linked successfully.");
      await loadTeachers();
    } catch {
      setMessage("Error: Could not connect to the server.");
    } finally {
      setCreating(false);
    }
  }

  async function toggleClass(
    teacherId: string,
    className: string,
    currentlyAssigned: boolean
  ) {
    const key = `${teacherId}:${className}`;
    setSavingAssignment(key);
    setMessage("");

    try {
      const response = await fetch("/api/admin/teacher-classes", {
        method: currentlyAssigned ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId, className }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update class assignment.");
      }

      setMessage(
        currentlyAssigned
          ? `${className} removed from teacher.`
          : `${className} assigned successfully.`
      );

      await loadTeachers();
    } catch (error) {
      setMessage(
        "Error: " + (error instanceof Error ? error.message : "Could not save assignment.")
      );
    } finally {
      setSavingAssignment("");
    }
  }

  async function toggleSubject(
    teacherId: string,
    className: string,
    classSubjectId: string,
    currentlyAssigned: boolean
  ) {
    const key = `${teacherId}:${classSubjectId}`;
    setSavingAssignment(key);
    setMessage("");

    try {
      const response = await fetch("/api/admin/teacher-subject-assignments", {
        method: currentlyAssigned ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          currentlyAssigned
            ? { teacherId, classSubjectId }
            : { teacherId, className, classSubjectId }
        ),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update subject assignment.");
      }

      setMessage(
        currentlyAssigned
          ? "Subject assignment removed."
          : "Subject assigned successfully."
      );

      await loadTeachers();
    } catch (error) {
      setMessage(
        "Error: " + (error instanceof Error ? error.message : "Could not save subject.")
      );
    } finally {
      setSavingAssignment("");
    }
  }

  async function saveTeacherPhone(teacherId: string) {
    const newPhone = (editingPhone[teacherId] ?? "").trim();

    if (!newPhone) {
      setMessage("Enter the teacher's phone number.");
      return;
    }

    setSavingPhone(teacherId);
    setMessage("");

    try {
      const response = await fetch("/api/admin/update-teacher-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId, phone: newPhone }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update phone number.");
      }

      setMessage("Teacher phone number and login username updated successfully.");
      setEditingPhone((previous) => {
        const next = { ...previous };
        delete next[teacherId];
        return next;
      });

      await loadTeachers();
    } catch (error) {
      setMessage(
        "Error: " + (error instanceof Error ? error.message : "Could not update phone number.")
      );
    } finally {
      setSavingPhone("");
    }
  }
  async function deleteTeacher(id: string) {
    if (!window.confirm("Are you sure you want to delete this teacher?")) return;

    setMessage("");

    try {
      const response = await fetch("/api/admin/delete-teacher", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to delete teacher.");
      }

      setMessage("Teacher account deleted successfully.");
      await loadTeachers();
    } catch (error) {
      setMessage(
        "Error: " + (error instanceof Error ? error.message : "Could not delete teacher.")
      );
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      background: "#f1f5f9",
      fontFamily: "Arial, sans-serif",
      padding: "30px 18px",
    }}>
      <header style={{
        maxWidth: "1150px",
        margin: "0 auto 28px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "16px",
      }}>
        <div>
          <h1 style={{ color: "#123c69", margin: 0 }}>Manage Teachers</h1>
          <p style={{ color: "#64748b", marginTop: "8px" }}>
            Assign each teacher to multiple classes and subjects.
          </p>
        </div>
        <Link href="/admin" style={{
          background: "#123c69",
          color: "white",
          textDecoration: "none",
          padding: "11px 18px",
          borderRadius: "8px",
          fontWeight: 700,
        }}>
          Back to Admin
        </Link>
      </header>

      <section style={{ maxWidth: "1150px", margin: "0 auto" }}>
        {message && (
          <div style={{
            padding: "14px 18px",
            marginBottom: "20px",
            borderRadius: "9px",
            background: message.startsWith("Error") ? "#fee2e2" : "#dcfce7",
            color: message.startsWith("Error") ? "#991b1b" : "#166534",
            fontWeight: 600,
          }}>
            {message}
          </div>
        )}

        <div style={panelStyle}>
          <h2 style={headingStyle}>Create Teacher Account</h2>

          <form onSubmit={handleAddTeacher}>
            <div style={gridStyle}>
              <div>
                <label style={labelStyle}>Official Teacher Name</label>
                <select
                  value={selectedStaffId}
                  onChange={(event) => setSelectedStaffId(event.target.value)}
                  style={inputStyle}
                  required
                >
                  <option value="">Select teacher from staff register</option>
                  {availableStaff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name}
                    </option>
                  ))}
                </select>
                {availableStaff.length === 0 && (
                  <p style={{ color: "#b45309", fontSize: "12px" }}>
                    No unlinked teachers are currently available for new accounts.
                  </p>
                )}
              </div>
              <div>
                <label style={labelStyle}>Teacher Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="Enter the teacher's real phone number"
                  autoComplete="tel"
                  style={inputStyle}
                  required
                />
              </div>
              <div>
                <label style={labelStyle}>Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Minimum 6 characters"
                  style={inputStyle}
                  required
                />
              </div>
              <div>
                <label style={labelStyle}>Primary Subject (optional)</label>
                <input
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="Example: Mathematics"
                  style={inputStyle}
                />
              </div>
            </div>

            <button type="submit" disabled={creating} style={buttonStyle}>
              {creating ? "Creating Account..." : "Create Teacher Account"}
            </button>
          </form>
        </div>

        <div style={panelStyle}>
          <h2 style={headingStyle}>Official Staff Register - 2026/2027</h2>
          <p style={{ color: "#64748b", fontSize: "14px" }}>
            Staff records imported from the official school staff report.
            These records are separate from login accounts.
          </p>

          <div style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "18px",
          }}>
            <div style={staffSummaryStyle}>
              <strong>{staffRecords.length}</strong>
              <span>Total Staff</span>
            </div>
            <div style={staffSummaryStyle}>
              <strong>{staffRecords.filter((item) => item.category === "Teacher").length}</strong>
              <span>Teachers</span>
            </div>
            <div style={staffSummaryStyle}>
              <strong>{staffRecords.filter((item) => item.category === "Administrative").length}</strong>
              <span>Administrative</span>
            </div>
          </div>

          {loading ? (
            <p>Loading staff register...</p>
          ) : staffRecords.length === 0 ? (
            <p style={{ color: "#b45309" }}>No staff records were returned for 2026/2027.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "13px",
                minWidth: "850px",
              }}>
                <thead>
                  <tr style={{ background: "#eff6ff", color: "#123c69", textAlign: "left" }}>
                    {["No.", "Staff Code", "Full Name", "Gender", "Category", "Qualification", "Periods/Week", "Login Account"].map((heading) => (
                      <th key={heading} style={staffCellStyle}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {staffRecords.map((member, index) => (
                    <tr key={member.id}>
                      <td style={staffCellStyle}>{index + 1}</td>
                      <td style={staffCellStyle}>{member.staff_code}</td>
                      <td style={staffCellStyle}>{member.full_name}</td>
                      <td style={staffCellStyle}>{member.gender}</td>
                      <td style={staffCellStyle}>{member.category}</td>
                      <td style={staffCellStyle}>{member.qualification}</td>
                      <td style={staffCellStyle}>{member.periods_per_week}</td>
                      <td style={staffCellStyle}>
                        {member.teacher_id ? "Linked" : "Not linked"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={panelStyle}>
          <h2 style={headingStyle}>Teacher Class and Subject Assignments</h2>
          <p style={{ color: "#64748b", fontSize: "14px" }}>
            First assign the teacher to a class. Then select that class to assign
            the specific subjects they teach. A teacher may have different subjects
            in different classes.
          </p>

          {loading ? (
            <p>Loading teachers and subject assignments...</p>
          ) : teachers.length === 0 ? (
            <p style={{ color: "#777" }}>No teachers have been added yet.</p>
          ) : (
            <div style={{ display: "grid", gap: "20px" }}>
              {teachers.map((teacher, index) => {
                const selectedClass = selectedClasses[teacher.id] || "";
                const classSubjects = subjects.filter(
                  (item) => item.class_name === selectedClass
                );

                return (
                  <article key={teacher.id} style={teacherCardStyle}>
                    <div style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                      gap: "12px",
                    }}>
                      <div>
                        <h3 style={{ margin: 0, color: "#123c69" }}>
                          {index + 1}. {teacher.full_name}
                        </h3>
                        <p style={{ margin: "7px 0", color: "#475569" }}>
                          {teacher.email}
                        </p>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", margin: "9px 0" }}>
                          <input
                            type="tel"
                            value={editingPhone[teacher.id] ?? teacher.phone ?? ""}
                            onChange={(event) =>
                              setEditingPhone((previous) => ({
                                ...previous,
                                [teacher.id]: event.target.value,
                              }))
                            }
                            placeholder="Teacher login phone number"
                            style={{ ...inputStyle, maxWidth: "230px" }}
                            aria-label={`Phone number for ${teacher.full_name}`}
                          />
                          <button
                            type="button"
                            onClick={() => saveTeacherPhone(teacher.id)}
                            disabled={savingPhone === teacher.id}
                            style={{ ...deleteButtonStyle, background: "#123c69", opacity: savingPhone === teacher.id ? 0.6 : 1 }}
                          >
                            {savingPhone === teacher.id ? "Saving..." : "Save Phone"}
                          </button>
                        </div>
                        <p style={{ margin: "3px 0 7px", color: "#64748b", fontSize: "12px" }}>
                          This phone number is the teacher's login username.
                        </p>
                        <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                          Profile subject: {teacher.subject || "-"}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteTeacher(teacher.id)}
                        style={deleteButtonStyle}
                      >
                        Delete Teacher
                      </button>
                    </div>

                    <div style={sectionStyle}>
                      <strong style={{ color: "#123c69" }}>Assigned Classes</strong>
                      <p style={hintStyle}>
                        Select every class this teacher is responsible for.
                      </p>

                      <div style={classGridStyle}>
                        {classOptions.map((className) => {
                          const assigned = teacher.classes.includes(className);
                          const key = `${teacher.id}:${className}`;

                          return (
                            <label key={className} style={{
                              ...classLabelStyle,
                              borderColor: assigned ? "#93c5fd" : "#e2e8f0",
                              background: assigned ? "#eff6ff" : "white",
                              color: assigned ? "#1d4ed8" : "#475569",
                            }}>
                              <input
                                type="checkbox"
                                checked={assigned}
                                disabled={savingAssignment !== ""}
                                onChange={() => toggleClass(
                                  teacher.id,
                                  className,
                                  assigned
                                )}
                              />
                              {className}
                              {savingAssignment === key ? " ..." : ""}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div style={sectionStyle}>
                      <strong style={{ color: "#123c69" }}>
                        Subject Assignments
                      </strong>
                      <p style={hintStyle}>
                        Choose a class to see its subjects. Tick only the subjects
                        this teacher actually teaches.
                      </p>

                      <select
                        value={selectedClass}
                        onChange={(event) => setSelectedClasses((previous) => ({
                          ...previous,
                          [teacher.id]: event.target.value,
                        }))}
                        style={{ ...inputStyle, maxWidth: "300px" }}
                      >
                        <option value="">Choose an assigned class</option>
                        {teacher.classes.map((className) => (
                          <option key={className} value={className}>
                            {className}
                          </option>
                        ))}
                      </select>

                      {selectedClass && (
                        <div style={{ marginTop: "15px" }}>
                          {classSubjects.length === 0 ? (
                            <p style={{ color: "#b45309" }}>
                              No active subjects are configured for {selectedClass}.
                            </p>
                          ) : (
                            <div style={subjectGridStyle}>
                              {classSubjects.map((item) => {
                                const assigned = subjectAssignments.some(
                                  (assignment) =>
                                    assignment.teacher_id === teacher.id &&
                                    assignment.class_subject_id === item.id
                                );
                                const key = `${teacher.id}:${item.id}`;

                                return (
                                  <label key={item.id} style={{
                                    ...subjectLabelStyle,
                                    borderColor: assigned ? "#86efac" : "#e2e8f0",
                                    background: assigned ? "#f0fdf4" : "white",
                                  }}>
                                    <input
                                      type="checkbox"
                                      checked={assigned}
                                      disabled={savingAssignment !== ""}
                                      onChange={() => toggleSubject(
                                        teacher.id,
                                        selectedClass,
                                        item.id,
                                        assigned
                                      )}
                                    />
                                    <span>
                                      <strong>{item.subject_name}</strong>
                                      <span style={{
                                        display: "block",
                                        color: "#64748b",
                                        fontSize: "12px",
                                        marginTop: "4px",
                                      }}>
                                        Maximum marks: {item.max_marks}
                                      </span>
                                    </span>
                                    {savingAssignment === key ? " ..." : ""}
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      <p style={{
                        marginTop: "14px",
                        fontSize: "13px",
                        color: "#475569",
                      }}>
                        Total subject assignments: {
                          subjectAssignments.filter(
                            (item) => item.teacher_id === teacher.id
                          ).length
                        }
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

const staffSummaryStyle = {
  background: "#eff6ff",
  border: "1px solid #dbeafe",
  borderRadius: "9px",
  padding: "12px 18px",
  minWidth: "115px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "5px",
  color: "#123c69",
};

const staffCellStyle = {
  padding: "11px 9px",
  borderBottom: "1px solid #e2e8f0",
  textAlign: "left" as const,
};

const panelStyle = {
  background: "white",
  padding: "25px",
  borderRadius: "14px",
  boxShadow: "0 3px 15px rgba(0,0,0,0.05)",
  marginBottom: "25px",
};

const headingStyle = {
  color: "#123c69",
  marginTop: 0,
};

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "18px",
};

const labelStyle = {
  display: "block",
  marginBottom: "7px",
  fontWeight: "bold" as const,
  color: "#333",
};

const inputStyle = {
  width: "100%",
  padding: "12px",
  border: "1px solid #ccc",
  borderRadius: "6px",
  boxSizing: "border-box" as const,
  fontSize: "15px",
};

const buttonStyle = {
  marginTop: "20px",
  background: "#123c69",
  color: "white",
  border: "none",
  padding: "12px 22px",
  borderRadius: "7px",
  cursor: "pointer",
  fontSize: "15px",
  fontWeight: 700,
};

const teacherCardStyle = {
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "20px",
  background: "#fbfdff",
};

const sectionStyle = {
  marginTop: "18px",
  paddingTop: "16px",
  borderTop: "1px solid #e2e8f0",
};

const hintStyle = {
  color: "#64748b",
  fontSize: "13px",
  margin: "5px 0 13px",
};

const classGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(90px, 1fr))",
  gap: "9px",
};

const classLabelStyle = {
  display: "flex",
  alignItems: "center",
  gap: "7px",
  padding: "10px",
  borderRadius: "7px",
  border: "1px solid",
  fontWeight: 700,
  fontSize: "13px",
  cursor: "pointer",
};

const subjectGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
  gap: "10px",
};

const subjectLabelStyle = {
  display: "flex",
  alignItems: "center",
  gap: "10px",
  padding: "13px",
  borderRadius: "8px",
  border: "1px solid",
  color: "#334155",
  cursor: "pointer",
};

const deleteButtonStyle = {
  background: "#dc2626",
  color: "white",
  border: "none",
  padding: "8px 13px",
  borderRadius: "6px",
  cursor: "pointer",
};






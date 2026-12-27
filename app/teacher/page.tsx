import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export default async function TeacherPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/teacher/login");

  const { data: teacher } = await supabase
    .from("teachers")
    .select("id,full_name,auth_user_id")
    .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
    .maybeSingle();

  if (!teacher) {
    return (
      <main style={{ maxWidth: 900, margin: "50px auto", padding: 24 }}>
        <h1>Teacher account not linked</h1>
        <p>Please contact the school administrator to link your teacher account.</p>
      </main>
    );
  }

  const [{ data: classRows }, { data: assignmentRows }] = await Promise.all([
    supabase
      .from("teacher_classes")
      .select("class_name")
      .eq("teacher_id", teacher.id),
    supabase
      .from("teacher_subject_assignments")
      .select("class_subject_id")
      .eq("teacher_id", teacher.id),
  ]);

  const classes = [...new Set((classRows || []).map((item) => item.class_name))];
  const subjectIds = [...new Set((assignmentRows || []).map((item) => item.class_subject_id))];

  const { data: subjects } = subjectIds.length
    ? await supabase
        .from("class_subjects")
        .select("id,class_name,subject_name")
        .in("id", subjectIds)
        .eq("is_active", true)
        .order("class_name")
        .order("subject_name")
    : { data: [] };

  const { data: learners } = classes.length
    ? await supabase
        .from("students")
        .select("id,class_name")
        .in("class_name", classes)
    : { data: [] };

  const subjectCount = (subjects || []).length;
  const learnerCount = (learners || []).length;
  const teacherName = teacher.full_name || user.email || "Teacher";

  return (
    <main style={{ maxWidth: 1150, margin: "0 auto", padding: "30px 20px", color: "#172033" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Image src="/school-logo.png" alt="EP APPEC Remera Rukoma school logo" width={64} height={65} style={{ objectFit: "contain" }} />
          <div>
            <p style={{ color: "#64748b", fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>EP APPEC REMERA RUKOMA</p>
            <h1 style={{ fontSize: 30, fontWeight: 800 }}>Welcome, {teacherName}</h1>
            <p style={{ color: "#64748b", marginTop: 6 }}>Your teaching dashboard and assigned responsibilities.</p>
          </div>
        </div>
        <Link href="/" style={{ color: "#155eef", fontWeight: 700 }}>School Home</Link>
      </header>

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 14, margin: "28px 0" }}>
        {[
          ["Assigned Classes", classes.length],
          ["Assigned Subjects", subjectCount],
          ["Learners in Your Classes", learnerCount],
        ].map(([label, value]) => (
          <div key={String(label)} style={{ padding: 20, border: "1px solid #e2e8f0", borderRadius: 12, background: "white" }}>
            <strong style={{ display: "block", fontSize: 30 }}>{value}</strong>
            <span style={{ color: "#64748b" }}>{label}</span>
          </div>
        ))}
      </section>

      <section style={{ marginBottom: 30 }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 14 }}>Your Classes and Subjects</h2>
        {classes.length === 0 ? (
          <p style={{ padding: 20, background: "#fff7ed", borderRadius: 10 }}>No classes have been assigned to your account yet. Contact the administrator.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))", gap: 14 }}>
            {classes.map((className) => {
              const classSubjects = (subjects || []).filter((subject) => subject.class_name === className);
              const classLearners = (learners || []).filter((learner) => learner.class_name === className).length;
              return (
                <article key={className} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 20 }}>
                  <h3 style={{ fontSize: 20, fontWeight: 800 }}>{className}</h3>
                  <p style={{ color: "#64748b", margin: "6px 0 12px" }}>{classLearners} learners</p>
                  {classSubjects.length ? (
                    <ul style={{ paddingLeft: 20, marginBottom: 14 }}>
                      {classSubjects.map((subject) => <li key={subject.id}>{subject.subject_name}</li>)}
                    </ul>
                  ) : (
                    <p style={{ color: "#b45309" }}>No subjects assigned in this class.</p>
                  )}
                  <Link href="/teacher/academic-marks" style={{ color: "#155eef", fontWeight: 700 }}>Open examination marks</Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 14 }}>Teacher Tools</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 }}>
          <Link href="/teacher/academic-marks" style={{ display: "block", padding: 20, borderRadius: 12, background: "#eff6ff", color: "#1e40af", textDecoration: "none", fontWeight: 800 }}>
            Examination Marks
            <p style={{ fontWeight: 400, marginTop: 8 }}>Enter official mid-term and end-of-term marks.</p>
          </Link>
          <Link href="/teacher/assessments" style={{ display: "block", padding: 20, borderRadius: 12, background: "#f0fdfa", color: "#115e59", textDecoration: "none", fontWeight: 800 }}>
            Quizzes and Assessments
            <p style={{ fontWeight: 400, marginTop: 8 }}>Manage online quizzes separately from school examination marks.</p>
          </Link>
          <Link href="/teacher/assignments" style={{ display: "block", padding: 20, borderRadius: 12, background: "#fff7ed", color: "#9a3412", textDecoration: "none", fontWeight: 800 }}>
            Homework and Exercises
            <p style={{ fontWeight: 400, marginTop: 8 }}>Create daily homework, set due dates, and manage student submissions.</p>
          </Link>
          <Link href="/teacher/materials" style={{ display: "block", padding: 20, borderRadius: 12, background: "#eef2ff", color: "#3730a3", textDecoration: "none", fontWeight: 800 }}>
            My Learning Materials
            <p style={{ fontWeight: 400, marginTop: 8 }}>Upload books, notes, exercises and revision PDFs for your assigned classes and subjects.</p>
          </Link>
          <Link href="/teacher/courses" style={{ display: "block", padding: 20, borderRadius: 12, background: "#f8fafc", color: "#334155", textDecoration: "none", fontWeight: 800 }}>
            Courses and Lessons
            <p style={{ fontWeight: 400, marginTop: 8 }}>Manage learning content and lessons.</p>
          </Link>
        </div>
      </section>

      <footer style={{ marginTop: 40, paddingTop: 18, borderTop: "1px solid #e2e8f0", color: "#64748b" }}>
        EP APPEC Remera Rukoma | Teacher Portal
      </footer>
    </main>
  );
}

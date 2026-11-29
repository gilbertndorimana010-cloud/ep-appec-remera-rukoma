"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Assessment = {
  id: string;
  course_id: string;
  lesson_id: string;
  status: string;
  title: string;
  instructions?: string;
  class_name?: string;
  total_marks: number;
  assessment_type: string;
  scope: string;
  time_limit_minutes?: number;
  attempt_limit?: number;
  available_from?: string | null;
  available_until?: string | null;
  lessons?: {
    lesson_id: string;
    lessons?: { title: string; lesson_number: number } | null;
  }[];
};

export default function StudentAssessmentsPage() {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadAssessments() {
      try {
        const response = await fetch("/api/quizzes", {
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load assessments.");
        }

        setAssessments(
          (data.quizzes || []).filter(
            (item: Assessment) => item.status === "published"
          )
        );
      } catch (err: any) {
        setError(err.message || "Could not load assessments.");
      } finally {
        setLoading(false);
      }
    }

    loadAssessments();
  }, []);

  return (
    <main className="student-performance-page">
      <nav className="student-performance-navbar">
        <Link href="/student" className="performance-logo">
          <div className="performance-logo-mark">EP</div>
          <div>
            <strong>EP APPEC</strong>
            <span>Remera Rukoma</span>
          </div>
        </Link>

        <div className="performance-nav">
          <Link href="/student">Home</Link>
          <Link href="/student/courses">My Courses</Link>
          <Link href="/student/assignments">Assignments</Link>
          <Link href="/student/materials">Materials</Link>
          <Link href="/student/performance">Performance</Link>
          <Link href="/">Logout</Link>
        </div>
      </nav>

      <section className="performance-hero">
        <span>LEARNING AND ASSESSMENT</span>
        <h1>My Assessments</h1>
        <p>
          View assessments published by your teachers, complete your quizzes
          and check your results in your performance dashboard.
        </p>
      </section>

      <section className="performance-content">
        <div className="performance-heading">
          <span>AVAILABLE TO YOUR CLASS</span>
          <h2>Published Assessments</h2>
          <p>
            Assessments may cover one lesson, several lessons or an entire course.
          </p>
        </div>

        {loading && <p>Loading your assessments...</p>}

        {error && (
          <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>
        )}

        {!loading && !error && assessments.length === 0 && (
          <div className="performance-course-card">
            <h3>No assessments available yet</h3>
            <p>
              Your teacher has not published an assessment for your class.
              Please check again later.
            </p>
          </div>
        )}

        <div style={{ display: "grid", gap: "20px" }}>
          {assessments.map((assessment) => (
            <article
              key={assessment.id}
              className="performance-course-card"
            >
              <div className="performance-course-header">
                <div>
                  <span>
                    {assessment.assessment_type || "ASSESSMENT"}
                  </span>
                  <h3>{assessment.title}</h3>
                  <p>
                    {assessment.scope === "course"
                      ? "Whole course assessment"
                      : assessment.scope === "multiple"
                        ? "Multiple lessons assessment"
                        : "Single lesson assessment"}
                  </p>
                </div>
                <div className="performance-circle">
                  {assessment.total_marks}
                </div>
              </div>

              {assessment.instructions && (
                <p>{assessment.instructions}</p>
              )}

              <p>
                <strong>Lessons covered:</strong>{" "}
                {assessment.lessons?.length
                  ? assessment.lessons
                      .map((item) => item.lessons?.title || "Lesson")
                      .join(", ")
                  : "Course assessment"}
              </p>

              <p>
                <strong>Total marks:</strong> {assessment.total_marks}
                {" · "}
                <strong>Time limit:</strong>{" "}
                {assessment.time_limit_minutes
                  ? `${assessment.time_limit_minutes} minutes`
                  : "No time limit"}
                {" · "}
                <strong>Attempts allowed:</strong>{" "}
                {assessment.attempt_limit || 1}
              </p>

              <Link
                href={
                  assessment.lessons?.[0]?.lesson_id
                    ? `/student/courses/${assessment.course_id}/lessons/${assessment.lessons[0].lesson_id}/quiz`
                    : "/student/courses"
                }
                className="performance-continue-btn"
              >
                Open Assessment →
              </Link>
            </article>
          ))}
        </div>

        <p style={{ marginTop: "30px" }}>
          <Link href="/student/performance">
            View my saved assessment results →
          </Link>
        </p>
      </section>

      <footer className="student-performance-footer">
        <strong>EP APPEC Remera Rukoma</strong>
        <span>© 2026 · District Kamonyi · Sector Rukoma</span>
      </footer>
    </main>
  );
}



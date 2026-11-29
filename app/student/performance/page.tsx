"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function PerformancePage() {
  const [quizResults, setQuizResults] = useState<any[]>([]);
  const [quizLoading, setQuizLoading] = useState(true);
  const [quizError, setQuizError] = useState("");

  useEffect(() => {
    async function loadQuizResults() {
      try {
        const response = await fetch("/api/quiz-results", {
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load assessment history.");
        }

        setQuizResults(data.results || []);
      } catch (error: any) {
        setQuizError(error.message || "Could not load assessment history.");
      } finally {
        setQuizLoading(false);
      }
    }

    loadQuizResults();
  }, []);

  return (
    <main className="student-performance-page">

      {/* NAVBAR */}
      <nav className="student-performance-navbar">

        <Link href="/student" className="performance-logo">

          <div className="performance-logo-mark">
            EP
          </div>

          <div>
            <strong>EP APPEC</strong>
            <span>Remera Rukoma</span>
          </div>

        </Link>

        <div className="performance-nav">

          <Link href="/student">
            Home
          </Link>

          <Link href="/student/courses">
            My Courses
          </Link>

          <Link href="/student/assignments">
            Assignments
          </Link>

          <Link href="/student/materials">
            Materials
          </Link>

          <Link href="/">
            Logout
          </Link>

        </div>

      </nav>


      {/* HERO */}

      <section className="performance-hero">

        <span>
          STUDENT PROGRESS
        </span>

        <h1>
          My Performance
        </h1>

        <p>
          Monitor your learning progress and see how far you
          have progressed through your courses.
        </p>

      </section>


      {/* CONTENT */}

      <section className="performance-content">

        <div className="performance-heading">

          <span>
            LEARNING OVERVIEW
          </span>

          <h2>
            Your Academic Progress
          </h2>

          <p>
            Keep studying regularly to improve your performance.
          </p>

        </div>


        {/* STATISTICS */}

        <div className="performance-stats">

          <div className="performance-stat-card">

            <div className="performance-stat-icon">LEARNING</div>

            <strong>
              1
            </strong>

            <span>
              Active Course
            </span>

          </div>


          <div className="performance-stat-card">

            <div className="performance-stat-icon">LESSONS</div>

            <strong>
              14
            </strong>

            <span>
              Total Lessons
            </span>

          </div>


          <div className="performance-stat-card">

            <div className="performance-stat-icon">PROGRESS</div>

            <strong>
              72%
            </strong>

            <span>
              Course Progress
            </span>

          </div>


          <div className="performance-stat-card">

            <div className="performance-stat-icon">STATUS</div>

            <strong>
              Good
            </strong>

            <span>
              Current Status
            </span>

          </div>

        </div>


        {/* COURSE PERFORMANCE */}

        <div className="performance-course-card">

          <div className="performance-course-header">

            <div>

              <span>
                COURSE PERFORMANCE
              </span>

              <h3>
                Mathematics
              </h3>

              <p>
                Your Class  14 Lessons
              </p>

            </div>

            <div className="performance-circle">
              72%
            </div>

          </div>


          <div className="performance-large-bar">

            <div></div>

          </div>


          <div className="performance-breakdown">

            <div>
              <strong>
                10
              </strong>

              <span>
                Lessons Completed
              </span>
            </div>

            <div>
              <strong>
                4
              </strong>

              <span>
                Lessons Remaining
              </span>
            </div>

            <div>
              <strong>
                72%
              </strong>

              <span>
                Overall Progress
              </span>
            </div>

          </div>


          <Link
            href="/student/courses"
            className="performance-continue-btn"
          >
            Continue Learning
          </Link>

        </div>


          {/* PERMANENT QUIZ HISTORY */}
        <div className="performance-course-card" style={{ marginTop: "32px" }}>
          <div className="performance-course-header">
            <div>
              <span>ASSESSMENT RECORDS</span>
              <h3>Quiz Results &amp; History</h3>
              <p>Your submitted assessments and saved results</p>
            </div>
            <div className="performance-circle">
              {quizResults.length}
            </div>
          </div>

          {quizLoading && <p>Loading your assessment records...</p>}

          {quizError && (
            <p role="alert" style={{ color: "#b91c1c" }}>{quizError}</p>
          )}

          {!quizLoading && !quizError && quizResults.length === 0 && (
            <p>You have no submitted assessments yet. Your results will appear here after you complete a quiz.</p>
          )}

          <div style={{ display: "grid", gap: "16px", marginTop: "20px" }}>
            {quizResults.map((result, index) => (
              <div
                key={result.id || `${result.quizId}-${index}`}
                style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  padding: "18px",
                  background: "#ffffff",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                  <div>
                    <strong>{result.quizTitle || "Assessment"}</strong>
                    <p style={{ margin: "6px 0", color: "#64748b" }}>
                      Attempt {result.attempt_number || index + 1}
                    </p>
                  </div>
                  <strong style={{ fontSize: "22px" }}>
                    {Number(result.percentage || 0)}%
                  </strong>
                </div>

                <p>
                  Score: {Number(result.score || 0)} / {Number(result.total_marks ?? result.totalMarks ?? 0)}
                </p>

                <p style={{ color: "#64748b", fontSize: "13px" }}>
                  Submitted: {result.createdAt || result.submitted_at || result.created_at
                    ? new Date(result.createdAt || result.submitted_at || result.created_at).toLocaleString()
                    : "Date unavailable"}
                </p>

                <p style={{ marginBottom: "8px" }}>
                  {result.feedback || "Your assessment result has been saved."}
                </p>

                {result.answers?.pendingReview && (
                  <p style={{ color: "#b45309", fontWeight: 600 }}>
                    Some answers are awaiting teacher review.
                  </p>
                )}

                {Array.isArray(result.answers?.graded) && (
                  <details style={{ marginTop: "10px" }}>
                    <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                      View answer feedback
                    </summary>
                    <div style={{ marginTop: "10px" }}>
                      {result.answers.graded.map((answer: any, answerIndex: number) => (
                        <p key={answer.questionId || answerIndex}>
                          Question {answerIndex + 1}:{" "}
                          {answer.awaitingReview
                            ? "Awaiting teacher review"
                            : answer.correct
                              ? "Correct"
                              : "Incorrect"}
                          {answer.explanation ? `  ${answer.explanation}` : ""}
                        </p>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        </div>
      {/* MOTIVATION */}

        <div className="performance-motivation">

          <div className="performance-motivation-icon">
            
          </div>

          <div>

            <span>
              KEEP GOING
            </span>

            <h2>
              You are making good progress.
            </h2>

            <p>
              Continue studying your Mathematics lessons and
              complete your remaining activities to reach
              your learning goals.
            </p>

          </div>

        </div>

      </section>


      {/* FOOTER */}

      <footer className="student-performance-footer">

        <strong>
          EP APPEC Remera Rukoma
        </strong>

        <span>
           2026  District Kamonyi  Sector Rukoma
        </span>

      </footer>

    </main>
  );
}



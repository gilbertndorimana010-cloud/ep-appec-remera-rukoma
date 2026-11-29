"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";

const supabase = createClient();

type Course = {
  id: string;
  title: string;
  class_name: string | null;
};

type Lesson = {
  id: string;
  title: string;
  lesson_number: number | null;
  course_id: string;
};

type Quiz = {
  id: string;
  lesson_id: string | null;
  title: string;
  created_at: string;
};

type Question = {
  question: string;
  type: "multiple_choice" | "true_false" | "short_answer";
  options: string[];
  correctAnswer: number | string;
  marks: number;
  explanation: string;
};

const newQuestion = (): Question => ({
  question: "",
  type: "multiple_choice",
  options: ["", "", "", ""],
  correctAnswer: 0,
  marks: 1,
  explanation: "",
});

export default function AdminQuizzesPage() {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);

  const [courseId, setCourseId] = useState("");
  const [selectedLessons, setSelectedLessons] = useState<string[]>([]);
  const [scope, setScope] = useState<"single" | "multiple" | "course">("single");

  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [timeLimit, setTimeLimit] = useState("0");
  const [attemptLimit, setAttemptLimit] = useState("1");
  const [assessmentType, setAssessmentType] = useState("quiz");
  const [status, setStatus] = useState("draft");
  const [questions, setQuestions] = useState<Question[]>([newQuestion()]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const courseLessons = lessons.filter(
    (lesson) => lesson.course_id === courseId
  );

  const selectedCourse = courses.find((course) => course.id === courseId);

  const totalMarks = questions.reduce(
    (sum, question) => sum + (Number(question.marks) || 0),
    0
  );

  async function loadQuizzes() {
    const { data, error } = await supabase
      .from("quizzes")
      .select("id, lesson_id, title, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading quizzes:", error);
      setMessage(`Unable to load quizzes: ${error.message}`);
    } else {
      setQuizzes(data || []);
    }
  }

  async function loadData() {
    setLoading(true);
    setMessage("");

    const [courseResult, lessonResult, quizResult] = await Promise.all([
      supabase.from("courses").select("id, title, class_name").order("title"),
      supabase
        .from("lessons")
        .select("id, title, lesson_number, course_id")
        .order("lesson_number"),
      supabase
        .from("quizzes")
        .select("id, lesson_id, title, created_at")
        .order("created_at", { ascending: false }),
    ]);

    if (courseResult.error) {
      setMessage(`Unable to load courses: ${courseResult.error.message}`);
    } else {
      const availableCourses = (courseResult.data || []) as Course[];
      setCourses(availableCourses);
      setCourseId(availableCourses[0]?.id || "");
    }

    if (lessonResult.error) {
      setMessage(`Unable to load lessons: ${lessonResult.error.message}`);
    } else {
      setLessons((lessonResult.data || []) as Lesson[]);
    }

    if (quizResult.error) {
      setMessage(`Unable to load quizzes: ${quizResult.error.message}`);
    } else {
      setQuizzes(quizResult.data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!courseId || courseLessons.length === 0) {
      setSelectedLessons([]);
      return;
    }

    setSelectedLessons((current) => {
      const valid = current.filter((id) =>
        courseLessons.some((lesson) => lesson.id === id)
      );

      if (scope === "course") {
        return courseLessons.map((lesson) => lesson.id);
      }

      if (valid.length > 0) {
        return scope === "single" ? [valid[0]] : valid;
      }

      return [courseLessons[0].id];
    });
  }, [courseId, lessons, scope]);

  function changeCourse(id: string) {
    setCourseId(id);
    setSelectedLessons([]);
    setScope("single");
  }

  function changeScope(value: "single" | "multiple" | "course") {
    setScope(value);

    if (value === "course") {
      setSelectedLessons(courseLessons.map((lesson) => lesson.id));
    } else if (value === "single") {
      setSelectedLessons((current) => {
        const first = courseLessons.find((lesson) =>
          current.includes(lesson.id)
        ) || courseLessons[0];

        return first ? [first.id] : [];
      });
    }
  }

  function toggleLesson(id: string) {
    setSelectedLessons((current) => {
      if (current.includes(id)) {
        return current.filter((item) => item !== id);
      }

      if (scope === "single") {
        return [id];
      }

      return [...current, id];
    });
  }

  function updateQuestion(index: number, changes: Partial<Question>) {
    setQuestions((current) =>
      current.map((question, i) =>
        i === index ? { ...question, ...changes } : question
      )
    );
  }

  function updateOption(
    questionIndex: number,
    optionIndex: number,
    value: string
  ) {
    setQuestions((current) =>
      current.map((question, index) => {
        if (index !== questionIndex) return question;

        const options = [...question.options];
        options[optionIndex] = value;

        return { ...question, options };
      })
    );
  }

  function changeQuestionType(
    index: number,
    type: Question["type"]
  ) {
    updateQuestion(index, {
      type,
      options:
        type === "multiple_choice"
          ? ["", "", "", ""]
          : type === "true_false"
            ? ["True", "False"]
            : [],
      correctAnswer:
        type === "multiple_choice"
          ? 0
          : type === "true_false"
            ? "True"
            : "",
    });
  }

  async function handleAddQuiz(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!courseId) {
      setMessage("Please select a course.");
      return;
    }

    if (!title.trim()) {
      setMessage("Please enter the assessment title.");
      return;
    }

    if (courseLessons.length === 0) {
      setMessage("The selected course has no lessons.");
      return;
    }

    if (scope !== "course" && selectedLessons.length === 0) {
      setMessage("Please select at least one lesson.");
      return;
    }

    if (questions.length === 0) {
      setMessage("Please add at least one question.");
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const question = questions[i];

      if (!question.question.trim()) {
        setMessage(`Please enter Question ${i + 1}.`);
        return;
      }

      if (
        question.type === "multiple_choice" &&
        question.options.some((option) => !option.trim())
      ) {
        setMessage(`Complete all four answer options for Question ${i + 1}.`);
        return;
      }

      if (
        question.type === "short_answer" &&
        !String(question.correctAnswer).trim()
      ) {
        setMessage(`Enter the expected answer for Question ${i + 1}.`);
        return;
      }

      if (Number(question.marks) <= 0) {
        setMessage(`Question ${i + 1} must have marks greater than zero.`);
        return;
      }
    }

    const lessonIds =
      scope === "course"
        ? courseLessons.map((lesson) => lesson.id)
        : selectedLessons;

    setSaving(true);

    try {
      const response = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          lessonIds,
          scope,
          title: title.trim(),
          instructions,
          timeLimit: Number(timeLimit) || 0,
          attemptLimit: Number(attemptLimit) || 1,
          assessmentType,
          status,
          questions: questions.map((question) => ({
            question: question.question.trim(),
            type: question.type,
            options: question.options,
            correctAnswer:
              question.type === "short_answer" &&
              !String(question.correctAnswer).trim()
                ? null
                : question.correctAnswer,
            marks: Number(question.marks) || 1,
            explanation: question.explanation,
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setMessage(
          result.error ||
            result.message ||
            "Could not save the assessment."
        );
        return;
      }

      setMessage("Assessment saved successfully.");

      setTitle("");
      setInstructions("");
      setTimeLimit("0");
      setAttemptLimit("1");
      setAssessmentType("quiz");
      setStatus("draft");
      setQuestions([newQuestion()]);
      setScope("single");
      setSelectedLessons(
        courseLessons[0] ? [courseLessons[0].id] : []
      );

      await loadQuizzes();
    } catch (error) {
      console.error("Error saving assessment:", error);
      setMessage("Could not connect to the assessment server.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteQuiz(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this quiz?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("quizzes")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Error deleting quiz:", error);
      setMessage(`Unable to delete quiz: ${error.message}`);
      return;
    }

    setMessage("Quiz deleted successfully.");
    await loadQuizzes();
  }

  function getLessonTitle(id: string | null) {
    if (!id) return "No lesson";

    const lesson = lessons.find((item) => item.id === id);

    if (!lesson) return "Unknown lesson";

    return lesson.lesson_number !== null
      ? `Lesson ${lesson.lesson_number}: ${lesson.title}`
      : lesson.title;
  }

  function formatDate(date: string) {
    const formatted = new Date(date);
    return Number.isNaN(formatted.getTime())
      ? "-"
      : formatted.toLocaleString();
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f4f7fb",
        fontFamily: "Arial, sans-serif",
        padding: "30px",
      }}
    >
      <header
        style={{
          maxWidth: "1100px",
          margin: "0 auto 30px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "20px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1 style={{ color: "#123c69", margin: 0 }}>
            Manage Quizzes
          </h1>
          <p style={{ color: "#666", marginTop: "8px" }}>
            Create and manage assessments for EP APPEC Remera Rukoma.
          </p>
        </div>

        <Link
          href="/admin"
          style={{
            background: "#123c69",
            color: "white",
            textDecoration: "none",
            padding: "11px 18px",
            borderRadius: "6px",
          }}
        >
          Admin Dashboard
        </Link>
      </header>

      <section style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <div style={cardStyle}>
          <h2 style={headingStyle}>Create New Assessment</h2>

          {message && (
            <p
              role="status"
              style={{
                padding: "12px",
                borderRadius: "6px",
                background: "#f3f4f6",
                color: message.toLowerCase().includes("successfully")
                  ? "#18794e"
                  : "#c0392b",
                fontWeight: "bold",
              }}
            >
              {message}
            </p>
          )}

          {loading ? (
            <p>Loading courses and lessons...</p>
          ) : (
            <form onSubmit={handleAddQuiz}>
              <h3 style={subHeadingStyle}>Assessment information</h3>

              <div style={gridStyle}>
                <label style={labelStyle}>
                  Course
                  <select
                    value={courseId}
                    onChange={(event) => changeCourse(event.target.value)}
                    style={inputStyle}
                    required
                  >
                    <option value="">Select course</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.title}
                        {course.class_name ? ` (${course.class_name})` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={labelStyle}>
                  Assessment coverage
                  <select
                    value={scope}
                    onChange={(event) =>
                      changeScope(
                        event.target.value as "single" | "multiple" | "course"
                      )
                    }
                    style={inputStyle}
                  >
                    <option value="single">One lesson</option>
                    <option value="multiple">Several selected lessons</option>
                    <option value="course">Entire course</option>
                  </select>
                </label>
              </div>

              {scope !== "course" && (
                <fieldset style={fieldsetStyle}>
                  <legend>Select lesson(s)</legend>

                  {courseLessons.length === 0 ? (
                    <p>No lessons are registered for this course.</p>
                  ) : (
                    courseLessons.map((lesson) => (
                      <label
                        key={lesson.id}
                        style={{
                          display: "flex",
                          gap: "10px",
                          alignItems: "center",
                          marginBottom: "12px",
                          color: "#333",
                        }}
                      >
                        <input
                          type={scope === "single" ? "radio" : "checkbox"}
                          name="assessment-lessons"
                          checked={selectedLessons.includes(lesson.id)}
                          onChange={() => toggleLesson(lesson.id)}
                        />
                        {lesson.lesson_number !== null
                          ? `Lesson ${lesson.lesson_number}: `
                          : ""}
                        {lesson.title}
                      </label>
                    ))
                  )}
                </fieldset>
              )}

              {scope === "course" && (
                <p style={{ color: "#555" }}>
                  This assessment will cover all {courseLessons.length} lessons
                  in {selectedCourse?.title || "the selected course"}.
                </p>
              )}

              <label style={labelStyle}>
                Assessment title
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Example: Mathematics - End of Unit Test"
                  style={inputStyle}
                  required
                />
              </label>

              <label style={labelStyle}>
                Assessment type
                <select
                  value={assessmentType}
                  onChange={(event) => setAssessmentType(event.target.value)}
                  style={inputStyle}
                >
                  <option value="quiz">Quiz</option>
                  <option value="test">Test</option>
                  <option value="exam">Examination</option>
                  <option value="assignment">Assignment</option>
                </select>
              </label>

              <label style={labelStyle}>
                Instructions for learners
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(event) => setInstructions(event.target.value)}
                  placeholder="Explain how learners should complete this assessment..."
                  style={inputStyle}
                />
              </label>

              <div style={gridStyle}>
                <label style={labelStyle}>
                  Time limit (minutes; 0 means no limit)
                  <input
                    type="number"
                    min="0"
                    value={timeLimit}
                    onChange={(event) => setTimeLimit(event.target.value)}
                    style={inputStyle}
                  />
                </label>

                <label style={labelStyle}>
                  Allowed attempts
                  <input
                    type="number"
                    min="1"
                    value={attemptLimit}
                    onChange={(event) => setAttemptLimit(event.target.value)}
                    style={inputStyle}
                  />
                </label>
              </div>

              <label style={labelStyle}>
                Publication
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  style={inputStyle}
                >
                  <option value="draft">
                    Save as draft (learners cannot see it)
                  </option>
                  <option value="published">
                    Publish for learners
                  </option>
                </select>
              </label>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  marginTop: "30px",
                }}
              >
                <h2 style={headingStyle}>Questions</h2>
                <strong style={{ color: "#123c69" }}>
                  Total marks: {totalMarks}
                </strong>
              </div>

              {questions.map((question, index) => (
                <section key={index} style={questionCardStyle}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <h3 style={subHeadingStyle}>Question {index + 1}</h3>

                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((current) =>
                            current.filter((_, i) => i !== index)
                          )
                        }
                        style={removeButtonStyle}
                      >
                        Remove question
                      </button>
                    )}
                  </div>

                  <label style={labelStyle}>
                    Question text
                    <textarea
                      rows={3}
                      value={question.question}
                      onChange={(event) =>
                        updateQuestion(index, {
                          question: event.target.value,
                        })
                      }
                      placeholder="Enter the question..."
                      style={inputStyle}
                      required
                    />
                  </label>

                  <label style={labelStyle}>
                    Question type
                    <select
                      value={question.type}
                      onChange={(event) =>
                        changeQuestionType(
                          index,
                          event.target.value as Question["type"]
                        )
                      }
                      style={inputStyle}
                    >
                      <option value="multiple_choice">Multiple choice</option>
                      <option value="true_false">True / False</option>
                      <option value="short_answer">Written answer</option>
                    </select>
                  </label>

                  {question.type === "multiple_choice" &&
                    question.options.map((option, optionIndex) => (
                      <label key={optionIndex} style={labelStyle}>
                        Option {String.fromCharCode(65 + optionIndex)}
                        <div
                          style={{
                            display: "flex",
                            gap: "10px",
                            alignItems: "center",
                          }}
                        >
                          <input
                            type="radio"
                            name={`correct-${index}`}
                            checked={question.correctAnswer === optionIndex}
                            onChange={() =>
                              updateQuestion(index, {
                                correctAnswer: optionIndex,
                              })
                            }
                            aria-label={`Mark option ${String.fromCharCode(
                              65 + optionIndex
                            )} as correct`}
                          />
                          <input
                            value={option}
                            onChange={(event) =>
                              updateOption(
                                index,
                                optionIndex,
                                event.target.value
                              )
                            }
                            placeholder={`Answer option ${String.fromCharCode(
                              65 + optionIndex
                            )}`}
                            style={inputStyle}
                            required
                          />
                        </div>
                      </label>
                    ))}

                  {question.type === "true_false" && (
                    <label style={labelStyle}>
                      Correct answer
                      <select
                        value={String(question.correctAnswer)}
                        onChange={(event) =>
                          updateQuestion(index, {
                            correctAnswer: event.target.value,
                          })
                        }
                        style={inputStyle}
                      >
                        <option value="True">True</option>
                        <option value="False">False</option>
                      </select>
                    </label>
                  )}

                  {question.type === "short_answer" && (
                    <label style={labelStyle}>
                      Expected answer (teacher-reviewed)
                      <textarea
                        rows={2}
                        value={String(question.correctAnswer)}
                        onChange={(event) =>
                          updateQuestion(index, {
                            correctAnswer: event.target.value,
                          })
                        }
                        style={inputStyle}
                      />
                    </label>
                  )}

                  <label style={labelStyle}>
                    Marks
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={question.marks}
                      onChange={(event) =>
                        updateQuestion(index, {
                          marks: Number(event.target.value),
                        })
                      }
                      style={inputStyle}
                      required
                    />
                  </label>

                  <label style={labelStyle}>
                    Explanation / feedback
                    <textarea
                      rows={2}
                      value={question.explanation}
                      onChange={(event) =>
                        updateQuestion(index, {
                          explanation: event.target.value,
                        })
                      }
                      placeholder="Explain the correct answer..."
                      style={inputStyle}
                    />
                  </label>
                </section>
              ))}

              <button
                type="button"
                onClick={() =>
                  setQuestions((current) => [...current, newQuestion()])
                }
                style={secondaryButtonStyle}
              >
                Add another question
              </button>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  marginTop: "25px",
                }}
              >
                <Link href="/admin" style={cancelLinkStyle}>
                  Cancel
                </Link>

                <button
                  type="submit"
                  disabled={saving || loading}
                  style={{
                    ...primaryButtonStyle,
                    opacity: saving ? 0.7 : 1,
                    cursor: saving ? "not-allowed" : "pointer",
                  }}
                >
                  {saving
                    ? "Saving..."
                    : status === "published"
                      ? "Save and Publish Assessment"
                      : "Save Draft"}
                </button>
              </div>
            </form>
          )}
        </div>

        <div style={cardStyle}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "15px",
              marginBottom: "20px",
            }}
          >
            <h2 style={headingStyle}>Quiz List</h2>
            <strong style={countStyle}>
              {quizzes.length} quiz{quizzes.length !== 1 ? "zes" : ""}
            </strong>
          </div>

          {loading ? (
            <p>Loading quizzes...</p>
          ) : quizzes.length === 0 ? (
            <div style={emptyStyle}>
              No quizzes have been added yet.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                }}
              >
                <thead>
                  <tr>
                    <th style={thStyle}>#</th>
                    <th style={thStyle}>Quiz Title</th>
                    <th style={thStyle}>Lesson</th>
                    <th style={thStyle}>Created</th>
                    <th style={thStyle}>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {quizzes.map((quiz, index) => (
                    <tr key={quiz.id}>
                      <td style={tdStyle}>{index + 1}</td>
                      <td style={tdStyle}>{quiz.title}</td>
                      <td style={tdStyle}>
                        {getLessonTitle(quiz.lesson_id)}
                      </td>
                      <td style={tdStyle}>
                        {formatDate(quiz.created_at)}
                      </td>
                      <td style={tdStyle}>
                        <button
                          type="button"
                          onClick={() => deleteQuiz(quiz.id)}
                          style={removeButtonStyle}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

const cardStyle = {
  background: "white",
  padding: "25px",
  borderRadius: "10px",
  boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
  marginBottom: "30px",
};

const headingStyle = {
  color: "#123c69",
  marginTop: 0,
};

const subHeadingStyle = {
  color: "#123c69",
  marginTop: "18px",
};

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
  gap: "15px",
};

const labelStyle = {
  display: "block",
  marginBottom: "16px",
  fontWeight: "bold" as const,
  color: "#333",
};

const inputStyle = {
  display: "block",
  width: "100%",
  marginTop: "7px",
  padding: "12px",
  border: "1px solid #ccc",
  borderRadius: "6px",
  boxSizing: "border-box" as const,
  fontSize: "15px",
  fontFamily: "Arial, sans-serif",
};

const fieldsetStyle = {
  border: "1px solid #ddd",
  borderRadius: "10px",
  padding: "16px",
  marginBottom: "20px",
};

const questionCardStyle = {
  border: "1px solid #ddd",
  borderRadius: "12px",
  padding: "18px",
  marginBottom: "18px",
  background: "#fbfcfe",
};

const primaryButtonStyle = {
  background: "#123c69",
  color: "white",
  border: "none",
  padding: "13px 22px",
  borderRadius: "6px",
  fontSize: "15px",
  fontWeight: "bold" as const,
};

const secondaryButtonStyle = {
  background: "#eaf1f8",
  color: "#123c69",
  border: "1px solid #cbd8e6",
  padding: "11px 17px",
  borderRadius: "6px",
  cursor: "pointer",
  fontWeight: "bold" as const,
};

const removeButtonStyle = {
  background: "#e74c3c",
  color: "white",
  border: "none",
  padding: "8px 12px",
  borderRadius: "5px",
  cursor: "pointer",
};

const cancelLinkStyle = {
  color: "#123c69",
  textDecoration: "none",
  padding: "10px 16px",
  border: "1px solid #ccd6e0",
  borderRadius: "6px",
};

const countStyle = {
  background: "#eaf1f8",
  color: "#123c69",
  padding: "7px 12px",
  borderRadius: "20px",
};

const emptyStyle = {
  padding: "30px",
  textAlign: "center" as const,
  color: "#777",
  border: "1px dashed #ccc",
  borderRadius: "8px",
};

const thStyle = {
  textAlign: "left" as const,
  padding: "12px",
  borderBottom: "2px solid #ddd",
  color: "#123c69",
};

const tdStyle = {
  padding: "12px",
  borderBottom: "1px solid #eee",
};

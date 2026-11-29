"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

type Course = { id: string; title: string; class_name: string | null };
type Lesson = { id: string; title: string; lesson_number: number | null; course_id: string };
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

export default function AddQuizPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const supabase = createClient();

  const [routeLessonId, setRouteLessonId] = useState("");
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

  useEffect(() => {
    params.then(value => setRouteLessonId(value.id));
  }, [params]);

  useEffect(() => {
    async function loadOptions() {
      setLoading(true);
      const { data: courseData, error: courseError } = await supabase
        .from("courses")
        .select("id,title,class_name")
        .order("title");

      const { data: lessonData, error: lessonError } = await supabase
        .from("lessons")
        .select("id,title,lesson_number,course_id")
        .order("lesson_number");

      if (courseError || lessonError) {
        setMessage(courseError?.message || lessonError?.message || "Could not load courses and lessons.");
        setLoading(false);
        return;
      }

      const availableCourses = (courseData || []) as Course[];
      const availableLessons = (lessonData || []) as Lesson[];
      setCourses(availableCourses);
      setLessons(availableLessons);

      const routeLesson = availableLessons.find(item => item.id === routeLessonId);
      const firstCourseId = routeLesson?.course_id || availableCourses[0]?.id || "";
      setCourseId(firstCourseId);

      if (routeLesson) {
        setSelectedLessons([routeLesson.id]);
      } else {
        const firstLesson = availableLessons.find(item => item.course_id === firstCourseId);
        if (firstLesson) setSelectedLessons([firstLesson.id]);
      }
      setLoading(false);
    }

    if (routeLessonId) loadOptions();
  }, [routeLessonId]);

  const courseLessons = lessons.filter(lesson => lesson.course_id === courseId);
  const selectedCourse = courses.find(course => course.id === courseId);
  const totalMarks = questions.reduce((sum, question) => sum + (Number(question.marks) || 0), 0);

  function changeCourse(id: string) {
    setCourseId(id);
    const firstLesson = lessons.find(lesson => lesson.course_id === id);
    setSelectedLessons(firstLesson ? [firstLesson.id] : []);
    setScope("single");
  }

  function changeScope(value: "single" | "multiple" | "course") {
    setScope(value);
    if (value === "course") {
      setSelectedLessons(courseLessons.map(lesson => lesson.id));
    } else if (value === "single") {
      setSelectedLessons(current => {
        const first = courseLessons.find(lesson => current.includes(lesson.id)) || courseLessons[0];
        return first ? [first.id] : [];
      });
    }
  }

  function toggleLesson(id: string) {
    setSelectedLessons(current => {
      if (current.includes(id)) return current.filter(item => item !== id);
      if (scope === "single") return [id];
      return [...current, id];
    });
  }

  function updateQuestion(index: number, changes: Partial<Question>) {
    setQuestions(current => current.map((question, i) =>
      i === index ? { ...question, ...changes } : question
    ));
  }

  function updateOption(questionIndex: number, optionIndex: number, value: string) {
    setQuestions(current => current.map((question, index) => {
      if (index !== questionIndex) return question;
      const options = [...question.options];
      options[optionIndex] = value;
      return { ...question, options };
    }));
  }

  function changeQuestionType(index: number, type: Question["type"]) {
    updateQuestion(index, {
      type,
      options: type === "multiple_choice" ? ["", "", "", ""] : type === "true_false" ? ["True", "False"] : [],
      correctAnswer: type === "multiple_choice" ? 0 : type === "true_false" ? "True" : "",
    });
  }

  async function saveQuiz(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!courseId) return setMessage("Please select a course.");
    if (!title.trim()) return setMessage("Please enter an assessment title.");
    if (!selectedLessons.length) return setMessage("Please select at least one lesson.");

    for (let i = 0; i < questions.length; i++) {
      const question = questions[i];
      if (!question.question.trim()) return setMessage(`Enter Question ${i + 1}.`);
      if (question.type === "multiple_choice" && question.options.some(option => !option.trim())) {
        return setMessage(`Complete all answer options for Question ${i + 1}.`);
      }
      if (question.type === "short_answer" && !String(question.correctAnswer).trim()) {
        return setMessage(`Enter the expected answer for Question ${i + 1}.`);
      }
    }

    setSaving(true);
    try {
      const response = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          lessonIds: selectedLessons,
          scope,
          title: title.trim(),
          instructions,
          timeLimit: Number(timeLimit) || 0,
          attemptLimit: Number(attemptLimit) || 1,
          assessmentType,
          status,
          questions: questions.map(question => ({
            question: question.question,
            type: question.type,
            options: question.options,
            correctAnswer: question.type === "short_answer" && !String(question.correctAnswer).trim()
              ? null : question.correctAnswer,
            marks: Number(question.marks) || 1,
            explanation: question.explanation,
          })),
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || result.message || "Could not save the assessment.");
        return;
      }

      setMessage("Assessment saved successfully.");
      router.push("/teacher/assessments");
      router.refresh();
    } catch (error) {
      console.error(error);
      setMessage("Could not connect to the assessment server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="teacher-content-page">
      <header className="teacher-content-header">
        <div>
          <Link href="/teacher" className="teacher-content-back">← Teacher Dashboard</Link>
          <span>ASSESSMENT MANAGEMENT</span>
          <h1>Create Assessment</h1>
          <p>Create a quiz for one lesson, selected lessons, or the entire course.</p>
        </div>
        <div className="teacher-content-icon">QUIZ</div>
      </header>

      <section className="teacher-content-card">
        {message && (
          <div role="status" style={{ padding: 12, marginBottom: 18, borderRadius: 8, background: "#f3f4f6" }}>
            {message}
          </div>
        )}

        {loading ? <p>Loading courses and lessons...</p> : (
          <form className="teacher-content-form" onSubmit={saveQuiz}>
            <h2>Assessment information</h2>

            <label>
              Course
              <select value={courseId} onChange={event => changeCourse(event.target.value)} required>
                <option value="">Select course</option>
                {courses.map(course => (
                  <option key={course.id} value={course.id}>
                    {course.title} {course.class_name ? `(${course.class_name})` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Assessment coverage
              <select value={scope} onChange={event => changeScope(event.target.value as typeof scope)}>
                <option value="single">One lesson</option>
                <option value="multiple">Several selected lessons</option>
                <option value="course">Entire course</option>
              </select>
            </label>

            {scope !== "course" && (
              <fieldset style={{ border: "1px solid #ddd", borderRadius: 10, padding: 16 }}>
                <legend>Select lesson(s)</legend>
                {courseLessons.length === 0 ? <p>No lessons are registered for this course.</p> :
                  courseLessons.map(lesson => (
                    <label key={lesson.id} style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
                      <input
                        type={scope === "single" ? "radio" : "checkbox"}
                        name="assessment-lessons"
                        checked={selectedLessons.includes(lesson.id)}
                        onChange={() => toggleLesson(lesson.id)}
                      />
                      {lesson.lesson_number ? `Lesson ${lesson.lesson_number}: ` : ""}
                      {lesson.title}
                    </label>
                  ))
                }
              </fieldset>
            )}

            {scope === "course" && (
              <p>This assessment will cover all {courseLessons.length} lessons in {selectedCourse?.title || "the selected course"}.</p>
            )}

            <label>
              Assessment title
              <input value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Mathematics - End of Unit Test" required />
            </label>

            <label>
              Assessment type
              <select value={assessmentType} onChange={event => setAssessmentType(event.target.value)}>
                <option value="quiz">Quiz</option>
                <option value="test">Test</option>
                <option value="exam">Examination</option>
                <option value="assignment">Assignment</option>
              </select>
            </label>

            <label>
              Instructions for learners
              <textarea rows={3} value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="Explain how learners should complete this assessment..." />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 16 }}>
              <label>
                Time limit (minutes; 0 = no limit)
                <input type="number" min="0" value={timeLimit} onChange={event => setTimeLimit(event.target.value)} />
              </label>
              <label>
                Allowed attempts
                <input type="number" min="1" value={attemptLimit} onChange={event => setAttemptLimit(event.target.value)} />
              </label>
            </div>

            <label>
              Publication
              <select value={status} onChange={event => setStatus(event.target.value)}>
                <option value="draft">Save as draft (learners cannot see it)</option>
                <option value="published">Publish for learners</option>
              </select>
            </label>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <h2>Questions</h2>
              <strong>Total marks: {totalMarks}</strong>
            </div>

            {questions.map((question, index) => (
              <section key={index} style={{ border: "1px solid #ddd", borderRadius: 12, padding: 18, marginBottom: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                  <h3>Question {index + 1}</h3>
                  {questions.length > 1 && (
                    <button type="button" className="teacher-content-secondary" onClick={() => setQuestions(current => current.filter((_, i) => i !== index))}>
                      Remove
                    </button>
                  )}
                </div>

                <label>
                  Question text
                  <textarea rows={3} value={question.question} onChange={event => updateQuestion(index, { question: event.target.value })} placeholder="Enter the question..." required />
                </label>

                <label>
                  Question type
                  <select value={question.type} onChange={event => changeQuestionType(index, event.target.value as Question["type"])}>
                    <option value="multiple_choice">Multiple choice</option>
                    <option value="true_false">True / False</option>
                    <option value="short_answer">Written answer</option>
                  </select>
                </label>

                {question.type === "multiple_choice" && question.options.map((option, optionIndex) => (
                  <label key={optionIndex}>
                    Option {String.fromCharCode(65 + optionIndex)}
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <input type="radio" name={`correct-${index}`} checked={question.correctAnswer === optionIndex} onChange={() => updateQuestion(index, { correctAnswer: optionIndex })} />
                      <input value={option} onChange={event => updateOption(index, optionIndex, event.target.value)} placeholder={`Answer option ${String.fromCharCode(65 + optionIndex)}`} required />
                    </div>
                  </label>
                ))}

                {question.type === "true_false" && (
                  <label>
                    Correct answer
                    <select value={String(question.correctAnswer)} onChange={event => updateQuestion(index, { correctAnswer: event.target.value })}>
                      <option value="True">True</option>
                      <option value="False">False</option>
                    </select>
                  </label>
                )}

                {question.type === "short_answer" && (
                  <label>
                    Expected answer (teacher-reviewed)
                    <textarea rows={2} value={String(question.correctAnswer)} onChange={event => updateQuestion(index, { correctAnswer: event.target.value })} />
                  </label>
                )}

                <label>
                  Marks
                  <input type="number" min="0.5" step="0.5" value={question.marks} onChange={event => updateQuestion(index, { marks: Number(event.target.value) })} />
                </label>

                <label>
                  Explanation / feedback
                  <textarea rows={2} value={question.explanation} onChange={event => updateQuestion(index, { explanation: event.target.value })} placeholder="Explain the correct answer..." />
                </label>
              </section>
            ))}

            <button type="button" className="teacher-content-secondary" onClick={() => setQuestions(current => [...current, newQuestion()])}>
              + Add another question
            </button>

            <div className="teacher-content-form-actions">
              <Link href="/teacher" className="teacher-content-secondary">Cancel</Link>
              <button type="submit" className="teacher-content-primary" disabled={saving || loading}>
                {saving ? "Saving..." : status === "published" ? "Save and Publish Assessment" : "Save Draft"}
              </button>
            </div>
          </form>
        )}
      </section>

      <footer className="teacher-content-footer">
        <strong>EP APPEC Remera Rukoma</strong>
        <span>Teacher Portal · © 2026</span>
      </footer>
    </main>
  );
}

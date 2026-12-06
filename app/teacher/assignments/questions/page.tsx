"use client";

import { useCallback, useEffect, useState } from "react";

type Question = {
  id: string;
  question_text: string;
  question_type: string;
  options: string[];
  marks: number;
  position: number;
  marking: {
    marking_mode: "automatic" | "manual";
    correct_answer: string | boolean | null;
    accepted_answers: string[];
    explanation: string | null;
  } | null;
};

const initialForm = {
  question_text: "",
  question_type: "multiple_choice",
  marking_mode: "automatic",
  options: "",
  correct_answer: "",
  accepted_answers: "",
  marks: "1",
  explanation: "",
};

export default function AssignmentQuestionsPage() {
  const [assignmentId, setAssignmentId] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [maxMarks, setMaxMarks] = useState<number | null>(null);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadQuestions = useCallback(async (id: string) => {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        `/api/teacher/assignments/questions?assignment_id=${encodeURIComponent(id)}`,
        { cache: "no-store" }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load questions.");
      }

      setQuestions(result.questions || []);
      setMaxMarks(result.max_marks ?? null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load questions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("assignment_id") || "";
    setAssignmentId(id);

    if (!id) {
      setMessage("Homework ID is missing. Open this page from your homework list.");
      setLoading(false);
      return;
    }

    void loadQuestions(id);
  }, [loadQuestions]);

  function updateField(field: keyof typeof initialForm, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));

    if (field === "question_type") {
      setForm((previous) => ({
        ...previous,
        question_type: value,
        marking_mode: value === "written_response" ? "manual" : "automatic",
        correct_answer: value === "true_false" ? "true" : "",
      }));
    }
  }

  const totalMarks = questions.reduce((sum, question) => sum + Number(question.marks), 0);

  async function saveQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!assignmentId) return;

    setSaving(true);
    setMessage("");

    try {
      const questionType = form.question_type;
      const options = questionType === "multiple_choice"
        ? form.options.split("\n").map((item) => item.trim()).filter(Boolean)
        : [];

      const acceptedAnswers = questionType === "short_answer" && form.marking_mode === "automatic"
        ? form.accepted_answers.split("\n").map((item) => item.trim()).filter(Boolean)
        : [];

      const correctAnswer =
        questionType === "true_false"
          ? form.correct_answer === "true"
          : questionType === "multiple_choice"
            ? form.correct_answer
            : null;

      const response = await fetch("/api/teacher/assignments/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignment_id: assignmentId,
          question_text: form.question_text,
          question_type: questionType,
          marking_mode: form.marking_mode,
          options,
          correct_answer: correctAnswer,
          accepted_answers: acceptedAnswers,
          marks: Number(form.marks),
          position: questions.length,
          explanation: form.explanation,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save question.");
      }

      setForm(initialForm);
      setMessage("Question saved successfully.");
      await loadQuestions(assignmentId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save question.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 20px", color: "#172033" }}>
      <header style={{ marginBottom: 25 }}>
        <a href="/teacher/assignments" style={{ color: "#155eef", fontWeight: 700, textDecoration: "none" }}>
          Back to Homework
        </a>
        <p style={{ color: "#64748b", fontSize: 12, fontWeight: 800, letterSpacing: 1, marginTop: 20 }}>
          EP APPEC REMERA RUKOMA
        </p>
        <h1 style={{ fontSize: 28, fontWeight: 800 }}>Homework Questions</h1>
        <p style={{ color: "#64748b", marginTop: 8 }}>
          Add online questions and answer keys. Students will not receive the correct answers.
        </p>
      </header>

      {message && (
        <div role="status" style={{ padding: 14, borderRadius: 10, background: "#eff6ff", color: "#1e40af", marginBottom: 20 }}>
          {message}
        </div>
      )}

      <section style={{ padding: 20, border: "1px solid #e2e8f0", borderRadius: 14, background: "white", marginBottom: 25 }}>
        <h2 style={{ fontSize: 20, fontWeight: 800 }}>Add a Question</h2>

        <form onSubmit={saveQuestion} style={{ display: "grid", gap: 14, marginTop: 18 }}>
          <label style={labelStyle}>
            Question
            <textarea
              required
              maxLength={5000}
              rows={4}
              value={form.question_text}
              onChange={(event) => updateField("question_text", event.target.value)}
              placeholder="Write the question for students..."
              style={inputStyle}
            />
          </label>

          <label style={labelStyle}>
            Question type
            <select
              value={form.question_type}
              onChange={(event) => updateField("question_type", event.target.value)}
              style={inputStyle}
            >
              <option value="multiple_choice">Multiple choice</option>
              <option value="true_false">True / False</option>
              <option value="short_answer">Short answer</option>
              <option value="written_response">Written response (teacher marked)</option>
            </select>
          </label>

          {form.question_type === "multiple_choice" && (
            <>
              <label style={labelStyle}>
                Answer options (one per line)
                <textarea
                  required
                  rows={4}
                  value={form.options}
                  onChange={(event) => updateField("options", event.target.value)}
                  placeholder={"Option A\nOption B\nOption C\nOption D"}
                  style={inputStyle}
                />
              </label>

              <label style={labelStyle}>
                Correct answer (must match an option)
                <input
                  required
                  value={form.correct_answer}
                  onChange={(event) => updateField("correct_answer", event.target.value)}
                  placeholder="Enter the exact correct option"
                  style={inputStyle}
                />
              </label>
            </>
          )}

          {form.question_type === "true_false" && (
            <label style={labelStyle}>
              Correct answer
              <select
                value={form.correct_answer}
                onChange={(event) => updateField("correct_answer", event.target.value)}
                style={inputStyle}
              >
                <option value="true">True</option>
                <option value="false">False</option>
              </select>
            </label>
          )}

          {form.question_type === "short_answer" && (
            <>
              <label style={labelStyle}>
                Marking method
                <select
                  value={form.marking_mode}
                  onChange={(event) => updateField("marking_mode", event.target.value)}
                  style={inputStyle}
                >
                  <option value="automatic">Automatic (accepted answers)</option>
                  <option value="manual">Teacher marks the answer</option>
                </select>
              </label>

              {form.marking_mode === "automatic" && (
                <label style={labelStyle}>
                  Accepted answers (one per line)
                  <textarea
                    required
                    rows={3}
                    value={form.accepted_answers}
                    onChange={(event) => updateField("accepted_answers", event.target.value)}
                    placeholder={"Kigali\nCity of Kigali"}
                    style={inputStyle}
                  />
                </label>
              )}
            </>
          )}

          <label style={labelStyle}>
            Marks for this question
            <input
              required
              type="number"
              min="0.01"
              max="1000"
              step="0.01"
              value={form.marks}
              onChange={(event) => updateField("marks", event.target.value)}
              style={inputStyle}
            />
          </label>

          <label style={labelStyle}>
            Explanation (optional)
            <textarea
              rows={2}
              maxLength={3000}
              value={form.explanation}
              onChange={(event) => updateField("explanation", event.target.value)}
              placeholder="Explanation shown when results are released"
              style={inputStyle}
            />
          </label>

          <button type="submit" disabled={saving} style={buttonStyle}>
            {saving ? "Saving question..." : "Add Question"}
          </button>
        </form>
      </section>

      <section>
        <h2 style={{ fontSize: 21, fontWeight: 800 }}>Questions Added</h2>
        <p style={{ color: "#475569", marginTop: 8, marginBottom: 15 }}>
          Total: {totalMarks} {maxMarks !== null ? `/ ${maxMarks} subject marks` : "marks"}
        </p>

        {loading ? (
          <p>Loading questions...</p>
        ) : questions.length === 0 ? (
          <p style={{ padding: 18, borderRadius: 10, background: "#f8fafc", color: "#64748b" }}>
            No online questions have been added yet.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {questions.map((question, index) => (
              <article key={question.id} style={{ padding: 18, border: "1px solid #e2e8f0", borderRadius: 12, background: "white" }}>
                <p style={{ color: "#155eef", fontSize: 13, fontWeight: 800 }}>
                  QUESTION {index + 1} · {question.marks} MARKS
                </p>
                <p style={{ fontWeight: 700, whiteSpace: "pre-wrap", marginTop: 8 }}>
                  {question.question_text}
                </p>
                {question.options?.length > 0 && (
                  <ul style={{ paddingLeft: 22, color: "#475569", marginTop: 8 }}>
                    {question.options.map((option, optionIndex) => (
                      <li key={optionIndex}>{option}</li>
                    ))}
                  </ul>
                )}
                <p style={{ color: "#64748b", fontSize: 13, marginTop: 10 }}>
                  {question.question_type.replaceAll("_", " ")} · {question.marking?.marking_mode || "Marking not configured"}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  display: "grid",
  gap: 7,
  fontWeight: 700,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: 12,
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 15,
  background: "white",
  color: "#172033",
};

const buttonStyle: React.CSSProperties = {
  padding: "12px 20px",
  border: 0,
  borderRadius: 8,
  background: "#155eef",
  color: "white",
  fontWeight: 800,
  cursor: "pointer",
};

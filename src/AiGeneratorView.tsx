import { useMemo, useState } from "react";
import { AlertTriangle, Sparkles, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { type Plan } from "./planner";
import {
  MOCK_SUBJECTS,
  type MockSubject,
  type QuestionType,
} from "./questionTypes";
import { TUTOR_NOTES, type ReviewStatus } from "./tutorNotes";
import {
  type GeneratedDraftRecord,
  generatePracticeQuestions,
  type GeneratorDifficulty,
  retrieveReviewedNotesForGeneration,
  scoreGeneratedDraft,
} from "./aiQuestionGenerator";
import { type UserAnswer } from "./mockStudio";

export function AiGeneratorView({
  plan,
  save,
  reviewOverrides,
}: {
  plan: Plan;
  save: (next: Plan) => void;
  reviewOverrides: Record<string, ReviewStatus>;
}) {
  const [subject, setSubject] = useState<MockSubject>(
    "Probability and Statistics",
  );
  const availableTopics = useMemo(() => {
    const set = new Set(
      TUTOR_NOTES.filter((n) => n.subject === subject).map((n) => n.topic),
    );
    return Array.from(set);
  }, [subject]);

  const [topic, setTopic] = useState<string>("Bayes' theorem");
  const effectiveTopic = availableTopics.includes(topic)
    ? topic
    : (availableTopics[0] ?? "General");

  const [qType, setQType] = useState<QuestionType>("MCQ");
  const [difficulty, setDifficulty] = useState<GeneratorDifficulty>("medium");
  const [count, setCount] = useState<1 | 3>(1);
  const [endpointUrl, setEndpointUrl] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [draftAnswers, setDraftAnswers] = useState<Record<string, UserAnswer>>(
    {},
  );
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const retrieval = useMemo(
    () =>
      retrieveReviewedNotesForGeneration({
        subject,
        topic: effectiveTopic,
        reviewOverrides,
      }),
    [subject, effectiveTopic, reviewOverrides],
  );

  const savedDrafts = plan.generatedQuestions ?? [];

  async function handleGenerate() {
    setBusy(true);
    setStatusMsg(null);
    const res = await generatePracticeQuestions({
      subject,
      topic: effectiveTopic,
      type: qType,
      difficulty,
      count,
      endpointUrl,
      reviewOverrides,
    });
    setBusy(false);
    if (!res.ok) {
      setStatusMsg(res.unavailableReason ?? "Generation unavailable.");
      return;
    }
    save({
      ...plan,
      generatedQuestions: [...res.generated, ...savedDrafts],
    });
    setStatusMsg(
      `Generated ${res.generated.length} AI draft(s)` +
        (res.rejectedCount > 0
          ? ` (${res.rejectedCount} rejected by validator).`
          : "."),
    );
  }

  function submitDraftAnswer(draft: GeneratedDraftRecord) {
    const ans = draftAnswers[draft.id];
    if (!ans) return;
    const scored = scoreGeneratedDraft(draft, ans);
    const serializedAns =
      ans.type === "MCQ"
        ? String(ans.option ?? "")
        : ans.type === "MSQ"
          ? ans.options.join(",")
          : ans.value;
    const updated = savedDrafts.map((d) =>
      d.id === draft.id
        ? { ...d, studentAnswer: serializedAns, isCorrect: scored.isCorrect }
        : d,
    );
    save({ ...plan, generatedQuestions: updated });
    setRevealed((prev) => ({ ...prev, [draft.id]: true }));
  }

  return (
    <section
      className="studio-card"
      aria-labelledby="ai-gen-heading"
      style={{ marginTop: "1rem" }}
    >
      <div className="rec-item-top">
        <div>
          <span className="studio-badge">Experimental · AI Drafts</span>
          <h3 id="ai-gen-heading">Generate a Practice Question</h3>
        </div>
      </div>

      <p className="muted" role="note" style={{ margin: "0.4rem 0 0.75rem" }}>
        <AlertTriangle size={14} style={{ verticalAlign: "text-bottom" }} />{" "}
        Generated questions can contain errors and remain labeled{" "}
        <strong>AI draft</strong> until reviewed. They never count toward
        official mock scores or readiness projections.
      </p>

      <div className="studio-form">
        <label>
          <span>Subject</span>
          <select
            aria-label="AI generator subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value as MockSubject)}
          >
            {MOCK_SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Topic</span>
          <select
            aria-label="AI generator topic"
            value={effectiveTopic}
            onChange={(e) => setTopic(e.target.value)}
          >
            {availableTopics.length > 0 ? (
              availableTopics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))
            ) : (
              <option value="General">No reviewed notes in subject</option>
            )}
          </select>
        </label>
        <label>
          <span>Format</span>
          <select
            aria-label="AI generator format"
            value={qType}
            onChange={(e) => setQType(e.target.value as QuestionType)}
          >
            <option value="MCQ">MCQ</option>
            <option value="MSQ">MSQ</option>
            <option value="NAT">NAT</option>
          </select>
        </label>
        <label>
          <span>Difficulty</span>
          <select
            aria-label="AI generator difficulty"
            value={difficulty}
            onChange={(e) =>
              setDifficulty(e.target.value as GeneratorDifficulty)
            }
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <label>
          <span>Set Size</span>
          <select
            aria-label="AI generator count"
            value={count}
            onChange={(e) => setCount(Number(e.target.value) as 1 | 3)}
          >
            <option value={1}>1 question</option>
            <option value={3}>3 questions (short set)</option>
          </select>
        </label>
        <label>
          <span>Server Endpoint (optional)</span>
          <input
            type="url"
            aria-label="Optional server-side LLM endpoint"
            placeholder="http://127.0.0.1:8787/api/generate-question"
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
          />
        </label>
      </div>

      <p className="muted" style={{ fontSize: "0.85rem" }}>
        {retrieval.available
          ? `Reviewed context ready: ${retrieval.notes.map((n) => n.title).join(", ")}.`
          : retrieval.reason}
      </p>

      <p className="muted" style={{ fontSize: "0.82rem", marginTop: "0.35rem" }}>
        Optional endpoint is disabled by default and only needed for external AI
        generation (which requires your own server and may incur API costs). The
        offline Explain My Mistake tutor and all curated drills work without any
        endpoint.
      </p>

      <div className="studio-actions">
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={handleGenerate}
        >
          <Sparkles size={15} />{" "}
          {busy ? "Generating..." : "Generate Practice Question"}
        </button>
      </div>

      {statusMsg && (
        <p className="muted" role="status" style={{ marginTop: "0.65rem" }}>
          {statusMsg}
        </p>
      )}

      {savedDrafts.length > 0 && (
        <div className="solutions-list" style={{ marginTop: "1rem" }}>
          <h4>Saved AI Draft Questions ({savedDrafts.length})</h4>
          {savedDrafts.map((d) => {
            const ans = draftAnswers[d.id];
            const isRevealed = revealed[d.id] || d.studentAnswer !== undefined;
            return (
              <div key={d.id} className="solution-item">
                <div className="rec-item-top">
                  <span>
                    <span className="pill">AI draft</span>{" "}
                    <strong>
                      {d.subject} · {d.topic} ({d.type}, {d.difficulty},{" "}
                      {d.marks}M)
                    </strong>
                  </span>
                  <button
                    type="button"
                    className="btn"
                    aria-label={`Delete generated question ${d.id}`}
                    onClick={() =>
                      save({
                        ...plan,
                        generatedQuestions: savedDrafts.filter(
                          (x) => x.id !== d.id,
                        ),
                      })
                    }
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
                <p style={{ marginTop: "0.4rem" }}>{d.prompt}</p>

                {d.type === "MCQ" && d.options && (
                  <div className="q-options">
                    {d.options.map((opt, idx) => (
                      <label key={idx} className="q-option">
                        <input
                          type="radio"
                          name={`draft-${d.id}`}
                          checked={ans?.type === "MCQ" && ans.option === idx}
                          onChange={() =>
                            setDraftAnswers((prev) => ({
                              ...prev,
                              [d.id]: { type: "MCQ", option: idx },
                            }))
                          }
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}

                {d.type === "MSQ" && d.options && (
                  <div className="q-options">
                    {d.options.map((opt, idx) => {
                      const sel =
                        ans?.type === "MSQ" ? ans.options.includes(idx) : false;
                      return (
                        <label key={idx} className="q-option">
                          <input
                            type="checkbox"
                            checked={sel}
                            onChange={() => {
                              const prevOpts =
                                ans?.type === "MSQ" ? ans.options : [];
                              const nextOpts = sel
                                ? prevOpts.filter((x) => x !== idx)
                                : [...prevOpts, idx];
                              setDraftAnswers((prev) => ({
                                ...prev,
                                [d.id]: { type: "MSQ", options: nextOpts },
                              }));
                            }}
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {d.type === "NAT" && (
                  <div className="q-nat" style={{ margin: "0.5rem 0" }}>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Answer for ${d.id}`}
                      placeholder="Enter numerical answer"
                      value={ans?.type === "NAT" ? ans.value : ""}
                      onChange={(e) =>
                        setDraftAnswers((prev) => ({
                          ...prev,
                          [d.id]: { type: "NAT", value: e.target.value },
                        }))
                      }
                    />
                  </div>
                )}

                <p className="muted" style={{ fontSize: "0.82rem", marginTop: "0.35rem" }}>
        Optional endpoint is disabled by default and only needed for external AI
        generation (which requires your own server and may incur API costs). The
        offline Explain My Mistake tutor and all curated drills work without any
        endpoint.
      </p>

      <div className="studio-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => submitDraftAnswer(d)}
                  >
                    Check Draft Answer
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      save({
                        ...plan,
                        generatedQuestions: savedDrafts.map((x) =>
                          x.id === d.id ? { ...x, feedback: "useful" } : x,
                        ),
                      })
                    }
                  >
                    <ThumbsUp size={14} />{" "}
                    {d.feedback === "useful" ? "Marked Useful" : "Useful"}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      save({
                        ...plan,
                        generatedQuestions: savedDrafts.map((x) =>
                          x.id === d.id ? { ...x, feedback: "error" } : x,
                        ),
                      })
                    }
                  >
                    <ThumbsDown size={14} />{" "}
                    {d.feedback === "error" ? "Error Reported" : "Report Error"}
                  </button>
                </div>

                {isRevealed && (
                  <div style={{ marginTop: "0.5rem" }}>
                    <p>
                      <strong>
                        {d.isCorrect ? "Correct" : "Incorrect / Check Key"}
                      </strong>{" "}
                      · Model: <code>{d.modelId}</code>
                    </p>
                    <p className="muted">{d.explanation}</p>
                    <p className="muted" style={{ fontSize: "0.8rem" }}>
                      <strong>Sources:</strong> {d.sourceNoteIds.join(", ")}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { type Plan } from "./planner";
const uid = () => crypto.randomUUID();
import {
  DRILL_BANK,
  FULL_PAPERS,
  MOCK_SUBJECTS,
  type MockQuestion,
  type PaperId,
} from "./mockQuestions";
import {
  countAvailableDrillQuestions,
  evaluateMockAttempt,
  FULL_MOCK_BLUEPRINT,
  isAnswered,
  type MistakeReason,
  MOCK_STUDIO_VERSION,
  type DifficultySetting,
  type MockAttemptRecord,
  type MockMode,
  scoreQuestion,
  selectFreshDrillQuestion,
  selectQuestions,
  type StageFilter,
  tickTimer,
  type UserAnswer,
} from "./mockStudio";
import {
  applyRevisionBlock,
  listScheduledDelayedRetries,
  previewRevisionSchedule,
  type RevisionSchedulePreview,
} from "./mockRevisionScheduler";
import { explainMistake, type TutorExplanation } from "./tutorEngine";
import { TUTOR_NOTES, type ReviewStatus, type TutorNote } from "./tutorNotes";
import { retrieveTutorNotes } from "./tutorRetriever";
import { AiGeneratorView } from "./AiGeneratorView";
import {
  attachFollowUpToIntervention,
  createBanditOutcome,
  resolveFollowUpOutcome,
  summarizeBanditOutcomes,
} from "./banditLogger";
import {
  EMPTY_QUESTION_TIMER,
  finalizeQuestionResponseTime,
  pauseQuestionTimer,
  type QuestionResponseTimerState,
  resolveExperimentOutcome,
  resumeQuestionTimer,
  startQuestionTimer,
} from "./experimentMode";

type StudioStage = "setup" | "active" | "review" | "result";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function MockStudio({
  plan,
  today,
  save,
  onPrefillMock,
  externalRevision,
}: {
  plan: Plan;
  today: string;
  save: (next: Plan) => void;
  onPrefillMock: (attempt: MockAttemptRecord) => void;
  externalRevision?: {
    topic: string;
    subject?: string;
    sourceQuestionId?: string;
    followUpQuestionId?: string;
    interventionId?: string;
    experimentId?: string;
    reliableTiming?: boolean;
    nonce: number;
  } | null;
}) {
  const attempts = plan.mockStudioAttempts ?? [];
  const latestWeakest =
    attempts.length > 0 ? attempts[attempts.length - 1].weakestTopic : null;

  const [stage, setStage] = useState<StudioStage>("setup");
  const [subject, setSubject] = useState<string>("Mixed");
  const [topicFilter, setTopicFilter] = useState<string>("All");
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [difficulty, setDifficulty] = useState<DifficultySetting>("adaptive");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [selectedPaper, setSelectedPaper] = useState<PaperId>("paper-a");
  const [mode, setMode] = useState<MockMode>("custom");
  const [activePaperId, setActivePaperId] = useState<PaperId | "drill">("drill");
  const [revisionPreview, setRevisionPreview] =
    useState<RevisionSchedulePreview | null>(null);
  const [revisionSource, setRevisionSource] = useState<{
    topic: string;
    subject: string;
    sourceQuestionId: string;
    reason?: MistakeReason;
    interventionId?: string;
  } | null>(null);
  const [revisionApplied, setRevisionApplied] = useState(false);
  const [activeInterventions, setActiveInterventions] = useState<
    Record<string, string>
  >({});
  const [pendingFollowUpInterventionId, setPendingFollowUpInterventionId] =
    useState<string | null>(null);
  const [pendingExperimentLink, setPendingExperimentLink] = useState<{
    interventionId: string;
    followUpQuestionId: string;
    reliableTiming: boolean;
  } | null>(null);
  const [tutorExplanations, setTutorExplanations] = useState<
    Record<string, TutorExplanation>
  >({});
  const [openNote, setOpenNote] = useState<TutorNote | null>(null);
  const [reviewerName, setReviewerName] = useState<string>(plan.name || "");
  const [reviewerChecks, setReviewerChecks] = useState<
    Record<string, { solved: boolean; assumptions: boolean; key: boolean }>
  >({});

  const reviewOverrides = Object.fromEntries(
    Object.entries(plan.tutorReviews ?? {}).map(([id, rec]) => [id, rec.status]),
  ) as Record<string, ReviewStatus>;

  const drillTopics = Array.from(
    new Set(
      DRILL_BANK.filter(
        (q) => subject === "Mixed" || q.subject === subject,
      ).map((q) => q.topic),
    ),
  );
  const effectiveTopicFilter =
    topicFilter === "All" || drillTopics.includes(topicFilter)
      ? topicFilter
      : "All";

  const availableDrillCount = countAvailableDrillQuestions({
    subject,
    topic: effectiveTopicFilter,
    difficulty,
    stage: stageFilter,
  });

  const [questions, setQuestions] = useState<MockQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, UserAnswer>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [result, setResult] = useState<MockAttemptRecord | null>(null);
  const submittedRef = useRef(false);
  const questionTimerRef = useRef<QuestionResponseTimerState>(
    EMPTY_QUESTION_TIMER,
  );

  useEffect(() => {
    if (externalRevision) {
      if (externalRevision.interventionId || externalRevision.sourceQuestionId) {
        startScheduledRetry(externalRevision);
      } else {
        startMock("revision", externalRevision.topic);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalRevision?.nonce]);

  useEffect(() => {
    if (stage !== "active" && stage !== "review") return;
    if (remainingSeconds <= 0) {
      finalizeAttempt(true, 0);
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => tickTimer(prev).remainingSeconds);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, remainingSeconds]);

  useEffect(() => {
    const activeQ = questions[currentIndex];
    if (
      stage === "active" &&
      activeQ &&
      pendingExperimentLink &&
      pendingExperimentLink.reliableTiming &&
      activeQ.id === pendingExperimentLink.followUpQuestionId
    ) {
      questionTimerRef.current = resumeQuestionTimer(
        questionTimerRef.current,
        activeQ.id,
        Date.now(),
      );
      return () => {
        questionTimerRef.current = pauseQuestionTimer(
          questionTimerRef.current,
          Date.now(),
        );
      };
    } else {
      questionTimerRef.current = pauseQuestionTimer(
        questionTimerRef.current,
        Date.now(),
      );
    }
  }, [stage, currentIndex, questions, pendingExperimentLink]);

  function startMock(chosenMode: MockMode, topicOverride?: string | null) {
    const isFull = chosenMode === "full-blueprint";
    const effectiveDuration = isFull
      ? FULL_MOCK_BLUEPRINT.durationMinutes
      : durationMinutes;
    const paperChoice: PaperId | "drill" = isFull ? selectedPaper : "drill";
    const selected = selectQuestions({
      subject: chosenMode === "revision" ? "Mixed" : subject,
      topic: chosenMode === "custom" ? effectiveTopicFilter : undefined,
      difficulty,
      stage: chosenMode === "custom" ? stageFilter : undefined,
      count: isFull ? FULL_MOCK_BLUEPRINT.totalQuestions : questionCount,
      mode: chosenMode,
      paperId: isFull ? selectedPaper : undefined,
      weakestTopic: topicOverride ?? latestWeakest,
      blueprint: FULL_MOCK_BLUEPRINT,
    });
    if (isFull) {
      setDurationMinutes(FULL_MOCK_BLUEPRINT.durationMinutes);
    }
    setActivePaperId(paperChoice);
    setMode(chosenMode);
    setQuestions(selected);
    setAnswers({});
    setMarked({});
    setCurrentIndex(0);
    setRemainingSeconds(effectiveDuration * 60);
    setResult(null);
    setRevisionPreview(null);
    setRevisionApplied(false);
    setActiveInterventions({});
    setPendingFollowUpInterventionId(null);
    setTutorExplanations({});
    setOpenNote(null);
    submittedRef.current = false;
    setStage("active");
  }

  function startScheduledRetry(retry: {
    topic: string;
    subject?: string;
    sourceQuestionId?: string;
    followUpQuestionId?: string;
    interventionId?: string;
    experimentId?: string;
    reliableTiming?: boolean;
  }) {
    if (retry.followUpQuestionId && retry.interventionId) {
      const exactFollowUp = DRILL_BANK.find(
        (q) => q.id === retry.followUpQuestionId,
      );
      if (exactFollowUp) {
        const reliable = retry.reliableTiming !== false;
        setPendingExperimentLink({
          interventionId: retry.interventionId,
          followUpQuestionId: exactFollowUp.id,
          reliableTiming: reliable,
        });
        questionTimerRef.current = reliable
          ? startQuestionTimer(exactFollowUp.id, Date.now())
          : EMPTY_QUESTION_TIMER;
        setPendingFollowUpInterventionId(null);
        setActivePaperId("drill");
        setMode("revision");
        setDurationMinutes(15);
        setQuestions([exactFollowUp]);
        setAnswers({});
        setMarked({});
        setCurrentIndex(0);
        setRemainingSeconds(15 * 60);
        setResult(null);
        setRevisionPreview(null);
        setRevisionApplied(false);
        setTutorExplanations({});
        setOpenNote(null);
        submittedRef.current = false;
        setStage("active");
        return;
      }
    }
    const exclude = new Set<string>(
      retry.sourceQuestionId ? [retry.sourceQuestionId] : [],
    );
    const fresh = selectFreshDrillQuestion({
      topic: retry.topic,
      subject: retry.subject,
      excludeIds: exclude,
    });
    if (!fresh) return;
    const existingLogs = plan.banditLogs ?? [];
    const hasValidPendingIntervention =
      typeof retry.interventionId === "string" &&
      existingLogs.some(
        (b) =>
          b.interventionId === retry.interventionId &&
          b.attributionStatus === "linked" &&
          b.actionChosen === "delayed-retry" &&
          !b.followUpQuestionId &&
          b.followUpCorrect === null,
      );

    if (hasValidPendingIntervention && retry.interventionId) {
      save({
        ...plan,
        banditLogs: attachFollowUpToIntervention(existingLogs, {
          interventionId: retry.interventionId,
          followUpQuestionId: fresh.id,
        }),
      });
      setPendingFollowUpInterventionId(retry.interventionId);
    } else {
      const unlinkedOutcome = createBanditOutcome({
        id: uid(),
        attributionStatus: "unlinked",
        subject: retry.subject ?? fresh.subject,
        topic: retry.topic,
        sourceQuestionId: retry.sourceQuestionId ?? fresh.id,
        actionChosen: "fresh-followup",
        followUpQuestionId: fresh.id,
      });
      save({
        ...plan,
        banditLogs: [...existingLogs, unlinkedOutcome],
      });
      setPendingFollowUpInterventionId(null);
    }
    setActivePaperId("drill");
    setMode("revision");
    setDurationMinutes(15);
    setQuestions([fresh]);
    setAnswers({});
    setMarked({});
    setCurrentIndex(0);
    setRemainingSeconds(15 * 60);
    setResult(null);
    setRevisionPreview(null);
    setRevisionApplied(false);
    setTutorExplanations({});
    setOpenNote(null);
    submittedRef.current = false;
    setStage("active");
  }

  function startSingleFreshDrill(q: MockQuestion) {
    const exclude = new Set(questions.map((x) => x.id));
    const fresh = selectFreshDrillQuestion({
      topic: q.topic,
      subject: q.subject,
      excludeIds: exclude,
    });
    if (!fresh) return;
    const existingLogs = plan.banditLogs ?? [];
    const linkedInterventionId = activeInterventions[q.id];
    const hasPendingLink =
      typeof linkedInterventionId === "string" &&
      existingLogs.some(
        (b) =>
          b.interventionId === linkedInterventionId &&
          !b.followUpQuestionId &&
          b.followUpCorrect === null,
      );

    if (hasPendingLink && linkedInterventionId) {
      save({
        ...plan,
        banditLogs: attachFollowUpToIntervention(existingLogs, {
          interventionId: linkedInterventionId,
          followUpQuestionId: fresh.id,
        }),
      });
      setPendingFollowUpInterventionId(linkedInterventionId);
    } else {
      const unlinkedOutcome = createBanditOutcome({
        id: uid(),
        attributionStatus: "unlinked",
        subject: q.subject,
        topic: q.topic,
        sourceQuestionId: q.id,
        mistakeReason: result?.mistakeReasons?.[q.id],
        actionChosen: "fresh-followup",
        followUpQuestionId: fresh.id,
      });
      save({
        ...plan,
        banditLogs: [...existingLogs, unlinkedOutcome],
      });
      setPendingFollowUpInterventionId(null);
    }
    setActivePaperId("drill");
    setMode("revision");
    setDurationMinutes(15);
    setQuestions([fresh]);
    setAnswers({});
    setMarked({});
    setCurrentIndex(0);
    setRemainingSeconds(15 * 60);
    setResult(null);
    setRevisionPreview(null);
    setRevisionApplied(false);
    setActiveInterventions({});
    setPendingFollowUpInterventionId(null);
    setTutorExplanations({});
    setOpenNote(null);
    submittedRef.current = false;
    setStage("active");
  }

  function finalizeAttempt(autoSubmitted: boolean, overrideRemaining?: number) {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const rem = overrideRemaining ?? remainingSeconds;
    const spent = Math.max(0, durationMinutes * 60 - rem);
    const paperMeta =
      mode === "full-blueprint" && activePaperId !== "drill"
        ? FULL_PAPERS[activePaperId]
        : null;
    const priorSamePaper = paperMeta
      ? attempts.filter((a) => a.paperId === paperMeta.id).length
      : attempts.filter((a) => a.mode !== "full-blueprint").length;
    const attemptNumber = priorSamePaper + 1;
    const title = paperMeta
      ? `${paperMeta.label} — Attempt #${attemptNumber}`
      : mode === "revision" && latestWeakest
        ? `Revision Drill: ${latestWeakest}`
        : `Practice Drill: ${subject} (${questions.length}Q)`;
    const evaluated = evaluateMockAttempt(questions, answers, {
      id: uid(),
      date: today,
      title,
      mode,
      paperId: activePaperId,
      paperVersion: paperMeta?.version ?? "v1",
      attemptNumber,
      subjectFilter: subject,
      difficulty,
      durationMinutes,
      timeSpentSeconds: spent,
      autoSubmitted,
    });

    const nextAttempts = [...attempts, evaluated];
    const nextMocks =
      evaluated.mode === "full-blueprint"
        ? [
            ...plan.mocks,
            {
              id: evaluated.id,
              date: today,
              completedAt: evaluated.completedAt,
              name: evaluated.title.slice(0, 100),
              score: evaluated.projectedScore,
              notes: `Projected ${evaluated.projectedScore}/100 | Raw ${evaluated.rawMarks}/${evaluated.maxMarks} | Weakest: ${evaluated.weakestTopic ?? "None"}`,
            },
          ]
        : plan.mocks;

    const existingLogs = plan.banditLogs ?? [];
    const nextBanditLogs =
      questions.length === 1 &&
      existingLogs.some(
        (b) =>
          b.followUpQuestionId === questions[0].id &&
          b.followUpCorrect === null &&
          (!pendingFollowUpInterventionId ||
            b.interventionId === pendingFollowUpInterventionId),
      )
        ? resolveFollowUpOutcome(
            existingLogs,
            questions[0].id,
            evaluated.correctCount === 1,
            {
              interventionId: pendingFollowUpInterventionId ?? undefined,
            },
          )
        : existingLogs;

    const existingExperimentLogs = plan.experimentLogs ?? [];
    const followUpQ = questions[0];
    const measuredResponseTime =
      questions.length === 1 &&
      pendingExperimentLink &&
      pendingExperimentLink.reliableTiming &&
      pendingExperimentLink.followUpQuestionId === followUpQ.id
        ? finalizeQuestionResponseTime(questionTimerRef.current, {
            questionId: followUpQ.id,
            isAnswered: isAnswered(answers[followUpQ.id]),
            nowMs: Date.now(),
          })
        : null;
    const nextExperimentLogs =
      questions.length === 1 &&
      pendingExperimentLink &&
      pendingExperimentLink.followUpQuestionId === followUpQ.id
        ? resolveExperimentOutcome(existingExperimentLogs, {
            interventionId: pendingExperimentLink.interventionId,
            followUpQuestionId: followUpQ.id,
            isCorrect: evaluated.correctCount === 1,
            responseTimeSeconds: measuredResponseTime,
          })
        : existingExperimentLogs;

    save({
      ...plan,
      mockStudioAttempts: nextAttempts,
      mocks: nextMocks,
      banditLogs: nextBanditLogs,
      experimentLogs: nextExperimentLogs,
    });
    questionTimerRef.current = EMPTY_QUESTION_TIMER;
    setPendingFollowUpInterventionId(null);
    setPendingExperimentLink(null);
    setResult(evaluated);
    setStage("result");
  }

  const isLowTime = remainingSeconds > 0 && remainingSeconds < 60;
  const currentQ = questions[currentIndex];

  return (
    <section className="mock-studio">
      <header className="studio-head">
        <div>
          <span className="studio-badge">{MOCK_STUDIO_VERSION}</span>
          <h2>GATE DA Mock Studio</h2>
          <p className="muted">
            Client-side exam simulator with GATE DA marking rules, section-wise
            analytics, and automatic mock tracker sync.
          </p>
        </div>
        {(stage === "active" || stage === "review") && (
          <div
            className={`studio-timer ${isLowTime ? "low-time" : ""}`}
            role="timer"
            aria-live="polite"
          >
            <Clock size={16} />
            <span>{formatTime(remainingSeconds)}</span>
            {isLowTime && (
              <span className="timer-warn">
                <AlertTriangle size={14} /> &lt; 1 min left
              </span>
            )}
          </div>
        )}
      </header>

      {stage === "setup" && (
        <div className="studio-grid">
          <div className="studio-card">
            <h3>Configure Practice Mock</h3>
            <div className="studio-form">
              <label>
                <span>Subject</span>
                <select
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setTopicFilter("All");
                  }}
                >
                  <option value="Mixed">Mixed (All GATE DA Subjects)</option>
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
                  aria-label="Practice topic filter"
                  value={effectiveTopicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                >
                  <option value="All">All topics</option>
                  {drillTopics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Stage</span>
                <select
                  aria-label="Practice stage filter"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value as StageFilter)}
                >
                  <option value="all">All stages (Beginner → Worked → Follow-up)</option>
                  <option value="beginner">Beginner</option>
                  <option value="worked">Worked example</option>
                  <option value="followup">Follow-up</option>
                </select>
              </label>
              <label>
                <span>Difficulty</span>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as DifficultySetting)
                  }
                >
                  <option value="adaptive">Adaptive (Mixed)</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                </select>
              </label>
              <label>
                <span>Questions</span>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                >
                  {[5, 10, 20, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Timer</span>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={180}>180 minutes (Full GATE)</option>
                </select>
              </label>
              <label>
                <span>Full Mock Paper</span>
                <select
                  aria-label="Select full mock paper"
                  value={selectedPaper}
                  onChange={(e) => setSelectedPaper(e.target.value as PaperId)}
                >
                  {Object.values(FULL_PAPERS).map((p) => {
                    const count = attempts.filter(
                      (a) => a.paperId === p.id,
                    ).length;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.label} {count > 0 ? `(${count} taken)` : "(Unseen)"}
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
            {availableDrillCount < questionCount && (
              <p className="muted" role="status">
                {availableDrillCount} matching drill question(s) available for
                this filter (practice will start with {availableDrillCount}Q).
              </p>
            )}
            <p className="muted" style={{ fontSize: "0.8rem" }}>
              Papers A, B &amp; C are practice material (65Q / 100M each);
              independent external subject-matter sign-off is pending.
            </p>
            <div className="studio-actions">
              <button
                type="button"
                className="btn primary"
                disabled={availableDrillCount === 0}
                onClick={() => startMock("custom")}
              >
                <Play size={15} /> Start Mock
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => startMock("full-blueprint")}
              >
                <Play size={15} /> Full {FULL_MOCK_BLUEPRINT.totalQuestions}Q GATE Mock ({FULL_MOCK_BLUEPRINT.durationMinutes} min)
              </button>
              {latestWeakest && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => startMock("revision")}
                >
                  <Sparkles size={15} /> Revision Mock ({latestWeakest})
                </button>
              )}
            </div>
          </div>

          <div className="studio-card">
            <h3>Official GATE DA Blueprint</h3>
            <ul className="blueprint-list">
              <li>
                <strong>General Aptitude (GA):</strong>{" "}
                {FULL_MOCK_BLUEPRINT.gaQuestions} questions,{" "}
                {FULL_MOCK_BLUEPRINT.gaMarks} marks
              </li>
              <li>
                <strong>Data Science &amp; AI (DA):</strong>{" "}
                {FULL_MOCK_BLUEPRINT.daQuestions} questions,{" "}
                {FULL_MOCK_BLUEPRINT.daMarks} marks
              </li>
              <li>
                <strong>Total:</strong> {FULL_MOCK_BLUEPRINT.totalQuestions}{" "}
                questions, {FULL_MOCK_BLUEPRINT.totalMarks} marks,{" "}
                {FULL_MOCK_BLUEPRINT.durationMinutes} minutes
              </li>
            </ul>
            <div className="marking-rules">
              <h4>Marking Rules</h4>
              <p>1-mark MCQ wrong: -1/3 | 2-mark MCQ wrong: -2/3</p>
              <p>MSQ &amp; NAT: No negative marking</p>
            </div>
          </div>
        </div>
      )}

      {stage === "setup" && (
        <>
          {listScheduledDelayedRetries(plan).length > 0 && (
            <div className="studio-card" style={{ marginBottom: "0.9rem" }}>
              <div className="rec-item-top">
                <h3>Scheduled Delayed Retries</h3>
                <span className="pill">
                  {listScheduledDelayedRetries(plan).length} pending
                </span>
              </div>
              <p className="muted" style={{ marginBottom: "0.5rem" }}>
                Persisted retry tasks linked to your scheduled sessions. Opening
                one runs a fresh follow-up drill and attributes the result to
                Delayed Retry.
              </p>
              <div className="q-meta" style={{ flexDirection: "column", alignItems: "stretch", gap: "0.45rem" }}>
                {listScheduledDelayedRetries(plan).map((r) => (
                  <div
                    key={r.interventionId}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <span>
                      <strong>{r.title}</strong> ({r.date} · {r.minutes}m)
                    </span>
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => startScheduledRetry(r)}
                    >
                      Start Scheduled Retry
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <AiGeneratorView
            plan={plan}
            save={save}
            reviewOverrides={reviewOverrides}
          />
          <BanditOutcomeCard
            logs={plan.banditLogs ?? []}
            onClear={() => save({ ...plan, banditLogs: [] })}
          />
        </>
      )}

      {stage === "active" && currentQ && (
        <div className="studio-exam">
          <div className="studio-card question-pane">
            <div className="q-meta">
              <span className="pill">{currentQ.subject}</span>
              <span className="pill">{currentQ.topic}</span>
              <span className="pill">{currentQ.type}</span>
              <span className="pill">{currentQ.difficulty}</span>
              <span className="pill">{currentQ.marks}M</span>
            </div>
            <p className="q-prompt">
              <strong>Q{currentIndex + 1}.</strong> {currentQ.prompt}
            </p>
            {currentQ.workedExample && (
              <p className="muted" style={{ marginBottom: "0.5rem" }}>
                <strong>Worked example:</strong> {currentQ.workedExample}
              </p>
            )}

            {currentQ.type === "MCQ" && currentQ.options && (
              <div className="q-options">
                {currentQ.options.map((opt, idx) => {
                  const ans = answers[currentQ.id];
                  const checked = ans?.type === "MCQ" && ans.option === idx;
                  return (
                    <label key={idx} className="q-option">
                      <input
                        type="radio"
                        name={currentQ.id}
                        checked={checked}
                        onChange={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQ.id]: { type: "MCQ", option: idx },
                          }))
                        }
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {currentQ.type === "MSQ" && currentQ.options && (
              <div className="q-options">
                {currentQ.options.map((opt, idx) => {
                  const ans = answers[currentQ.id];
                  const selected =
                    ans?.type === "MSQ" ? ans.options.includes(idx) : false;
                  return (
                    <label key={idx} className="q-option">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => {
                          const prevOpts =
                            ans?.type === "MSQ" ? ans.options : [];
                          const nextOpts = selected
                            ? prevOpts.filter((x) => x !== idx)
                            : [...prevOpts, idx];
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQ.id]: { type: "MSQ", options: nextOpts },
                          }));
                        }}
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {currentQ.type === "NAT" && (
              <div className="q-nat">
                <label>
                  <span>Numerical Answer</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Enter number (e.g. 3.5)"
                    value={
                      answers[currentQ.id]?.type === "NAT"
                        ? (answers[currentQ.id] as { type: "NAT"; value: string })
                            .value
                        : ""
                    }
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQ.id]: { type: "NAT", value: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>
            )}

            <div className="q-controls">
              <button
                type="button"
                className="btn"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setMarked((prev) => ({
                    ...prev,
                    [currentQ.id]: !prev[currentQ.id],
                  }))
                }
              >
                <Flag size={14} />{" "}
                {marked[currentQ.id] ? "Unmark Review" : "Mark for Review"}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setAnswers((prev) => {
                    const copy = { ...prev };
                    delete copy[currentQ.id];
                    return copy;
                  })
                }
              >
                Clear
              </button>
              <button
                type="button"
                className="btn"
                disabled={currentIndex === questions.length - 1}
                onClick={() =>
                  setCurrentIndex((i) =>
                    Math.min(questions.length - 1, i + 1),
                  )
                }
              >
                Next
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => setStage("review")}
              >
                Review Answers
              </button>
            </div>
          </div>

          <aside className="studio-card palette-pane">
            <h4>Question Navigator</h4>
            <div className="palette-grid">
              {questions.map((q, idx) => {
                const answered = isAnswered(answers[q.id]);
                const isMarked = !!marked[q.id];
                const cls = [
                  "palette-btn",
                  idx === currentIndex ? "current" : "",
                  answered ? "answered" : "unanswered",
                  isMarked ? "marked" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <button
                    key={q.id}
                    type="button"
                    className={cls}
                    onClick={() => setCurrentIndex(idx)}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="palette-legend">
              <span>Answered</span>
              <span>Unanswered</span>
              <span>Marked</span>
            </div>
          </aside>
        </div>
      )}

      {stage === "review" && (
        <div className="studio-card">
          <h3>Review Answers Before Submission</h3>
          <p className="muted">
            Answered:{" "}
            {questions.filter((q) => isAnswered(answers[q.id])).length} /{" "}
            {questions.length} | Marked for review:{" "}
            {questions.filter((q) => marked[q.id]).length}
          </p>
          <div className="review-list">
            {questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                className="review-item"
                onClick={() => {
                  setCurrentIndex(idx);
                  setStage("active");
                }}
              >
                <span>
                  Q{idx + 1} ({q.type}, {q.marks}M) — {q.topic}
                </span>
                <span>
                  {isAnswered(answers[q.id]) ? "Answered" : "Unanswered"}
                  {marked[q.id] ? " • Marked" : ""}
                </span>
              </button>
            ))}
          </div>
          <div className="studio-actions">
            <button
              type="button"
              className="btn"
              onClick={() => setStage("active")}
            >
              Back to Exam
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => finalizeAttempt(false)}
            >
              <CheckCircle2 size={15} /> Final Submit
            </button>
          </div>
        </div>
      )}

      {stage === "result" && result && (
        <div className="studio-card">
          <h3>
            Result Summary {result.autoSubmitted ? "(Auto-Submitted)" : ""}
          </h3>
          <div className="result-stats">
            <div className="stat-box">
              <span>
                {result.mode === "full-blueprint"
                  ? "Projected Score"
                  : "Practice Score (%)"}
              </span>
              <strong>{result.projectedScore} / 100</strong>
              {result.mode !== "full-blueprint" && (
                <small>Does not count toward full-length mock goal</small>
              )}
            </div>
            <div className="stat-box">
              <span>Raw Marks</span>
              <strong>
                {result.rawMarks} / {result.maxMarks}
              </strong>
            </div>
            <div className="stat-box">
              <span>DA Section</span>
              <strong>
                {result.daMarks} / {result.daMaxMarks}
              </strong>
            </div>
            <div className="stat-box">
              <span>General Aptitude</span>
              <strong>
                {result.gaMarks} / {result.gaMaxMarks}
              </strong>
            </div>
          </div>

          <p className="weakness-banner">
            <strong>Weakest Topic:</strong> {result.weakestTopic ?? "None"} |{" "}
            <strong>Recommended Revision:</strong>{" "}
            {result.recommendedTopic ?? "Keep practicing mixed sets"}
          </p>

          <h4>Topic-wise Accuracy</h4>
          <div className="topic-table">
            {result.topicBreakdown.map((t) => (
              <div key={t.topic} className="topic-row">
                <span>
                  {t.topic} ({t.subject})
                </span>
                <span>
                  {t.correct}/{t.attempted} ({t.accuracy}%) • {t.marks}/
                  {t.maxMarks}M
                </span>
              </div>
            ))}
          </div>

          <h4>Solutions, Mistakes &amp; Explanations</h4>
          <div className="solutions-list">
            {questions.map((q, idx) => {
              const res = scoreQuestion(q, answers[q.id]);
              const reason = result.mistakeReasons?.[q.id] ?? "";
              return (
                <div key={q.id} className="solution-item">
                  <p>
                    <strong>
                      Q{idx + 1} ({q.type}, {q.marks}M — {q.topic})
                    </strong>{" "}
                    —{" "}
                    {res.isCorrect
                      ? "Correct"
                      : res.isAttempted
                        ? "Incorrect"
                        : "Unanswered"}{" "}
                    ({res.marks > 0 ? `+${res.marks}` : res.marks} marks)
                  </p>
                  <p className="muted">{q.explanation}</p>
                  {!res.isCorrect && (
                    <div className="mistake-tools">
                      <label>
                        <span>Mistake cause: </span>
                        <select
                          aria-label={`Mistake cause for Q${idx + 1}`}
                          value={reason}
                          onChange={(e) => {
                            const val = e.target.value as MistakeReason | "";
                            const nextReasons = {
                              ...(result.mistakeReasons ?? {}),
                            };
                            if (val) nextReasons[q.id] = val;
                            else delete nextReasons[q.id];
                            const updatedResult = {
                              ...result,
                              mistakeReasons: nextReasons,
                            };
                            setResult(updatedResult);
                            save({
                              ...plan,
                              mockStudioAttempts: attempts.map((a) =>
                                a.id === result.id ? updatedResult : a,
                              ),
                            });
                          }}
                        >
                          <option value="">Select reason (optional)</option>
                          <option value="concept-gap">Concept gap</option>
                          <option value="calculation-error">
                            Calculation error
                          </option>
                          <option value="time-pressure">Time pressure</option>
                          <option value="misread">Misread question</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => startSingleFreshDrill(q)}
                      >
                        Try Fresh Drill Question
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          setRevisionApplied(false);
                          const pendingInterventionId = uid();
                          setRevisionSource({
                            topic: q.topic,
                            subject: q.subject,
                            sourceQuestionId: q.id,
                            reason: reason || undefined,
                            interventionId: pendingInterventionId,
                          });
                          setRevisionPreview(
                            previewRevisionSchedule(plan, {
                              topic: q.topic,
                              subject: q.subject,
                              reason: reason || undefined,
                              today,
                              interventionId: pendingInterventionId,
                              sourceQuestionId: q.id,
                            }),
                          );
                        }}
                      >
                        Schedule Revision
                      </button>
                      {!q.paperId && (
                        <button
                          type="button"
                          className="btn"
                          onClick={async () => {
                            const exp = await explainMistake({
                              question: q,
                              userAnswer: answers[q.id],
                              scoreResult: res,
                              reviewOverrides,
                            });
                            setTutorExplanations((prev) => ({
                              ...prev,
                              [q.id]: exp,
                            }));
                            const interventionId = uid();
                            const outcome = createBanditOutcome({
                              id: uid(),
                              interventionId,
                              attributionStatus: "linked",
                              subject: q.subject,
                              topic: q.topic,
                              sourceQuestionId: q.id,
                              mistakeReason: reason || undefined,
                              actionChosen: "worked-example",
                            });
                            save({
                              ...plan,
                              banditLogs: [...(plan.banditLogs ?? []), outcome],
                            });
                            setActiveInterventions((prev) => ({
                              ...prev,
                              [q.id]: interventionId,
                            }));
                          }}
                        >
                          Explain my mistake
                        </button>
                      )}
                    </div>
                  )}
                  {tutorExplanations[q.id] && (
                    <div className="studio-card" style={{ marginTop: "0.5rem" }}>
                      <div className="rec-item-top">
                        <strong>{tutorExplanations[q.id].headline}</strong>
                        <span className="pill">
                          {tutorExplanations[q.id].label}
                        </span>
                      </div>
                      {tutorExplanations[q.id].possibleMistake && (
                        <p style={{ marginTop: "0.35rem" }}>
                          <strong>Possible mistake:</strong>{" "}
                          {tutorExplanations[q.id].possibleMistake}
                        </p>
                      )}
                      <p className="muted" style={{ whiteSpace: "pre-line", marginTop: "0.35rem" }}>
                        {tutorExplanations[q.id].explanation}
                      </p>
                      {!tutorExplanations[q.id].modelTested && (
                        <p className="muted" style={{ fontSize: "0.78rem", marginTop: "0.25rem" }}>
                          Offline mode (no AI endpoint configured; model generation untested).
                        </p>
                      )}
                      {tutorExplanations[q.id].citations.length > 0 && (
                        <div className="studio-actions">
                          {tutorExplanations[q.id].citations.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              className="btn"
                              onClick={() => {
                                const found =
                                  TUTOR_NOTES.find((n) => n.id === c.id) ??
                                  retrieveTutorNotes(q).notes.find(
                                    (r) => r.note.id === c.id,
                                  )?.note ??
                                  null;
                                setOpenNote(found);
                              }}
                            >
                              {c.title} (
                              {(reviewOverrides[c.id] ?? c.reviewStatus) ===
                              "reviewed"
                                ? "Reviewed"
                                : "Draft"}
                              )
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {openNote && (
            <div className="studio-card" style={{ marginTop: "0.75rem" }}>
              <div className="rec-item-top">
                <h4>
                  {openNote.title}{" "}
                  <span className="pill">
                    {(reviewOverrides[openNote.id] ?? openNote.reviewStatus) ===
                    "reviewed"
                      ? plan.tutorReviews?.[openNote.id]
                        ? "Reviewed (Local browser)"
                        : "Reviewed (Project)"
                      : "Draft"}
                  </span>
                </h4>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setOpenNote(null)}
                >
                  Close Note
                </button>
              </div>
              {(() => {
                const drillQ = DRILL_BANK.find(
                  (d) => d.id === openNote.drillQuestionId,
                );
                return drillQ ? (
                  <p style={{ marginTop: "0.4rem" }}>
                    <strong>Question ({drillQ.type}):</strong> {drillQ.prompt}{" "}
                    <span className="muted">
                      (Key:{" "}
                      {drillQ.correctNumber ??
                        (drillQ.correctOption !== undefined
                          ? drillQ.options?.[drillQ.correctOption]
                          : drillQ.correctOptions
                              ?.map((i) => drillQ.options?.[i])
                              .join(", "))}
                      )
                    </span>
                  </p>
                ) : null;
              })()}
              <p style={{ marginTop: "0.4rem" }}>
                <strong>Concept:</strong> {openNote.conceptNote}
              </p>
              <p style={{ marginTop: "0.35rem" }}>
                <strong>Worked solution:</strong> {openNote.workedSolution}
              </p>
              <p className="muted" style={{ marginTop: "0.35rem" }}>
                <strong>Assumptions:</strong> {openNote.assumptions} |{" "}
                <strong>Source:</strong> {openNote.sourceRef}
              </p>
              {openNote.reviewReason && (
                <p className="muted" style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
                  <strong>Audit note:</strong> {openNote.reviewReason}
                </p>
              )}
              {plan.tutorReviews?.[openNote.id] && (
                <p className="muted" style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
                  <strong>Local browser approval:</strong>{" "}
                  {plan.tutorReviews[openNote.id].reviewer} on{" "}
                  {plan.tutorReviews[openNote.id].reviewedAt}
                </p>
              )}
              <div className="studio-card" style={{ marginTop: "0.6rem" }}>
                <strong>Human Reviewer Checklist</strong>
                <p className="muted" style={{ fontSize: "0.8rem", marginTop: "0.2rem" }}>
                  Approving here saves a <strong>local browser review</strong> in
                  your plan &amp; backup only; project-wide content approval
                  requires updating <code>src/tutorNotes.ts</code>.
                </p>
                <div className="q-options">
                  {(
                    [
                      ["solved", "Independently solved question"],
                      ["assumptions", "Verified assumptions & edge cases"],
                      ["key", "Approved answer key"],
                    ] as const
                  ).map(([field, label]) => {
                    const cur = reviewerChecks[openNote.id] ?? {
                      solved: false,
                      assumptions: false,
                      key: false,
                    };
                    return (
                      <label key={field} className="q-option">
                        <input
                          type="checkbox"
                          checked={cur[field]}
                          onChange={(e) => {
                            const next = { ...cur, [field]: e.target.checked };
                            setReviewerChecks((prev) => ({
                              ...prev,
                              [openNote.id]: next,
                            }));
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="studio-actions" style={{ alignItems: "center" }}>
                  <input
                    type="text"
                    aria-label="Reviewer name"
                    placeholder="Reviewer name"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    style={{
                      padding: "0.4rem 0.6rem",
                      border: "1px solid var(--border, #cbd5e1)",
                      borderRadius: "0.4rem",
                    }}
                  />
                  <button
                    type="button"
                    className="btn primary"
                    disabled={
                      !(
                        reviewerChecks[openNote.id]?.solved &&
                        reviewerChecks[openNote.id]?.assumptions &&
                        reviewerChecks[openNote.id]?.key &&
                        reviewerName.trim().length > 0
                      )
                    }
                    onClick={() => {
                      const nextReviews = {
                        ...(plan.tutorReviews ?? {}),
                        [openNote.id]: {
                          status: "reviewed" as ReviewStatus,
                          reviewer: reviewerName.trim(),
                          reviewedAt: today,
                        },
                      };
                      save({ ...plan, tutorReviews: nextReviews });
                    }}
                  >
                    Approve Local Browser Review
                  </button>
                </div>
              </div>
            </div>
          )}

          {revisionPreview && (
            <div className="studio-card" style={{ marginTop: "0.75rem" }}>
              <h4>Revision Schedule Preview</h4>
              {revisionPreview.canFit && revisionPreview.slot ? (
                <>
                  <p className="muted">
                    Will add <strong>{revisionPreview.slot.title}</strong> (
                    {revisionPreview.revisionMinutes} min) on{" "}
                    <strong>{revisionPreview.targetDate}</strong> (budget{" "}
                    {revisionPreview.availableBudget}m;{" "}
                    {revisionPreview.preservedSessionsCount} existing session(s)
                    preserved, {revisionPreview.skippedRestDays} rest day(s)
                    skipped).
                  </p>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => {
                      if (revisionApplied) return;
                      const updated = applyRevisionBlock(plan, revisionPreview);
                      const interventionId =
                        revisionPreview.slot?.interventionId ??
                        revisionSource?.interventionId ??
                        uid();
                      const outcome = createBanditOutcome({
                        id: uid(),
                        interventionId,
                        attributionStatus: "linked",
                        subject:
                          revisionSource?.subject ??
                          revisionPreview.slot?.title ??
                          "Revision",
                        topic:
                          revisionSource?.topic ??
                          revisionPreview.slot?.title ??
                          "Revision",
                        sourceQuestionId:
                          revisionSource?.sourceQuestionId ??
                          "revision-schedule",
                        mistakeReason: revisionSource?.reason,
                        actionChosen: "delayed-retry",
                      });
                      save({
                        ...updated,
                        banditLogs: [...(updated.banditLogs ?? []), outcome],
                      });
                      if (revisionSource?.sourceQuestionId) {
                        const sourceId = revisionSource.sourceQuestionId;
                        setActiveInterventions((prev) => ({
                          ...prev,
                          [sourceId]: interventionId,
                        }));
                      }
                      setRevisionApplied(true);
                    }}
                  >
                    {revisionApplied
                      ? "Revision Added to Schedule"
                      : "Confirm & Add to Schedule"}
                  </button>
                </>
              ) : (
                <p className="muted">
                  No active day with &ge; 15 free minutes found in the next 14
                  days. Adjust your daily budget or schedule manually.
                </p>
              )}
            </div>
          )}

          <div className="studio-actions">
            {result.weakestTopic && (
              <button
                type="button"
                className="btn"
                onClick={() => startMock("revision", result.weakestTopic)}
              >
                <Sparkles size={15} /> Practice {result.weakestTopic}
              </button>
            )}
            {result.mode === "full-blueprint" && (
              <button
                type="button"
                className="btn"
                onClick={() => onPrefillMock(result)}
              >
                Open in Mock Tracker
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              onClick={() => setStage("setup")}
            >
              <RotateCcw size={15} /> New Mock
            </button>
          </div>

          <BanditOutcomeCard
            logs={plan.banditLogs ?? []}
            onClear={() => save({ ...plan, banditLogs: [] })}
          />
        </div>
      )}
    </section>
  );
}

function BanditOutcomeCard({
  logs,
  onClear,
}: {
  logs: NonNullable<Plan["banditLogs"]>;
  onClear: () => void;
}) {
  const summary = summarizeBanditOutcomes(logs);
  const [confirmClear, setConfirmClear] = useState(false);

  function exportLogs() {
    const blob = new Blob([JSON.stringify(logs, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gate-da-practice-outcomes.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="studio-card" style={{ marginTop: "0.9rem" }}>
      <div className="rec-item-top">
        <h3>Local Practice Outcome Log (Baseline)</h3>
        <span className="pill">{summary.total} logged</span>
      </div>
      <p className="muted" style={{ marginBottom: "0.5rem" }}>
        Local baseline outcome logging only (not a trained RL policy). Records
        which activity you chose and whether a fresh follow-up was answered
        correctly.
      </p>
      <div className="q-meta" style={{ marginBottom: "0.6rem" }}>
        <span className="pill">Resolved: {summary.resolved}</span>
        <span className="pill">Pending: {summary.pending}</span>
        {summary.byAction
          .filter((a) => a.count > 0)
          .map((a) => (
            <span key={a.action} className="pill">
              {a.action}: {a.count}
              {a.avgReward !== null
                ? ` (avg reward ${a.avgReward.toFixed(2)})`
                : ""}
            </span>
          ))}
      </div>
      <div className="studio-actions">
        <button
          type="button"
          className="btn"
          onClick={exportLogs}
          disabled={logs.length === 0}
        >
          Export Outcomes (JSON)
        </button>
        {!confirmClear ? (
          <button
            type="button"
            className="btn"
            onClick={() => setConfirmClear(true)}
            disabled={logs.length === 0}
          >
            Clear Practice Outcomes
          </button>
        ) : (
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                onClear();
                setConfirmClear(false);
              }}
            >
              Confirm Clear
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setConfirmClear(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

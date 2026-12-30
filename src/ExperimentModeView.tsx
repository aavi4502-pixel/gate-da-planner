import { useState } from "react";
import { type Plan } from "./planner";
import { DRILL_BANK } from "./mockQuestions";
import { TUTOR_NOTES, type ReviewStatus } from "./tutorNotes";
import {
  applyRevisionBlock,
  previewRevisionSchedule,
} from "./mockRevisionScheduler";
import {
  abandonExperimentTrial,
  buildFilteredExperimentExport,
  commitExperimentTrial,
  computeCollectionProgress,
  computeExperimentSummary,
  createExperimentRecord,
  EXPERIMENT_ACTIVITY_LABELS,
  type ExperimentDateRange,
  type ExperimentOutcomeRecord,
  getReviewedDrillQuestions,
  MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
  previewNextExperimentTrial,
  type StagedExperimentTrial,
} from "./experimentMode";
import {
  auditExperimentData,
  buildAuditedExperimentExport,
} from "./experimentAudit";

const uid = () => crypto.randomUUID();

export function ExperimentMode({
  plan,
  today,
  save,
  onLaunchFollowUp,
}: {
  plan: Plan;
  today: string;
  save: (next: Plan) => void;
  onLaunchFollowUp: (req: {
    topic: string;
    subject: string;
    sourceQuestionId: string;
    followUpQuestionId: string;
    interventionId: string;
    experimentId: string;
    reliableTiming?: boolean;
  }) => void;
}) {
  const logs = plan.experimentLogs ?? [];
  const reviewOverrides = Object.fromEntries(
    Object.entries(plan.tutorReviews ?? {}).map(([id, rec]) => [
      id,
      rec.status,
    ]),
  ) as Record<string, ReviewStatus>;

  const reviewedDrills = getReviewedDrillQuestions(reviewOverrides);
  const subjects = Array.from(
    new Set(reviewedDrills.map((q) => q.subject)),
  ).sort();

  const [enabled, setEnabled] = useState(false);
  const [seed, setSeed] = useState("gate-da-exp-1");
  const [setupSubject, setSetupSubject] = useState<string>("All");
  const [setupTopic, setSetupTopic] = useState<string>("All");
  const [stagedTrial, setStagedTrial] = useState<StagedExperimentTrial | null>(
    null,
  );
  const [activeTrial, setActiveTrial] =
    useState<ExperimentOutcomeRecord | null>(null);
  const [trialNotice, setTrialNotice] = useState<string | null>(null);
  const [scheduledSlotDate, setScheduledSlotDate] = useState<string | null>(
    null,
  );

  // Summary filters
  const [filterSubject, setFilterSubject] = useState<string>("All");
  const [filterTopic, setFilterTopic] = useState<string>("All");
  const [filterDateRange, setFilterDateRange] =
    useState<ExperimentDateRange>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const setupTopics = Array.from(
    new Set(
      reviewedDrills
        .filter((q) => setupSubject === "All" || q.subject === setupSubject)
        .map((q) => q.topic),
    ),
  ).sort();
  const effectiveSetupTopic =
    setupTopic !== "All" && !setupTopics.includes(setupTopic)
      ? "All"
      : setupTopic;

  const filterSubjects = Array.from(new Set(logs.map((l) => l.subject))).sort();
  const filterTopics = Array.from(
    new Set(
      logs
        .filter((l) => filterSubject === "All" || l.subject === filterSubject)
        .map((l) => l.topic),
    ),
  ).sort();
  const effectiveFilterTopic =
    filterTopic !== "All" && !filterTopics.includes(filterTopic)
      ? "All"
      : filterTopic;

  const summary = computeExperimentSummary(
    logs,
    {
      subject: filterSubject,
      topic: effectiveFilterTopic,
      dateRange: filterDateRange,
    },
    today,
  );

  const auditReport = auditExperimentData(
    logs,
    {
      subject: filterSubject,
      topic: effectiveFilterTopic,
      dateRange: filterDateRange,
    },
    today,
  );

  const collectionProgress = computeCollectionProgress(logs);

  const pendingLinkedTrials = logs.filter(
    (l) => l.attributionStatus === "linked" && l.followUpCorrect === null,
  );

  const pendingDelayedRetries = pendingLinkedTrials.filter(
    (l) => l.selectedActivity === "delayed-retry",
  );

  function stageNextTrial() {
    setTrialNotice(null);
    setScheduledSlotDate(null);
    if (pendingLinkedTrials.length > 0 && !activeTrial) {
      setTrialNotice(
        "You have a pending experiment trial from an earlier session. Resume or abandon it below before starting a new trial.",
      );
      return;
    }
    const preview = previewNextExperimentTrial(plan, {
      seed,
      subject: setupSubject,
      topic: effectiveSetupTopic,
      reviewOverrides,
    });
    if (!preview) {
      setTrialNotice(
        "All reviewed drill questions for this filter have already been used. Choose another topic or subject to avoid repeating follow-ups.",
      );
      return;
    }
    setStagedTrial(preview);
    if (!preview.sameTopic) {
      setTrialNotice(
        "Note: Fewer than 2 unused reviewed drills remained in that exact topic, so a same-subject reviewed pair was selected.",
      );
    }
  }

  function confirmStartTrial() {
    if (!stagedTrial) return;
    const experimentId = `exp-${stagedTrial.seed.replace(/[^A-Za-z0-9_-]/g, "-")}`.slice(
      0,
      80,
    );
    const interventionId = `expint-${uid()}`;
    const record = createExperimentRecord({
      id: uid(),
      experimentId,
      interventionId,
      seed: stagedTrial.seed,
      trialIndex: stagedTrial.trialIndex,
      subject: stagedTrial.followUpQuestion.subject,
      topic: stagedTrial.followUpQuestion.topic,
      selectedActivity: stagedTrial.selectedActivity,
      attributionStatus: "linked",
      baselineRecentAccuracy: stagedTrial.baselineRecentAccuracy,
      baselineAttemptCount: stagedTrial.baselineAttemptCount,
      sourceQuestionId: stagedTrial.sourceQuestion.id,
      followUpQuestionId: stagedTrial.followUpQuestion.id,
      isFreshFollowUp: true,
    });

    const nextLogs = commitExperimentTrial(logs, record);
    if (nextLogs !== logs) {
      save({
        ...plan,
        experimentLogs: nextLogs,
      });
    }
    setActiveTrial(record);
    setStagedTrial(null);
  }

  function scheduleTrialDelayedRetry(trial: ExperimentOutcomeRecord) {
    const preview = previewRevisionSchedule(plan, {
      topic: trial.topic,
      subject: trial.subject,
      today,
      interventionId: trial.interventionId,
      experimentId: trial.experimentId,
      sourceQuestionId: trial.sourceQuestionId,
    });
    if (!preview.canFit || !preview.slot) {
      setTrialNotice(
        "No active day with >= 15 free minutes found in the next 14 days.",
      );
      return;
    }
    save(applyRevisionBlock(plan, preview));
    setScheduledSlotDate(preview.targetDate);
  }

  function exportFiltered() {
    const json = buildFilteredExperimentExport(
      logs,
      {
        subject: filterSubject,
        topic: effectiveFilterTopic,
        dateRange: filterDateRange,
      },
      today,
    );
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gate-da-experiment-outcomes.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportAudited() {
    const json = buildAuditedExperimentExport(
      logs,
      {
        subject: filterSubject,
        topic: effectiveFilterTopic,
        dateRange: filterDateRange,
      },
      today,
    );
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gate-da-experiment-audit.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeSourceQ = activeTrial
    ? DRILL_BANK.find((q) => q.id === activeTrial.sourceQuestionId)
    : null;
  const activeNote = activeTrial
    ? TUTOR_NOTES.find((n) => n.drillQuestionId === activeTrial.sourceQuestionId)
    : null;

  return (
    <section
      className="mock-studio"
      aria-labelledby="experiment-mode-heading"
      style={{ marginTop: "1rem" }}
    >
      <header className="studio-head">
        <div>
          <span className="studio-badge">
            Optional Experiment · Balanced Seeded Assignment (Not Trained RL)
          </span>
          <h2 id="experiment-mode-heading">Revision Activity Experiment</h2>
          <p className="muted">{summary.policyNote}</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => setEnabled((v) => !v)}
          aria-expanded={enabled}
        >
          {enabled ? "Hide Experiment Controls" : "Enable Experiment Mode"}
        </button>
      </header>

      {enabled && (
        <div className="studio-card" style={{ marginBottom: "0.75rem" }}>
          <div className="studio-form-grid">
            <label>
              Experiment seed
              <input
                type="text"
                aria-label="Experiment seed"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="gate-da-exp-1"
              />
            </label>
            <label>
              Subject
              <select
                aria-label="Experiment subject"
                value={setupSubject}
                onChange={(e) => {
                  setSetupSubject(e.target.value);
                  setSetupTopic("All");
                }}
              >
                <option value="All">All reviewed subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Topic
              <select
                aria-label="Experiment topic"
                value={effectiveSetupTopic}
                onChange={(e) => setSetupTopic(e.target.value)}
              >
                <option value="All">All reviewed topics</option>
                {setupTopics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="studio-actions" style={{ marginTop: "0.65rem" }}>
            <button
              type="button"
              className="btn primary"
              onClick={stageNextTrial}
              disabled={Boolean(stagedTrial)}
            >
              Start next experiment trial
            </button>
          </div>

          {trialNotice && (
            <p className="muted" style={{ marginTop: "0.5rem" }}>
              {trialNotice}
            </p>
          )}

          {stagedTrial && (
            <div className="studio-card" style={{ marginTop: "0.75rem" }}>
              <div className="rec-item-top">
                <strong>
                  Trial Preview: {EXPERIMENT_ACTIVITY_LABELS[stagedTrial.selectedActivity]}
                </strong>
                <span className="pill">
                  {stagedTrial.followUpQuestion.subject} · {stagedTrial.followUpQuestion.topic}
                </span>
              </div>
              <p className="muted" style={{ marginTop: "0.35rem" }}>
                Optional practice only — does not affect official mock scores or
                preparation targets.
              </p>
              <ul className="blueprint-list" style={{ marginTop: "0.45rem" }}>
                <li>
                  <strong>Assigned activity:</strong>{" "}
                  {EXPERIMENT_ACTIVITY_LABELS[stagedTrial.selectedActivity]}
                </li>
                <li>
                  <strong>Subject &amp; topic:</strong>{" "}
                  {stagedTrial.followUpQuestion.subject} —{" "}
                  {stagedTrial.followUpQuestion.topic}
                </li>
                <li>
                  <strong>Source question (<code>{stagedTrial.sourceQuestion.id}</code>):</strong>{" "}
                  {stagedTrial.sourceQuestion.prompt}
                </li>
                <li>
                  <strong>Follow-up question (<code>{stagedTrial.followUpQuestion.id}</code>):</strong>{" "}
                  {stagedTrial.followUpQuestion.prompt}
                </li>
              </ul>
              <div className="studio-actions" style={{ marginTop: "0.6rem" }}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={confirmStartTrial}
                >
                  Confirm &amp; Begin Trial
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setStagedTrial(null)}
                >
                  Cancel Preview
                </button>
              </div>
            </div>
          )}

          {!activeTrial && pendingLinkedTrials.length > 0 && (
            <div className="studio-card" style={{ marginTop: "0.75rem" }}>
              <h4>Pending Experiment Trial (Reload Recovery)</h4>
              <p className="muted" style={{ marginBottom: "0.5rem" }}>
                Resuming after a reload preserves correctness and intervention
                attribution, while marking response time unavailable.
              </p>
              <div
                className="q-meta"
                style={{
                  flexDirection: "column",
                  alignItems: "stretch",
                  gap: "0.45rem",
                }}
              >
                {pendingLinkedTrials.map((p) => (
                  <div
                    key={p.interventionId}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <span>
                      <strong>{EXPERIMENT_ACTIVITY_LABELS[p.selectedActivity]}</strong>{" "}
                      · {p.subject} — {p.topic} (<code>{p.followUpQuestionId}</code>)
                    </span>
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() =>
                          onLaunchFollowUp({
                            topic: p.topic,
                            subject: p.subject,
                            sourceQuestionId: p.sourceQuestionId,
                            followUpQuestionId: p.followUpQuestionId,
                            interventionId: p.interventionId,
                            experimentId: p.experimentId,
                            reliableTiming: false,
                          })
                        }
                      >
                        Resume Follow-up (Timing Unavailable)
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          save({
                            ...plan,
                            experimentLogs: abandonExperimentTrial(
                              logs,
                              p.interventionId,
                            ),
                          })
                        }
                      >
                        Abandon Trial
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTrial && activeSourceQ && (
            <div className="studio-card" style={{ marginTop: "0.75rem" }}>
              <div className="rec-item-top">
                <strong>
                  Assigned Activity:{" "}
                  {EXPERIMENT_ACTIVITY_LABELS[activeTrial.selectedActivity]}
                </strong>
                <span className="pill">
                  Trial #{activeTrial.trialIndex + 1} · {activeTrial.topic}
                </span>
              </div>
              <p className="muted">
                Experiment ID: <code>{activeTrial.experimentId}</code> ·
                Intervention ID: <code>{activeTrial.interventionId}</code> ·
                Follow-up: <code>{activeTrial.followUpQuestionId}</code> (fresh)
              </p>

              {activeTrial.selectedActivity === "worked-example" &&
                activeNote && (
                  <div style={{ marginTop: "0.5rem" }}>
                    <p>
                      <strong>Concept ({activeNote.title}):</strong>{" "}
                      {activeNote.conceptNote}
                    </p>
                    <p>
                      <strong>Worked solution:</strong>{" "}
                      {activeNote.workedSolution}
                    </p>
                    <p className="muted">
                      Source: {activeNote.sourceMeta.title} (
                      {activeNote.sourceMeta.section})
                    </p>
                  </div>
                )}

              {activeTrial.selectedActivity === "easier-drill" && (
                <div style={{ marginTop: "0.5rem" }}>
                  <p>
                    <strong>Warm-up drill:</strong> {activeSourceQ.prompt}
                  </p>
                  <p className="muted">
                    <strong>Verified solution:</strong>{" "}
                    {activeSourceQ.explanation}
                  </p>
                </div>
              )}

              {activeTrial.selectedActivity === "delayed-retry" && (
                <div style={{ marginTop: "0.5rem" }}>
                  <p className="muted">
                    Schedule this delayed retry into your study plan so its
                    intervention ID persists across reloads, or run the fresh
                    follow-up when ready.
                  </p>
                  <div className="studio-actions">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => scheduleTrialDelayedRetry(activeTrial)}
                    >
                      {scheduledSlotDate
                        ? `Scheduled for ${scheduledSlotDate}`
                        : "Schedule Delayed Retry"}
                    </button>
                  </div>
                </div>
              )}

              <div className="studio-actions" style={{ marginTop: "0.65rem" }}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    onLaunchFollowUp({
                      topic: activeTrial.topic,
                      subject: activeTrial.subject,
                      sourceQuestionId: activeTrial.sourceQuestionId,
                      followUpQuestionId: activeTrial.followUpQuestionId,
                      interventionId: activeTrial.interventionId,
                      experimentId: activeTrial.experimentId,
                    })
                  }
                >
                  Start Fresh Follow-up Question
                </button>
              </div>
            </div>
          )}

          {pendingDelayedRetries.length > 0 && (
            <div className="studio-card" style={{ marginTop: "0.75rem" }}>
              <h4>Pending Experiment Delayed Retries</h4>
              <div
                className="q-meta"
                style={{
                  flexDirection: "column",
                  alignItems: "stretch",
                  gap: "0.45rem",
                  marginTop: "0.4rem",
                }}
              >
                {pendingDelayedRetries.map((r) => (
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
                      <strong>{r.topic}</strong> ({r.subject}) ·{" "}
                      <code>{r.followUpQuestionId}</code>
                    </span>
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        onLaunchFollowUp({
                          topic: r.topic,
                          subject: r.subject,
                          sourceQuestionId: r.sourceQuestionId,
                          followUpQuestionId: r.followUpQuestionId,
                          interventionId: r.interventionId,
                          experimentId: r.experimentId,
                          reliableTiming:
                            activeTrial?.interventionId === r.interventionId,
                        })
                      }
                    >
                      Start Scheduled Experiment Follow-up
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="studio-card" style={{ marginBottom: "0.75rem" }}>
        <div className="rec-item-top">
          <h3>Collection Progress</h3>
          <span className="pill">
            Shared topics: {collectionProgress.sharedTopicsCount}
          </span>
        </div>
        <p className="muted" style={{ marginBottom: "0.5rem" }}>
          {collectionProgress.progressMessage}
        </p>
        <ul className="blueprint-list" style={{ marginBottom: "0.5rem" }}>
          {collectionProgress.byActivity.map((a) => (
            <li key={a.activity}>
              <strong>{a.label}:</strong> {a.completed} / {a.target} completed ·{" "}
              {a.pending} pending · {a.excluded} excluded
            </li>
          ))}
        </ul>
        {collectionProgress.byTopic.length > 0 && (
          <ul className="blueprint-list">
            {collectionProgress.byTopic.map((t) => (
              <li key={t.topic}>
                <strong>{t.topic}</strong> ({t.subject})
                {t.isSharedAcrossActivities ? " · Shared topic" : ""}: WE{" "}
                {t.completedByActivity["worked-example"]}, ED{" "}
                {t.completedByActivity["easier-drill"]}, DR{" "}
                {t.completedByActivity["delayed-retry"]} · {t.pendingCount}{" "}
                pending · {t.excludedCount} excluded
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="studio-card" style={{ marginBottom: "0.75rem" }}>
        <div className="rec-item-top">
          <h3>Experiment Summary (Observational &amp; Descriptive)</h3>
          <span className="pill">{summary.totalFilteredRecords} trials</span>
        </div>

        <div
          className="studio-form-grid"
          style={{ marginTop: "0.5rem" }}
          role="group"
          aria-label="Filter experiment outcomes"
        >
          <label>
            Subject
            <select
              aria-label="Filter experiment by subject"
              value={filterSubject}
              onChange={(e) => {
                setFilterSubject(e.target.value);
                setFilterTopic("All");
              }}
            >
              <option value="All">All subjects</option>
              {filterSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            Topic
            <select
              aria-label="Filter experiment by topic"
              value={effectiveFilterTopic}
              onChange={(e) => setFilterTopic(e.target.value)}
            >
              <option value="All">All topics</option>
              {filterTopics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date range
            <select
              aria-label="Filter experiment by date range"
              value={filterDateRange}
              onChange={(e) =>
                setFilterDateRange(e.target.value as ExperimentDateRange)
              }
            >
              <option value="all">All time</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </label>
        </div>

        <div className="q-meta" style={{ marginTop: "0.6rem" }}>
          <span className="pill">
            Missing / pending outcomes: {summary.pendingCount}
          </span>
          <span className="pill">
            Unlinked / non-fresh excluded: {summary.unlinkedOrNonFreshCount}
          </span>
          <span className="pill">
            Balanced for descriptive comparison:{" "}
            {summary.isBalancedForDescriptiveComparison ? "Yes" : "No"} (min{" "}
            {MIN_EXPERIMENT_OUTCOMES_PER_GROUP} / group + shared topic)
          </span>
        </div>

        <p className="muted" style={{ marginTop: "0.5rem" }}>
          {summary.comparisonMessage}
        </p>

        <div className="studio-actions" style={{ marginTop: "0.6rem" }}>
          <button
            type="button"
            className="btn"
            onClick={exportFiltered}
            disabled={summary.totalFilteredRecords === 0}
          >
            Export Filtered Experiment Data (JSON)
          </button>
          <button
            type="button"
            className="btn"
            onClick={exportAudited}
            disabled={summary.totalFilteredRecords === 0}
          >
            Export Audited Dataset (JSON)
          </button>
          {!confirmClear ? (
            <button
              type="button"
              className="btn"
              onClick={() => setConfirmClear(true)}
              disabled={logs.length === 0}
            >
              Clear Experiment Data
            </button>
          ) : (
            <div
              role="alertdialog"
              aria-label="Confirm clearing experiment data"
              style={{
                display: "flex",
                gap: "0.5rem",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <span className="muted">
                Clear all {logs.length} local experiment record(s)? Official
                mock scores and targets stay intact.
              </span>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  save({ ...plan, experimentLogs: [] });
                  setActiveTrial(null);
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

      {summary.totalFilteredRecords > 0 && (
        <div className="studio-grid">
          {summary.activities.map((act) => (
            <div key={act.activity} className="studio-card">
              <div className="rec-item-top">
                <h3>{act.label}</h3>
                <span className="pill">
                  {act.hasEnoughData
                    ? `Sample ready (n = ${act.completedFreshCount})`
                    : "Not enough data yet"}
                </span>
              </div>
              <ul className="blueprint-list">
                <li>
                  <strong>Assigned trials:</strong> {act.assignedCount}
                </li>
                <li>
                  <strong>Completed fresh follow-ups:</strong>{" "}
                  {act.completedFreshCount}
                </li>
                <li>
                  <strong>Correctness rate:</strong>{" "}
                  {act.correctnessRate !== null
                    ? `${act.correctnessRate}% (n = ${act.completedFreshCount})`
                    : `— (n = ${act.completedFreshCount})`}
                </li>
                <li>
                  <strong>Average response time:</strong>{" "}
                  {act.averageResponseTimeSeconds !== null
                    ? `${act.averageResponseTimeSeconds}s (n = ${act.responseTimeCount})`
                    : act.completedFreshCount > 0
                      ? `Unavailable (n = ${act.responseTimeCount})`
                      : `— (n = ${act.responseTimeCount})`}
                </li>
                <li>
                  <strong>Subjects:</strong>{" "}
                  {act.subjects.length > 0 ? act.subjects.join(", ") : "None"}
                </li>
                <li>
                  <strong>Topics:</strong>{" "}
                  {act.topics.length > 0 ? act.topics.join(", ") : "None"}
                </li>
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="studio-card" style={{ marginTop: "0.75rem" }}>
        <div className="rec-item-top">
          <h3>Experiment Data Quality Audit</h3>
          <span className="pill">
            Valid: {auditReport.validRecordsCount} · Excluded:{" "}
            {auditReport.excludedRecordsCount}
          </span>
        </div>
        <p className="muted" style={{ marginBottom: "0.5rem" }}>
          {auditReport.observationalDisclaimer}
        </p>

        <div className="q-meta" style={{ marginBottom: "0.6rem" }}>
          <span className="pill">
            Blocks balanced: {auditReport.balancedBlocksCount} /{" "}
            {auditReport.blocks.length}
          </span>
          <span className="pill">
            Linked: {auditReport.linkedCount} · Unlinked:{" "}
            {auditReport.unlinkedCount} · Legacy: {auditReport.legacyCount}
          </span>
          <span className="pill">
            Resolved: {auditReport.resolvedCount} · Pending:{" "}
            {auditReport.pendingCount}
          </span>
          <span className="pill">
            Unique fresh: {auditReport.uniqueFreshCount} · Duplicate/non-fresh:{" "}
            {auditReport.duplicateOrNonFreshCount}
          </span>
          <span className="pill">
            Missing timing: {auditReport.missingResponseTimeCount} · Invalid
            timing: {auditReport.invalidResponseTimeCount} · Invalid timestamps:{" "}
            {auditReport.invalidTimestampCount}
          </span>
        </div>

        <p className="muted" style={{ marginBottom: "0.5rem" }}>
          {auditReport.comparisonMessage}
        </p>

        {auditReport.totalRecords > 0 && (
          <ul className="blueprint-list" style={{ marginBottom: "0.5rem" }}>
            {auditReport.activities.map((a) => (
              <li key={a.activity}>
                <strong>{a.label}:</strong> valid n = {a.validCount} ·
                correctness{" "}
                {a.correctnessRate !== null ? `${a.correctnessRate}%` : "—"} (
                {a.wilsonCi95
                  ? `95% Wilson CI ${a.wilsonCi95.low}%–${a.wilsonCi95.high}%`
                  : "Exploratory (n < 10; CI omitted)"}
                ) · response time{" "}
                {a.averageResponseTimeSeconds !== null
                  ? `mean ${a.averageResponseTimeSeconds}s, median ${a.medianResponseTimeSeconds}s (n = ${a.responseTimeCount})`
                  : `Unavailable (n = ${a.responseTimeCount})`}
              </li>
            ))}
          </ul>
        )}

        {auditReport.excludedRecords.length > 0 && (
          <div style={{ marginTop: "0.5rem" }}>
            <strong>Excluded records ({auditReport.excludedRecords.length}):</strong>
            <ul className="blueprint-list">
              {auditReport.excludedRecords.slice(0, 5).map((ex) => (
                <li key={ex.id}>
                  <code>{ex.id}</code> ({ex.selectedActivity}): {ex.explanation}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

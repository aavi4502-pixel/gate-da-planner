import { useState } from "react";
import { type Plan } from "./planner";
import {
  buildFilteredOutcomesExport,
  computeLearningOutcomes,
  type LearningOutcomeDateRange,
  MIN_FRESH_OUTCOMES_FOR_COMPARISON,
} from "./learningOutcomes";

export function LearningOutcomes({
  plan,
  today,
  save,
}: {
  plan: Plan;
  today: string;
  save: (next: Plan) => void;
}) {
  const logs = plan.banditLogs ?? [];
  const [subject, setSubject] = useState<string>("All");
  const [topic, setTopic] = useState<string>("All");
  const [dateRange, setDateRange] = useState<LearningOutcomeDateRange>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const subjects = Array.from(new Set(logs.map((l) => l.subject))).sort();
  const topics = Array.from(
    new Set(
      logs
        .filter((l) => subject === "All" || l.subject === subject)
        .map((l) => l.topic),
    ),
  ).sort();

  const effectiveTopic =
    topic !== "All" && !topics.includes(topic) ? "All" : topic;

  const summary = computeLearningOutcomes(
    logs,
    { subject, topic: effectiveTopic, dateRange },
    today,
  );

  function exportFiltered() {
    const json = buildFilteredOutcomesExport(
      logs,
      { subject, topic: effectiveTopic, dateRange },
      today,
    );
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gate-da-learning-outcomes.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section
      className="mock-studio"
      aria-labelledby="learning-outcomes-heading"
      style={{ marginTop: "1rem" }}
    >
      <header className="studio-head">
        <div>
          <span className="studio-badge">{summary.policyLabel}</span>
          <h2 id="learning-outcomes-heading">Learning Outcomes</h2>
          <p className="muted">
            Local outcome summary from recorded practice activities under the{" "}
            <strong>baseline rule-based policy</strong> (<code>baseline-rule</code>
            ). This is not trained RL and does not claim a learned strategy.
            Records stay in browser storage and JSON backups without names,
            emails, or full answer text.
          </p>
        </div>
      </header>

      <div className="studio-card" style={{ marginBottom: "0.75rem" }}>
        <div
          className="studio-form-grid"
          role="group"
          aria-label="Filter learning outcomes"
        >
          <label>
            Subject
            <select
              aria-label="Filter outcomes by subject"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setTopic("All");
              }}
            >
              <option value="All">All subjects</option>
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
              aria-label="Filter outcomes by topic"
              value={effectiveTopic}
              onChange={(e) => setTopic(e.target.value)}
            >
              <option value="All">All topics</option>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label>
            Date range
            <select
              aria-label="Filter outcomes by date range"
              value={dateRange}
              onChange={(e) =>
                setDateRange(e.target.value as LearningOutcomeDateRange)
              }
            >
              <option value="all">All time</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </label>
        </div>

        <div className="q-meta" style={{ marginTop: "0.65rem" }}>
          <span className="pill">
            Recorded attempts: {summary.totalRecords}
          </span>
          <span className="pill">
            Linked interventions: {summary.linkedRecordsCount}
          </span>
          <span className="pill">
            Legacy / unlinked (excluded): {summary.unlinkedOrLegacyCount}
          </span>
          <span className="pill">
            Linked fresh follow-ups: {summary.totalFreshFollowUps} (resolved{" "}
            {summary.totalResolvedFreshFollowUps})
          </span>
          {summary.totalRepeatedFollowUps > 0 && (
            <span className="pill">
              Repeated follow-ups excluded: {summary.totalRepeatedFollowUps}
            </span>
          )}
          <span className="pill">
            Comparison threshold: {MIN_FRESH_OUTCOMES_FOR_COMPARISON} linked
            fresh follow-ups / activity
          </span>
        </div>

        {summary.unlinkedOrLegacyCount > 0 && (
          <p className="muted" style={{ marginTop: "0.45rem" }}>
            {summary.legacyRecordsCount} legacy and{" "}
            {summary.unlinkedRecordsCount} unlinked record(s) are preserved in
            local storage without backfilling and excluded from per-activity
            comparisons.
          </p>
        )}

        <p className="muted" style={{ marginTop: "0.55rem" }}>
          {summary.comparisonMessage}
        </p>

        <div className="studio-actions" style={{ marginTop: "0.65rem" }}>
          <button
            type="button"
            className="btn"
            onClick={exportFiltered}
            disabled={summary.totalRecords === 0}
          >
            Export Filtered Outcomes (JSON)
          </button>
          {!confirmClear ? (
            <button
              type="button"
              className="btn"
              onClick={() => setConfirmClear(true)}
              disabled={logs.length === 0}
            >
              Clear Learning Outcomes
            </button>
          ) : (
            <div
              role="alertdialog"
              aria-label="Confirm clearing learning outcomes"
              style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}
            >
              <span className="muted">
                Clear all {logs.length} local outcome record(s)? Official mock
                scores stay intact.
              </span>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  save({ ...plan, banditLogs: [] });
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

      {summary.totalRecords === 0 ? (
        <div className="studio-card">
          <p className="muted">
            No learning outcome records match the current filter. Complete a
            practice drill and use &ldquo;Explain my mistake&rdquo;, &ldquo;Try
            Fresh Drill Question&rdquo;, or &ldquo;Schedule Revision&rdquo; to
            log baseline outcomes locally.
          </p>
        </div>
      ) : (
        <div className="studio-grid">
          {summary.activities.map((act) => (
            <div key={act.action} className="studio-card">
              <div className="rec-item-top">
                <h3>{act.label}</h3>
                <span className="pill">
                  {act.hasEnoughData
                    ? `Eligible (n = ${act.resolvedFreshFollowUpCount})`
                    : "Not enough data yet"}
                </span>
              </div>
              <ul className="blueprint-list">
                <li>
                  <strong>Recorded attempts:</strong> {act.recordedAttempts}
                </li>
                <li>
                  <strong>Fresh follow-up questions:</strong>{" "}
                  {act.freshFollowUpCount} (resolved n ={" "}
                  {act.resolvedFreshFollowUpCount}
                  {act.repeatedFollowUpCount > 0
                    ? `; repeated excluded: ${act.repeatedFollowUpCount}`
                    : ""}
                  )
                </li>
                <li>
                  <strong>Fresh follow-up correctness rate:</strong>{" "}
                  {act.freshFollowUpCorrectnessRate !== null
                    ? `${act.freshFollowUpCorrectnessRate}% (n = ${act.resolvedFreshFollowUpCount})`
                    : `— (n = ${act.resolvedFreshFollowUpCount})`}
                  {!act.hasEnoughData && " — Not enough data yet"}
                </li>
                <li>
                  <strong>Average reward:</strong>{" "}
                  {act.averageReward !== null
                    ? `${act.averageReward.toFixed(2)} (n = ${act.rewardSampleCount})`
                    : `— (n = ${act.rewardSampleCount})`}
                </li>
                <li>
                  <strong>Subjects covered:</strong>{" "}
                  {act.subjects.length > 0 ? act.subjects.join(", ") : "None"}
                </li>
                <li>
                  <strong>Topics covered:</strong>{" "}
                  {act.topics.length > 0 ? act.topics.join(", ") : "None"}
                </li>
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

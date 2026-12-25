import { useMemo, useState } from "react";
import {
  CalendarCheck,
  Check,
  Download,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { type Plan } from "./planner";
import { addDays } from "./studyRecommendations";
import { applyWeeklyPlanToSchedule } from "./weeklyAdaptivePlanner";
import {
  buildRecoveryPlan,
  generateWeeklyProgressReview,
  type ReviewPeriodKind,
} from "./weeklyProgressReview";

export function WeeklyProgressReviewView({
  plan,
  today,
  save,
  onStartRevision,
}: {
  plan: Plan;
  today: string;
  save: (next: Plan) => void;
  onStartRevision: (topic: string | null) => void;
}) {
  const [period, setPeriod] = useState<ReviewPeriodKind>("this-week");
  const [customStart, setCustomStart] = useState<string>(addDays(today, -6));
  const [appliedRecovery, setAppliedRecovery] = useState(false);

  const review = useMemo(
    () =>
      generateWeeklyProgressReview(plan, today, {
        period,
        customStart,
      }),
    [plan, today, period, customStart],
  );

  function exportJson() {
    const blob = new Blob([JSON.stringify(review, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `weekly-review-${review.startDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openAdaptivePlanner() {
    const el = document.getElementById("weekly-adaptive-heading");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section
      className="weekly-review studio-card"
      aria-labelledby="weekly-review-heading"
    >
      <header className="analytics-head">
        <div>
          <h3 id="weekly-review-heading">
            <CalendarCheck size={18} /> Weekly Progress Review (
            {review.startDate} to {review.endDate})
          </h3>
          <p className="muted">
            Compare your adaptive plan against actual study sessions, PYQs, and
            mock scores.
          </p>
        </div>
        <div className="analytics-filters">
          <label>
            <span>Period</span>
            <select
              aria-label="Select review period"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as ReviewPeriodKind);
                setAppliedRecovery(false);
              }}
            >
              <option value="this-week">This week</option>
              <option value="previous-week">Previous week</option>
              <option value="custom">Custom 7-day period</option>
            </select>
          </label>
          {period === "custom" && (
            <label>
              <span>Start date</span>
              <input
                type="date"
                aria-label="Custom 7-day start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
            </label>
          )}
        </div>
      </header>

      <div className={`trend-banner review-${review.status}`} role="status">
        <strong>Status:</strong> <span>{review.statusMessage}</span>
      </div>

      <div className="result-stats">
        <div className="stat-box">
          <span>Minutes (Completed / Planned)</span>
          <strong>
            {review.completedMinutes} / {review.plannedMinutes} (
            {review.completionPct}%)
          </strong>
        </div>
        <div className="stat-box">
          <span>Sessions (Done / Planned)</span>
          <strong>
            {review.completedSessions} / {review.plannedSessions} (Missed:{" "}
            {review.missedSessions})
          </strong>
        </div>
        <div className="stat-box">
          <span>Topics (Done / Remaining)</span>
          <strong>
            {review.completedTopics.length} / {review.remainingTopics.length}{" "}
            (Planned: {review.plannedTopics.length})
          </strong>
          <small>
            vs prev week:{" "}
            {review.topicCompletionChangeFromPrevWeek >= 0
              ? `+${review.topicCompletionChangeFromPrevWeek}`
              : review.topicCompletionChangeFromPrevWeek}
          </small>
        </div>
        <div className="stat-box">
          <span>PYQ Accuracy</span>
          <strong>
            {review.pyqAccuracy !== null ? `${review.pyqAccuracy}%` : "—"} (
            {review.pyqAttempts} Qs)
          </strong>
          <small>
            vs prev week:{" "}
            {review.pyqAccuracyChangeFromPrevWeek === null
              ? "—"
              : review.pyqAccuracyChangeFromPrevWeek > 0
                ? `+${review.pyqAccuracyChangeFromPrevWeek}%`
                : `${review.pyqAccuracyChangeFromPrevWeek}%`}
          </small>
        </div>
        <div className="stat-box">
          <span>Mocks Completed</span>
          <strong>{review.mocksCompleted}</strong>
          <small>
            Latest:{" "}
            {review.latestMockScore !== null ? review.latestMockScore : "—"} ·
            Best: {review.bestMockScore !== null ? review.bestMockScore : "—"}
          </small>
        </div>
        <div className="stat-box">
          <span>Avg Mock Score</span>
          <strong>
            {review.averageMockScore !== null
              ? `${review.averageMockScore} / 100`
              : "—"}
          </strong>
          <small>
            vs prev week:{" "}
            {review.scoreChangeFromPrevWeek === null
              ? "—"
              : review.scoreChangeFromPrevWeek > 0
                ? `+${review.scoreChangeFromPrevWeek}`
                : `${review.scoreChangeFromPrevWeek}`}
          </small>
        </div>
        <div className="stat-box">
          <span>Rest Days Used</span>
          <strong>{review.restDaysUsed}</strong>
        </div>
      </div>

      {review.recommendations.length > 0 && (
        <div className="review-recs">
          <h4>Recommendations</h4>
          <ul className="weekly-items">
            {review.recommendations.map((rec, idx) => (
              <li key={idx}>{rec}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="studio-actions">
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            const recovery = buildRecoveryPlan(plan, review, today);
            save(applyWeeklyPlanToSchedule(plan, recovery));
            setAppliedRecovery(true);
          }}
        >
          {appliedRecovery ? (
            <>
              <Check size={15} /> Recovery Plan Applied
            </>
          ) : (
            <>
              <RefreshCw size={15} /> Apply Recovery Plan to Next Week
            </>
          )}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => onStartRevision(review.weakestMockTopic)}
        >
          <Sparkles size={15} /> Generate Weak-Topic Revision Mock
        </button>
        <button
          type="button"
          className="btn"
          onClick={openAdaptivePlanner}
        >
          Open Weekly Adaptive Planner
        </button>
        <button type="button" className="btn" onClick={exportJson}>
          <Download size={15} /> Export Weekly Review (JSON)
        </button>
      </div>
    </section>
  );
}

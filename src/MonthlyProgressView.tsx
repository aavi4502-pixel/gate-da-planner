import { useMemo, useState } from "react";
import { Calendar, Download, TrendingUp } from "lucide-react";
import { type Plan } from "./planner";
import {
  computeMonthlyProgress,
  type MonthlyPeriodKind,
} from "./monthlyProgress";

export function MonthlyProgressView({
  plan,
  today,
}: {
  plan: Plan;
  today: string;
}) {
  const [period, setPeriod] = useState<MonthlyPeriodKind>("last-30d");

  const summary = useMemo(
    () => computeMonthlyProgress(plan, today, period),
    [plan, today, period],
  );

  const trendPoints = useMemo(() => {
    const pts = summary.scoreSeries;
    if (pts.length === 0) return "";
    const w = 320;
    const h = 100;
    const pad = 12;
    return pts
      .map((p, idx) => {
        const x =
          pts.length === 1
            ? w / 2
            : pad + (idx / (pts.length - 1)) * (w - pad * 2);
        const clamped = Math.max(0, Math.min(100, p.score));
        const y = h - pad - (clamped / 100) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [summary.scoreSeries]);

  function exportJson() {
    const blob = new Blob([JSON.stringify(summary, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `monthly-progress-${summary.endDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section
      className="monthly-progress studio-card"
      aria-labelledby="monthly-progress-heading"
    >
      <header className="analytics-head">
        <div>
          <h3 id="monthly-progress-heading">
            <Calendar size={18} /> Monthly Progress Dashboard (
            {summary.startDate} to {summary.endDate})
          </h3>
          <p className="muted">
            Long-term score growth, syllabus completion, and weekly consistency.
          </p>
        </div>
        <div className="analytics-filters">
          <label>
            <span>Window</span>
            <select
              aria-label="Select monthly window"
              value={period}
              onChange={(e) => setPeriod(e.target.value as MonthlyPeriodKind)}
            >
              <option value="last-30d">Last 30 days</option>
              <option value="prev-30d">Previous 30 days</option>
              <option value="calendar-month">This calendar month</option>
            </select>
          </label>
        </div>
      </header>

      <div className="result-stats">
        <div className="stat-box">
          <span>Monthly Avg / Best Score</span>
          <strong>
            {summary.monthlyAverageScore !== null
              ? `${summary.monthlyAverageScore} / ${summary.monthlyBestScore}`
              : "—"}
          </strong>
          <small>{summary.mocksCompleted} mocks completed</small>
        </div>
        <div className="stat-box">
          <span>Score Growth</span>
          <strong>
            {summary.scoreGrowth === null
              ? "—"
              : summary.scoreGrowth > 0
                ? `+${summary.scoreGrowth} pts`
                : `${summary.scoreGrowth} pts`}
          </strong>
          <small>First to latest in window</small>
        </div>
        <div className="stat-box">
          <span>Syllabus Completion (Cumulative)</span>
          <strong>
            {summary.syllabusPct}% ({summary.syllabusCompleted}/
            {summary.syllabusTotal})
          </strong>
          <small>Overall progress (topic dates not stored)</small>
        </div>
        <div className="stat-box">
          <span>PYQ Attempts &amp; Accuracy</span>
          <strong>
            {summary.pyqAccuracy !== null ? `${summary.pyqAccuracy}%` : "—"} (
            {summary.pyqAttempts} Qs)
          </strong>
        </div>
        <div className="stat-box">
          <span>Study Hours &amp; Consistency</span>
          <strong>
            {summary.studyHoursLabel} ({summary.consistencyPct}%)
          </strong>
          <small>{summary.activeStudyDays} active days</small>
        </div>
        <div className="stat-box">
          <span>Phase Progress ({summary.phase})</span>
          <strong>{summary.phaseProgressPct}%</strong>
          <small>{summary.daysRemaining}d to exam</small>
        </div>
      </div>

      <div className="analytics-grid">
        <div className="studio-card">
          <h4>
            <TrendingUp size={15} /> Long-Term Score Growth
          </h4>
          {summary.scoreSeries.length === 0 ? (
            <p className="muted">No mocks completed in this 30-day window.</p>
          ) : (
            <svg
              className="trend-svg"
              viewBox="0 0 320 100"
              role="img"
              aria-label={`Monthly score growth across ${summary.scoreSeries.length} mocks`}
            >
              <line
                x1="12"
                y1="50"
                x2="308"
                y2="50"
                stroke="currentColor"
                strokeOpacity="0.15"
                strokeDasharray="3 3"
              />
              {summary.scoreSeries.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--accent, #3b82f6)"
                  strokeWidth="2.5"
                  points={trendPoints}
                />
              )}
              {summary.scoreSeries.map((pt, idx) => {
                const x =
                  summary.scoreSeries.length === 1
                    ? 160
                    : 12 + (idx / (summary.scoreSeries.length - 1)) * 296;
                const clamped = Math.max(0, Math.min(100, pt.score));
                const y = 88 - (clamped / 100) * 76;
                return (
                  <circle
                    key={`${pt.date}-${idx}`}
                    cx={x}
                    cy={y}
                    r="4"
                    fill="var(--accent, #3b82f6)"
                  >
                    <title>
                      {pt.date}: {pt.score}/100
                    </title>
                  </circle>
                );
              })}
            </svg>
          )}
        </div>

        <div className="studio-card">
          <h4>Weekly Consistency</h4>
          <div
            className="analytics-bars"
            role="img"
            aria-label="Weekly consistency breakdown"
          >
            {summary.weeklyBuckets.map((w) => (
              <div key={w.label} className="bar-row">
                <span className="topic-name">
                  {w.label} ({w.activeDays}d)
                </span>
                <div className="bar-track">
                  <div
                    className="bar-fill da-fill"
                    style={{
                      width: `${Math.min(100, Math.round((w.activeDays / 7) * 100))}%`,
                    }}
                  />
                </div>
                <small>
                  {Math.floor(w.completedMinutes / 60)}h{" "}
                  {w.completedMinutes % 60}m
                </small>
              </div>
            ))}
          </div>
        </div>
      </div>

      {summary.repeatedWeakTopics.length > 0 && (
        <div className="weak-list">
          <h4>Repeated Weak Topics (&lt;75%)</h4>
          {summary.repeatedWeakTopics.map((t) => (
            <div key={t.topic} className="topic-row">
              <span>
                {t.topic} ({t.attempts} attempts)
              </span>
              <strong>{t.accuracy}%</strong>
            </div>
          ))}
        </div>
      )}

      <div className="review-recs">
        <h4>Monthly Recommendations</h4>
        <ul className="weekly-items">
          {summary.recommendations.map((rec, idx) => (
            <li key={idx}>{rec}</li>
          ))}
        </ul>
      </div>

      <div className="studio-actions">
        <button type="button" className="btn" onClick={exportJson}>
          <Download size={15} /> Export Monthly Report (JSON)
        </button>
      </div>
    </section>
  );
}

import { useMemo, useState } from "react";
import { BarChart3, Sparkles, TrendingUp } from "lucide-react";
import { type Plan } from "./planner";
import {
  classifyAttempt,
  computeAnalyticsSummary,
  computeFullPaperComparison,
  computeSectionComparison,
  computeTopicAnalytics,
  filterAttempts,
  type ModeFilter,
  type TimeRangeFilter,
} from "./mockAnalytics";

export function MockAnalytics({
  plan,
  today,
  onGenerateRevision,
}: {
  plan: Plan;
  today: string;
  onGenerateRevision: (topic: string) => void;
}) {
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [rangeFilter, setRangeFilter] = useState<TimeRangeFilter>("all");

  const allAttempts = plan.mockStudioAttempts ?? [];
  const filtered = useMemo(
    () =>
      filterAttempts(allAttempts, {
        modeFilter,
        rangeFilter,
        today,
      }),
    [allAttempts, modeFilter, rangeFilter, today],
  );

  const summary = useMemo(
    () => computeAnalyticsSummary(filtered, plan.goal, plan.stretch),
    [filtered, plan.goal, plan.stretch],
  );
  const sections = useMemo(
    () => computeSectionComparison(filtered),
    [filtered],
  );
  const topics = useMemo(
    () => computeTopicAnalytics(filtered),
    [filtered],
  );
  const paperComparison = useMemo(
    () => computeFullPaperComparison(filtered, plan.goal, plan.stretch),
    [filtered, plan.goal, plan.stretch],
  );

  const trendPoints = useMemo(() => {
    if (filtered.length === 0) return "";
    const w = 320;
    const h = 110;
    const pad = 12;
    return filtered
      .map((a, idx) => {
        const x =
          filtered.length === 1
            ? w / 2
            : pad + (idx / (filtered.length - 1)) * (w - pad * 2);
        const clamped = Math.max(0, Math.min(100, a.projectedScore));
        const y = h - pad - (clamped / 100) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [filtered]);

  return (
    <section className="mock-analytics" aria-labelledby="mock-analytics-heading">
      <header className="analytics-head">
        <div>
          <h3 id="mock-analytics-heading">
            <BarChart3 size={18} /> Mock Analytics
          </h3>
          <p className="muted">
            Longitudinal Mock Studio performance across attempts.
          </p>
        </div>
        <div className="analytics-filters">
          <label>
            <span>Mock type</span>
            <select
              aria-label="Filter by mock type"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as ModeFilter)}
            >
              <option value="all">All mocks</option>
              <option value="full">Full 65-question mocks</option>
              <option value="practice">Practice mocks</option>
            </select>
          </label>
          <label>
            <span>Time range</span>
            <select
              aria-label="Filter by time range"
              value={rangeFilter}
              onChange={(e) => setRangeFilter(e.target.value as TimeRangeFilter)}
            >
              <option value="all">All time</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </label>
        </div>
      </header>

      {filtered.length === 0 ? (
        <div className="studio-card analytics-empty">
          <p>
            {allAttempts.length === 0
              ? "No Mock Studio attempts completed yet. Finish a mock above to unlock trend charts, section comparisons, and weak-topic recommendations."
              : "No Mock Studio attempts match the selected filters."}
          </p>
        </div>
      ) : (
        <>
          <div className="result-stats">
            <div className="stat-box">
              <span>Mocks Completed</span>
              <strong>{summary.count}</strong>
            </div>
            <div className="stat-box">
              <span>Latest Projected</span>
              <strong>{summary.latestScore} / 100</strong>
            </div>
            <div className="stat-box">
              <span>Average Projected</span>
              <strong>{summary.averageScore} / 100</strong>
            </div>
            <div className="stat-box">
              <span>Best Projected</span>
              <strong>{summary.bestScore} / 100</strong>
            </div>
            <div className="stat-box">
              <span>Change vs Previous</span>
              <strong>
                {summary.deltaFromPrevious === null
                  ? "—"
                  : summary.deltaFromPrevious > 0
                    ? `+${summary.deltaFromPrevious}`
                    : `${summary.deltaFromPrevious}`}
              </strong>
            </div>
            <div className="stat-box">
              <span>Target Status ({plan.goal}–{plan.stretch}+)</span>
              <strong>{summary.targetStatus}</strong>
            </div>
            <div className="stat-box">
              <span>Unseen Full-Paper Avg</span>
              <strong>
                {paperComparison.firstAttemptAvg !== null
                  ? `${paperComparison.firstAttemptAvg} / 100`
                  : "—"}
              </strong>
              <small>{paperComparison.targetBandStatus}</small>
            </div>
          </div>

          <div className="studio-card">
            <h4>Attempt Log (First Attempts, Retakes &amp; Practice)</h4>
            <div className="topic-table">
              {filtered.map((a) => (
                <div key={a.id} className="topic-row">
                  <span>
                    {a.title} ({a.date}) ·{" "}
                    <strong>{classifyAttempt(a)}</strong>
                  </span>
                  <span>
                    {a.mode === "full-blueprint"
                      ? `${a.projectedScore} / 100`
                      : `Practice: ${a.projectedScore}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {paperComparison.topicDeltas.length > 0 && (
            <div className="studio-card">
              <h4>Topic Changes Between Full Papers</h4>
              <div className="topic-table">
                {paperComparison.topicDeltas.slice(0, 8).map((td) => (
                  <div key={td.topic} className="topic-row">
                    <span>
                      {td.topic} ({td.prevQuestions}Q → {td.currQuestions}Q)
                    </span>
                    <span>
                      {td.prevAccuracy}% → {td.currAccuracy}% (
                      {td.deltaAccuracy >= 0
                        ? `+${td.deltaAccuracy}%`
                        : `${td.deltaAccuracy}%`}
                      )
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={`trend-banner trend-${summary.trend}`} role="status">
            <TrendingUp size={16} />
            <span>{summary.trendMessage}</span>
          </div>

          <div className="analytics-grid">
            <div className="studio-card">
              <h4>Projected Score Trend</h4>
              <svg
                className="trend-svg"
                viewBox="0 0 320 110"
                role="img"
                aria-label={`Projected score trend across ${filtered.length} mocks: ${filtered.map((a) => `${a.projectedScore}`).join(", ")}`}
              >
                <line x1="12" y1="55" x2="308" y2="55" stroke="currentColor" strokeOpacity="0.15" strokeDasharray="3 3" />
                {filtered.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="var(--accent, #3b82f6)"
                    strokeWidth="2.5"
                    points={trendPoints}
                  />
                )}
                {filtered.map((a, idx) => {
                  const x =
                    filtered.length === 1
                      ? 160
                      : 12 + (idx / (filtered.length - 1)) * 296;
                  const clamped = Math.max(0, Math.min(100, a.projectedScore));
                  const y = 98 - (clamped / 100) * 86;
                  return (
                    <circle
                      key={a.id}
                      cx={x}
                      cy={y}
                      r="4"
                      fill="var(--accent, #3b82f6)"
                    >
                      <title>
                        #{idx + 1} ({a.date}): {a.projectedScore}/100
                      </title>
                    </circle>
                  );
                })}
              </svg>
            </div>

            <div className="studio-card">
              <h4>DA vs General Aptitude (%)</h4>
              <div
                className="analytics-bars"
                role="img"
                aria-label="DA score versus General Aptitude score comparison"
              >
                {sections.map((s) => (
                  <div key={s.id} className="bar-group">
                    <span className="bar-label">
                      {s.label} ({s.date})
                    </span>
                    <div className="dual-bar">
                      <div className="bar-row">
                        <small>DA</small>
                        <div className="bar-track">
                          <div
                            className="bar-fill da-fill"
                            style={{ width: `${Math.max(0, Math.min(100, s.daPct))}%` }}
                          />
                        </div>
                        <small>{s.daMaxMarks > 0 ? `${s.daPct}%` : "—"}</small>
                      </div>
                      <div className="bar-row">
                        <small>GA</small>
                        <div className="bar-track">
                          <div
                            className="bar-fill ga-fill"
                            style={{ width: `${Math.max(0, Math.min(100, s.gaPct))}%` }}
                          />
                        </div>
                        <small>{s.gaMaxMarks > 0 ? `${s.gaPct}%` : "—"}</small>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="studio-card">
              <h4>Topic Accuracy Comparison</h4>
              <div
                className="analytics-bars"
                role="img"
                aria-label="Topic accuracy comparison across attempts"
              >
                {topics.topicAccuracy.slice(0, 8).map((t) => (
                  <div key={t.topic} className="bar-row">
                    <span className="topic-name" title={t.topic}>
                      {t.topic} ({t.attempts}x)
                    </span>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${t.accuracy}%` }}
                      />
                    </div>
                    <small>{t.accuracy}%</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="studio-card">
              <h4>Weakest-Topic Frequency</h4>
              {topics.weakestTopicFrequency.length === 0 ? (
                <p className="muted">No weakest-topic data recorded yet.</p>
              ) : (
                <div
                  className="analytics-bars"
                  role="img"
                  aria-label="Weakest topic frequency across completed mocks"
                >
                  {topics.weakestTopicFrequency.map((w) => (
                    <div key={w.topic} className="topic-row">
                      <span>{w.topic}</span>
                      <strong>{w.count} {w.count === 1 ? "mock" : "mocks"}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="studio-card">
            <h4>Topic Recommendations</h4>
            {topics.repeatedWeakTopics.length > 0 ? (
              <div className="weak-list">
                <p className="muted">
                  Topics repeatedly below 75% accuracy:
                </p>
                {topics.repeatedWeakTopics.map((t) => (
                  <div key={t.topic} className="topic-row">
                    <span>
                      {t.topic} ({t.attempts} attempts)
                    </span>
                    <span>{t.accuracy}% accuracy</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">
                No topics are repeatedly below 75% yet.
              </p>
            )}
            {topics.recommendedTopic && (
              <div className="rec-footer">
                <p>
                  <strong>Largest Improvement Opportunity:</strong>{" "}
                  {topics.recommendedTopic.topic} ({topics.recommendedTopic.accuracy}% across{" "}
                  {topics.recommendedTopic.attempts}{" "}
                  {topics.recommendedTopic.attempts === 1 ? "attempt" : "attempts"})
                </p>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    onGenerateRevision(topics.recommendedTopic!.topic)
                  }
                >
                  <Sparkles size={15} /> Generate Revision Mock
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

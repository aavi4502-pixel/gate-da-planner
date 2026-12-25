import { isDone, type Plan } from "./planner.ts";
import { addDays, type StudyPhase } from "./studyRecommendations.ts";
import { computeTopicAnalytics } from "./mockAnalytics.ts";
import { topics } from "./syllabus.ts";

export type MonthlyPeriodKind = "last-30d" | "prev-30d" | "calendar-month";

export interface WeeklyConsistencyBucket {
  label: string;
  startDate: string;
  endDate: string;
  activeDays: number;
  completedMinutes: number;
  mocksCompleted: number;
}

export interface MonthlyProgressSummary {
  startDate: string;
  endDate: string;
  studyMinutesCompleted: number;
  studyHoursLabel: string;
  activeStudyDays: number;
  consistencyPct: number;
  weeklyBuckets: WeeklyConsistencyBucket[];
  syllabusCompleted: number;
  syllabusTotal: number;
  syllabusPct: number;
  pyqAttempts: number;
  pyqAccuracy: number | null;
  mocksCompleted: number;
  monthlyAverageScore: number | null;
  monthlyBestScore: number | null;
  scoreGrowth: number | null;
  scoreSeries: { date: string; score: number }[];
  repeatedWeakTopics: { topic: string; attempts: number; accuracy: number }[];
  daysRemaining: number;
  phase: StudyPhase;
  phaseProgressPct: number;
  recommendations: string[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function daysBetween(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

export function resolveMonthlyRange(
  today: string,
  period: MonthlyPeriodKind = "last-30d",
): { startDate: string; endDate: string } {
  if (period === "prev-30d") {
    return {
      startDate: addDays(today, -59),
      endDate: addDays(today, -30),
    };
  }
  if (period === "calendar-month") {
    const startDate = `${today.slice(0, 7)}-01`;
    return { startDate, endDate: today };
  }
  return {
    startDate: addDays(today, -29),
    endDate: today,
  };
}

export function computeMonthlyProgress(
  plan: Plan,
  today: string,
  period: MonthlyPeriodKind = "last-30d",
): MonthlyProgressSummary {
  const { startDate, endDate } = resolveMonthlyRange(today, period);
  const totalDays = Math.max(1, daysBetween(startDate, endDate) + 1);

  // Study hours & active days
  let studyMinutesCompleted = 0;
  let activeStudyDays = 0;

  for (let i = 0; i < totalDays; i++) {
    const d = addDays(startDate, i);
    const slots = plan.sessions[d] ?? [];
    let dayMins = 0;
    for (const s of slots) {
      if (isDone(plan, s)) {
        dayMins += s.minutes;
      }
    }
    if (dayMins > 0) {
      activeStudyDays += 1;
      studyMinutesCompleted += dayMins;
    }
  }

  const h = Math.floor(studyMinutesCompleted / 60);
  const m = studyMinutesCompleted % 60;
  const studyHoursLabel = `${h}h ${m}m`;
  const consistencyPct = Math.round((activeStudyDays / totalDays) * 100);

  // Weekly consistency buckets (up to 4–5 weeks covering the window)
  const weeklyBuckets: WeeklyConsistencyBucket[] = [];
  for (let offset = 0; offset < totalDays; offset += 7) {
    const wStart = addDays(startDate, offset);
    const wEndOffset = Math.min(totalDays - 1, offset + 6);
    const wEnd = addDays(startDate, wEndOffset);
    let wActive = 0;
    let wMins = 0;
    for (let j = offset; j <= wEndOffset; j++) {
      const d = addDays(startDate, j);
      const slots = plan.sessions[d] ?? [];
      let dMins = 0;
      for (const s of slots) {
        if (isDone(plan, s)) dMins += s.minutes;
      }
      if (dMins > 0) {
        wActive += 1;
        wMins += dMins;
      }
    }
    const wMocks = (plan.mockStudioAttempts ?? []).filter(
      (a) => a.date >= wStart && a.date <= wEnd,
    ).length;
    weeklyBuckets.push({
      label: `W${weeklyBuckets.length + 1}`,
      startDate: wStart,
      endDate: wEnd,
      activeDays: wActive,
      completedMinutes: wMins,
      mocksCompleted: wMocks,
    });
  }

  // Syllabus completion
  const syllabusTotal = topics.length;
  const syllabusCompleted = topics.filter((t) => !!plan.done[t.id]).length;
  const syllabusPct =
    syllabusTotal > 0
      ? Math.round((syllabusCompleted / syllabusTotal) * 100)
      : 0;

  // PYQs in window
  const pyqs = plan.pyqs.filter(
    (p) => p.date >= startDate && p.date <= endDate,
  );
  const pyqAttempts = pyqs.reduce((s, p) => s + (p.attempted || 0), 0);
  const pyqCorrect = pyqs.reduce((s, p) => s + (p.correct || 0), 0);
  const pyqAccuracy =
    pyqAttempts > 0 ? Math.round((pyqCorrect / pyqAttempts) * 100) : null;

  // Mocks in window
  const studioMocks = (plan.mockStudioAttempts ?? []).filter(
    (a) => a.date >= startDate && a.date <= endDate,
  );
  const legacyMocks = plan.mocks.filter(
    (mk) =>
      mk.date >= startDate &&
      mk.date <= endDate &&
      !studioMocks.some((sm) => sm.id === mk.id),
  );

  const combinedMocks = [
    ...studioMocks.map((a) => ({
      date: a.date,
      key: a.completedAt ?? `${a.date}T00:00:00.000Z`,
      score: a.projectedScore,
    })),
    ...legacyMocks.map((mk) => ({
      date: mk.date,
      key: mk.completedAt ?? `${mk.date}T00:00:00.000Z`,
      score: mk.score,
    })),
  ].sort((a, b) => a.key.localeCompare(b.key));

  const mocksCompleted = combinedMocks.length;
  const monthlyAverageScore =
    mocksCompleted > 0
      ? round2(
          combinedMocks.reduce((s, x) => s + x.score, 0) / mocksCompleted,
        )
      : null;
  const monthlyBestScore =
    mocksCompleted > 0
      ? round2(Math.max(...combinedMocks.map((x) => x.score)))
      : null;
  const scoreGrowth =
    mocksCompleted >= 2
      ? round2(
          combinedMocks[mocksCompleted - 1].score - combinedMocks[0].score,
        )
      : null;
  const scoreSeries = combinedMocks.map((x) => ({
    date: x.date,
    score: x.score,
  }));

  // Repeated weak topics
  const topicAnalytics = computeTopicAnalytics(studioMocks);
  const repeatedWeakTopics = topicAnalytics.repeatedWeakTopics.map((t) => ({
    topic: t.topic,
    attempts: t.attempts,
    accuracy: t.accuracy,
  }));

  // Preparation phase progress
  const daysRemaining = daysBetween(today, plan.exam);
  const phase: StudyPhase =
    daysRemaining <= 30
      ? "final-sprint"
      : daysRemaining <= 90
        ? "consolidation"
        : "foundation";
  const phaseProgressPct =
    phase === "foundation"
      ? Math.min(100, Math.round(syllabusPct * 0.7 + consistencyPct * 0.3))
      : phase === "consolidation"
        ? Math.min(
            100,
            Math.round(
              syllabusPct * 0.5 +
                (monthlyAverageScore ?? 0) * 0.3 +
                consistencyPct * 0.2,
            ),
          )
        : Math.min(
            100,
            Math.round(
              (monthlyAverageScore ?? 0) * 0.5 +
                syllabusPct * 0.3 +
                consistencyPct * 0.2,
            ),
          );

  // Monthly recommendations
  const recommendations: string[] = [];
  if (repeatedWeakTopics.length > 0) {
    recommendations.push(
      `Focus next month on repeated weak topics: ${repeatedWeakTopics
        .slice(0, 3)
        .map((t) => `${t.topic} (${t.accuracy}%)`)
        .join(", ")}.`,
    );
  }
  if (consistencyPct < 50) {
    recommendations.push(
      `Monthly consistency is ${consistencyPct}% (${activeStudyDays}/${totalDays} days) — aim for at least 4–5 active study days per week.`,
    );
  }
  if (syllabusPct < 70 && phase !== "foundation") {
    recommendations.push(
      `Syllabus completion is ${syllabusPct}% with ${daysRemaining} days left — prioritize high-weight remaining topics.`,
    );
  }
  if (pyqAccuracy !== null && pyqAccuracy < 75) {
    recommendations.push(
      `Monthly PYQ accuracy is ${pyqAccuracy}% — review solution steps for missed PYQs before adding more mocks.`,
    );
  }
  if (scoreGrowth !== null && scoreGrowth < 0) {
    recommendations.push(
      `Mock scores shifted by ${scoreGrowth} pts this month — run targeted revision mocks on weak areas.`,
    );
  } else if (mocksCompleted < 2) {
    recommendations.push(
      "Complete at least 2 mocks per month to track long-term score growth.",
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Strong monthly momentum — maintain weekly full-length mocks and targeted revision.",
    );
  }

  return {
    startDate,
    endDate,
    studyMinutesCompleted,
    studyHoursLabel,
    activeStudyDays,
    consistencyPct,
    weeklyBuckets,
    syllabusCompleted,
    syllabusTotal,
    syllabusPct,
    pyqAttempts,
    pyqAccuracy,
    mocksCompleted,
    monthlyAverageScore,
    monthlyBestScore,
    scoreGrowth,
    scoreSeries,
    repeatedWeakTopics,
    daysRemaining,
    phase,
    phaseProgressPct,
    recommendations,
  };
}

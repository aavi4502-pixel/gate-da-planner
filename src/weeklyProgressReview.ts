import { budget, isDone, type Plan } from "./planner.ts";
import { addDays } from "./studyRecommendations.ts";
import {
  generateWeeklyAdaptivePlan,
  type WeeklyAdaptivePlan,
} from "./weeklyAdaptivePlanner.ts";
import { findTopic } from "./syllabus.ts";

export type ReviewPeriodKind = "this-week" | "previous-week" | "custom";
export type ReviewStatusKind =
  | "completed-successfully"
  | "on-track"
  | "needs-recovery"
  | "no-activity";

export interface WeeklyProgressReview {
  startDate: string;
  endDate: string;
  plannedMinutes: number;
  completedMinutes: number;
  completionPct: number;
  plannedSessions: number;
  completedSessions: number;
  missedSessions: number;
  plannedTopics: string[];
  completedTopics: string[];
  remainingTopics: string[];
  pyqAttempts: number;
  pyqAccuracy: number | null;
  weakPyqSubjects: string[];
  mocksCompleted: number;
  latestMockScore: number | null;
  averageMockScore: number | null;
  bestMockScore: number | null;
  weakestMockTopic: string | null;
  restDaysUsed: number;
  scoreChangeFromPrevWeek: number | null;
  pyqAccuracyChangeFromPrevWeek: number | null;
  topicCompletionChangeFromPrevWeek: number;
  status: ReviewStatusKind;
  statusMessage: string;
  recommendations: string[];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function windowMetrics(plan: Plan, startDate: string, today: string) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(startDate, i));
  const endDate = dates[6];

  let plannedMinutes = 0;
  let completedMinutes = 0;
  let plannedSessions = 0;
  let completedSessions = 0;
  let missedSessions = 0;
  let restDaysUsed = 0;

  const plannedTopicSet = new Set<string>();
  const completedTopicSet = new Set<string>();

  for (const d of dates) {
    const slots = plan.sessions[d] ?? [];
    if (slots.length === 0 && budget(plan, d) === 0) {
      restDaysUsed += 1;
    }
    for (const s of slots) {
      plannedSessions += 1;
      plannedMinutes += s.minutes;
      const done = isDone(plan, s);
      if (done) {
        completedSessions += 1;
        completedMinutes += s.minutes;
      } else if (d <= today) {
        missedSessions += 1;
      }
      for (const tid of s.links) {
        plannedTopicSet.add(tid);
        if (plan.done[tid]) {
          completedTopicSet.add(tid);
        }
      }
    }
  }

  const pyqsInWindow = plan.pyqs.filter(
    (p) => p.date >= startDate && p.date <= endDate,
  );
  const pyqAttempts = pyqsInWindow.reduce((s, p) => s + (p.attempted || 0), 0);
  const pyqCorrect = pyqsInWindow.reduce((s, p) => s + (p.correct || 0), 0);
  const pyqAccuracy =
    pyqAttempts > 0 ? Math.round((pyqCorrect / pyqAttempts) * 100) : null;

  const pyqBySubject = new Map<string, { attempted: number; correct: number }>();
  for (const p of pyqsInWindow) {
    const sub = p.subject ?? "Mixed";
    const cur = pyqBySubject.get(sub) ?? { attempted: 0, correct: 0 };
    cur.attempted += p.attempted || 0;
    cur.correct += p.correct || 0;
    pyqBySubject.set(sub, cur);
  }
  const weakPyqSubjects = Array.from(pyqBySubject.entries())
    .filter(([, v]) => v.attempted > 0 && (v.correct / v.attempted) * 100 < 75)
    .map(([sub]) => sub);

  const studioMocks = (plan.mockStudioAttempts ?? []).filter(
    (m) => m.date >= startDate && m.date <= endDate,
  );
  const legacyMocks = plan.mocks.filter(
    (m) =>
      m.date >= startDate &&
      m.date <= endDate &&
      !studioMocks.some((sm) => sm.id === m.id),
  );

  const mockScores = [
    ...studioMocks.map((m) => ({
      score: m.projectedScore,
      key: m.completedAt ?? `${m.date}T00:00:00.000Z`,
      weakestTopic: m.weakestTopic,
    })),
    ...legacyMocks.map((m) => ({
      score: m.score,
      key: m.completedAt ?? `${m.date}T00:00:00.000Z`,
      weakestTopic: null as string | null,
    })),
  ].sort((a, b) => a.key.localeCompare(b.key));

  const mocksCompleted = mockScores.length;
  const latestMockScore =
    mocksCompleted > 0 ? round2(mockScores[mocksCompleted - 1].score) : null;
  const averageMockScore =
    mocksCompleted > 0
      ? round2(
          mockScores.reduce((s, x) => s + x.score, 0) / mocksCompleted,
        )
      : null;
  const bestMockScore =
    mocksCompleted > 0
      ? round2(Math.max(...mockScores.map((x) => x.score)))
      : null;
  const weakestMockTopic =
    studioMocks.length > 0
      ? studioMocks[studioMocks.length - 1].weakestTopic
      : null;

  const plannedTopics = Array.from(plannedTopicSet);
  const completedTopics = Array.from(completedTopicSet);
  const remainingTopics = plannedTopics.filter((id) => !completedTopicSet.has(id));

  return {
    startDate,
    endDate,
    plannedMinutes,
    completedMinutes,
    completionPct:
      plannedMinutes > 0
        ? Math.min(100, Math.round((completedMinutes / plannedMinutes) * 100))
        : 0,
    plannedSessions,
    completedSessions,
    missedSessions,
    plannedTopics,
    completedTopics,
    remainingTopics,
    pyqAttempts,
    pyqAccuracy,
    weakPyqSubjects,
    mocksCompleted,
    latestMockScore,
    averageMockScore,
    bestMockScore,
    weakestMockTopic,
    restDaysUsed,
  };
}

export function resolveReviewStartDate(
  today: string,
  period: ReviewPeriodKind,
  customStart?: string,
): string {
  if (period === "previous-week") return addDays(today, -13);
  if (period === "custom" && customStart) return customStart;
  return addDays(today, -6);
}

export function generateWeeklyProgressReview(
  plan: Plan,
  today: string,
  options: {
    period?: ReviewPeriodKind;
    customStart?: string;
  } = {},
): WeeklyProgressReview {
  const period = options.period ?? "this-week";
  const startDate = resolveReviewStartDate(today, period, options.customStart);
  const prevStart = addDays(startDate, -7);

  const cur = windowMetrics(plan, startDate, today);
  const prev = windowMetrics(plan, prevStart, today);

  const scoreChangeFromPrevWeek =
    cur.averageMockScore !== null && prev.averageMockScore !== null
      ? round2(cur.averageMockScore - prev.averageMockScore)
      : null;

  const pyqAccuracyChangeFromPrevWeek =
    cur.pyqAccuracy !== null && prev.pyqAccuracy !== null
      ? round1(cur.pyqAccuracy - prev.pyqAccuracy)
      : null;

  const topicCompletionChangeFromPrevWeek =
    cur.completedTopics.length - prev.completedTopics.length;

  let status: ReviewStatusKind = "no-activity";
  let statusMessage = "No activity recorded";

  if (
    cur.completedMinutes === 0 &&
    cur.pyqAttempts === 0 &&
    cur.mocksCompleted === 0
  ) {
    status = "no-activity";
    statusMessage = "No activity recorded";
  } else if (
    cur.plannedMinutes > 0 &&
    cur.completionPct >= 85 &&
    cur.missedSessions <= 1
  ) {
    status = "completed-successfully";
    statusMessage = "Week completed successfully";
  } else if (cur.completionPct >= 60 || cur.plannedMinutes === 0) {
    status = "on-track";
    statusMessage = "On track";
  } else {
    status = "needs-recovery";
    statusMessage = "Needs recovery";
  }

  const recommendations: string[] = [];
  if (cur.remainingTopics.length > 0) {
    const names = cur.remainingTopics
      .slice(0, 2)
      .map((id) => findTopic(id)?.title ?? id)
      .join(", ");
    recommendations.push(
      `Carry ${cur.remainingTopics.length} unfinished topic(s) into next week (${names}).`,
    );
  }
  if (cur.plannedMinutes > 0 && cur.completionPct < 60) {
    recommendations.push(
      `Completion was ${cur.completionPct}% — reduce daily study minutes slightly or rebalance sessions next week.`,
    );
  } else if (cur.plannedMinutes > 0 && cur.completionPct >= 95) {
    recommendations.push(
      "Strong adherence (95%+) — consider adding 30 min/day for extra timed practice.",
    );
  }
  if (cur.weakPyqSubjects.length > 0) {
    recommendations.push(
      `Repeat weak PYQ subjects (<75%): ${cur.weakPyqSubjects.join(", ")}.`,
    );
  }
  if (cur.mocksCompleted === 0) {
    recommendations.push(
      "No mock completed this week — schedule at least one timed mock next week.",
    );
  }
  if (scoreChangeFromPrevWeek !== null && scoreChangeFromPrevWeek < 0) {
    recommendations.push(
      `Mock score changed by ${scoreChangeFromPrevWeek} pts — schedule a weak-topic revision mock.`,
    );
  }

  return {
    ...cur,
    scoreChangeFromPrevWeek,
    pyqAccuracyChangeFromPrevWeek,
    topicCompletionChangeFromPrevWeek,
    status,
    statusMessage,
    recommendations,
  };
}

export function buildRecoveryPlan(
  plan: Plan,
  _review: WeeklyProgressReview,
  today: string,
): WeeklyAdaptivePlan {
  return generateWeeklyAdaptivePlan(plan, today, addDays(today, 1));
}

import { type MockAttemptRecord } from "./mockStudio.ts";

export type ModeFilter = "all" | "full" | "practice";
export type TimeRangeFilter = "7d" | "30d" | "all";
export type TrendKind = "improving" | "stable" | "declining" | "insufficient";

export interface AnalyticsSummary {
  count: number;
  latestScore: number | null;
  averageScore: number | null;
  bestScore: number | null;
  deltaFromPrevious: number | null;
  trend: TrendKind;
  trendMessage: string;
  targetStatus: string;
}

export interface SectionComparisonPoint {
  id: string;
  label: string;
  date: string;
  daMarks: number;
  daMaxMarks: number;
  daPct: number;
  gaMarks: number;
  gaMaxMarks: number;
  gaPct: number;
}

export interface TopicAggregate {
  topic: string;
  subject: string;
  attempts: number;
  accuracy: number;
  totalAttempted: number;
  totalCorrect: number;
  opportunityScore: number;
  repeatedWeak: boolean;
}

export interface WeakestFrequencyItem {
  topic: string;
  count: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function daysBetween(dateA: string, dateB: string): number {
  const a = Date.parse(`${dateA}T00:00:00Z`);
  const b = Date.parse(`${dateB}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Infinity;
  return Math.round((b - a) / 86400000);
}

export type AttemptCategoryLabel =
  | "First attempt"
  | "Retake"
  | "Practice"
  | "Legacy / Unassigned";

export function classifyAttempt(a: MockAttemptRecord): AttemptCategoryLabel {
  if (a.mode !== "full-blueprint") return "Practice";
  if (!a.paperId || a.paperId === "drill") return "Legacy / Unassigned";
  return (a.attemptNumber ?? 1) <= 1 ? "First attempt" : "Retake";
}

export interface PaperDeltaItem {
  topic: string;
  prevAccuracy: number;
  prevQuestions: number;
  currAccuracy: number;
  currQuestions: number;
  deltaAccuracy: number;
}

export function computeFullPaperComparison(
  attempts: MockAttemptRecord[],
  goal = 50,
  stretch = 60,
): {
  firstAttempts: MockAttemptRecord[];
  firstAttemptAvg: number | null;
  targetBandStatus: string;
  topicDeltas: PaperDeltaItem[];
} {
  const firstAttempts = attempts.filter(
    (a) =>
      a.mode === "full-blueprint" &&
      a.paperId &&
      a.paperId !== "drill" &&
      (a.attemptNumber ?? 1) <= 1,
  );
  const firstAttemptAvg =
    firstAttempts.length > 0
      ? round2(
          firstAttempts.reduce((s, a) => s + a.projectedScore, 0) /
            firstAttempts.length,
        )
      : null;

  const targetBandStatus =
    firstAttemptAvg === null
      ? "No unseen full-paper first attempts yet"
      : firstAttemptAvg >= stretch
        ? `Exceeding stretch (${firstAttemptAvg} vs ${goal}–${stretch}+)`
        : firstAttemptAvg >= goal
          ? `Within target (${firstAttemptAvg} vs ${goal}–${stretch}+)`
          : `Below ${goal} target (${round2(goal - firstAttemptAvg)} pts gap)`;

  const topicDeltas: PaperDeltaItem[] = [];
  if (firstAttempts.length >= 2) {
    const prev = firstAttempts[firstAttempts.length - 2];
    const curr = firstAttempts[firstAttempts.length - 1];
    const prevMap = new Map(prev.topicBreakdown.map((t) => [t.topic, t]));
    for (const ct of curr.topicBreakdown) {
      const pt = prevMap.get(ct.topic);
      if (pt) {
        topicDeltas.push({
          topic: ct.topic,
          prevAccuracy: pt.accuracy,
          prevQuestions: pt.total,
          currAccuracy: ct.accuracy,
          currQuestions: ct.total,
          deltaAccuracy: ct.accuracy - pt.accuracy,
        });
      }
    }
    topicDeltas.sort((a, b) => b.deltaAccuracy - a.deltaAccuracy);
  }

  return {
    firstAttempts,
    firstAttemptAvg,
    targetBandStatus,
    topicDeltas,
  };
}

export function filterAttempts(
  attempts: MockAttemptRecord[],
  options: {
    modeFilter: ModeFilter;
    rangeFilter: TimeRangeFilter;
    today: string;
  },
): MockAttemptRecord[] {
  return attempts.filter((a) => {
    if (options.modeFilter === "full" && a.mode !== "full-blueprint") {
      return false;
    }
    if (options.modeFilter === "practice" && a.mode === "full-blueprint") {
      return false;
    }
    if (options.rangeFilter !== "all") {
      const limit = options.rangeFilter === "7d" ? 7 : 30;
      const diff = daysBetween(a.date, options.today);
      if (diff < 0 || diff > limit) return false;
    }
    return true;
  });
}

export function computeAnalyticsSummary(
  attempts: MockAttemptRecord[],
  goal = 50,
  stretch = 60,
): AnalyticsSummary {
  if (attempts.length === 0) {
    return {
      count: 0,
      latestScore: null,
      averageScore: null,
      bestScore: null,
      deltaFromPrevious: null,
      trend: "insufficient",
      trendMessage: "Complete at least 2 mocks to see your score trend.",
      targetStatus: "No attempts yet",
    };
  }

  const scores = attempts.map((a) => a.projectedScore);
  const count = scores.length;
  const latestScore = round2(scores[count - 1]);
  const averageScore = round2(scores.reduce((s, x) => s + x, 0) / count);
  const bestScore = round2(Math.max(...scores));
  const deltaFromPrevious =
    count >= 2 ? round2(scores[count - 1] - scores[count - 2]) : null;

  let trend: TrendKind = "insufficient";
  let trendMessage = "Complete at least 2 mocks to see your score trend.";

  if (count >= 2) {
    const mid = Math.floor(count / 2);
    const firstHalf = scores.slice(0, mid);
    const secondHalf = scores.slice(mid);
    const firstAvg =
      firstHalf.reduce((s, x) => s + x, 0) / firstHalf.length;
    const secondAvg =
      secondHalf.reduce((s, x) => s + x, 0) / secondHalf.length;
    const diff = round2(secondAvg - firstAvg);

    if (diff >= 2) {
      trend = "improving";
      trendMessage = `Improving: recent average is +${diff} pts above earlier attempts.`;
    } else if (diff <= -2) {
      trend = "declining";
      trendMessage = `Declining: recent average is ${diff} pts below earlier attempts.`;
    } else {
      trend = "stable";
      trendMessage = "Stable: projected scores are holding steady.";
    }
  }

  const targetStatus =
    latestScore >= stretch
      ? `On stretch target (${stretch}+)`
      : latestScore >= goal
        ? `On target (${goal}–${stretch - 1})`
        : `Below ${goal} target (${round2(goal - latestScore)} pts to go)`;

  return {
    count,
    latestScore,
    averageScore,
    bestScore,
    deltaFromPrevious,
    trend,
    trendMessage,
    targetStatus,
  };
}

export function computeSectionComparison(
  attempts: MockAttemptRecord[],
): SectionComparisonPoint[] {
  return attempts.map((a, idx) => ({
    id: a.id,
    label: `#${idx + 1}`,
    date: a.date,
    daMarks: a.daMarks,
    daMaxMarks: a.daMaxMarks,
    daPct: a.daMaxMarks > 0 ? round2((a.daMarks / a.daMaxMarks) * 100) : 0,
    gaMarks: a.gaMarks,
    gaMaxMarks: a.gaMaxMarks,
    gaPct: a.gaMaxMarks > 0 ? round2((a.gaMarks / a.gaMaxMarks) * 100) : 0,
  }));
}

export function computeTopicAnalytics(attempts: MockAttemptRecord[]): {
  topicAccuracy: TopicAggregate[];
  weakestTopicFrequency: WeakestFrequencyItem[];
  repeatedWeakTopics: TopicAggregate[];
  recommendedTopic: TopicAggregate | null;
} {
  const topicMap = new Map<
    string,
    {
      topic: string;
      subject: string;
      attempts: number;
      totalAttempted: number;
      totalCorrect: number;
    }
  >();
  const weakFreqMap = new Map<string, number>();

  for (const a of attempts) {
    if (a.weakestTopic) {
      weakFreqMap.set(
        a.weakestTopic,
        (weakFreqMap.get(a.weakestTopic) ?? 0) + 1,
      );
    }
    for (const tb of a.topicBreakdown) {
      const existing = topicMap.get(tb.topic) ?? {
        topic: tb.topic,
        subject: tb.subject,
        attempts: 0,
        totalAttempted: 0,
        totalCorrect: 0,
      };
      existing.attempts += 1;
      existing.totalAttempted += tb.attempted;
      existing.totalCorrect += tb.correct;
      topicMap.set(tb.topic, existing);
    }
  }

  const topicAccuracy: TopicAggregate[] = Array.from(topicMap.values())
    .map((t) => {
      const accuracy =
        t.totalAttempted > 0
          ? Math.round((t.totalCorrect / t.totalAttempted) * 100)
          : 0;
      const repeatedWeak = t.attempts >= 2 && accuracy < 75;
      const opportunityScore = round2((100 - accuracy) * t.attempts);
      return {
        ...t,
        accuracy,
        repeatedWeak,
        opportunityScore,
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts);

  const repeatedWeakTopics = topicAccuracy.filter((t) => t.repeatedWeak);

  const byOpportunity = [...topicAccuracy].sort(
    (a, b) => b.opportunityScore - a.opportunityScore || a.accuracy - b.accuracy,
  );
  const recommendedTopic =
    repeatedWeakTopics.length > 0
      ? [...repeatedWeakTopics].sort(
          (a, b) => b.opportunityScore - a.opportunityScore,
        )[0]
      : byOpportunity[0] ?? null;

  const weakestTopicFrequency: WeakestFrequencyItem[] = Array.from(
    weakFreqMap.entries(),
  )
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));

  return {
    topicAccuracy,
    weakestTopicFrequency,
    repeatedWeakTopics,
    recommendedTopic,
  };
}

import {
  budget,
  type Plan,
  type Slot,
  subjectStats,
} from "./planner.ts";
import {
  computeAnalyticsSummary,
  computeTopicAnalytics,
  type TrendKind,
} from "./mockAnalytics.ts";
import { findTopic, groups, topics } from "./syllabus.ts";

export type StudyPhase = "foundation" | "consolidation" | "final-sprint";
export type PriorityCategory =
  | "weak-mock"
  | "pyq-gap"
  | "syllabus"
  | "mock-review";

export interface StudyPriorityItem {
  id: string;
  title: string;
  subject: string;
  topic: string | null;
  category: PriorityCategory;
  minutes: number;
  reason: string;
  priorityScore: number;
}

export interface NextDayRecommendationPlan {
  targetDate: string;
  availableMinutes: number;
  daysRemaining: number;
  phase: StudyPhase;
  trend: TrendKind;
  headline: string;
  priorities: StudyPriorityItem[];
}

export function addDays(dateStr: string, days: number): string {
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(ms)) return dateStr;
  return new Date(ms + days * 86400000).toISOString().slice(0, 10);
}

function daysBetween(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

function allocateMinutes(
  items: Omit<StudyPriorityItem, "minutes">[],
  availableMinutes: number,
): StudyPriorityItem[] {
  if (items.length === 0) return [];
  if (availableMinutes <= 0) {
    return items.map((item) => ({ ...item, minutes: 0 }));
  }

  const totalWeight = items.reduce((s, x) => s + Math.max(1, x.priorityScore), 0);
  const raw = items.map((item) =>
    Math.max(15, Math.round((availableMinutes * Math.max(1, item.priorityScore)) / totalWeight / 5) * 5),
  );

  let sum = raw.reduce((s, x) => s + x, 0);
  let idx = 0;
  while (sum > availableMinutes && idx < 200) {
    const i = idx % raw.length;
    if (raw[i] > 15) {
      raw[i] -= 5;
      sum -= 5;
    }
    idx++;
  }
  while (sum + 5 <= availableMinutes && idx < 200) {
    const i = idx % raw.length;
    raw[i] += 5;
    sum += 5;
    idx++;
  }

  // Clamp if availableMinutes < 15 * items.length
  if (sum > availableMinutes) {
    let excess = sum - availableMinutes;
    for (let i = raw.length - 1; i >= 0 && excess > 0; i--) {
      const cut = Math.min(raw[i] - 5, excess);
      if (cut > 0) {
        raw[i] -= cut;
        excess -= cut;
      }
    }
  }

  return items.map((item, i) => ({
    ...item,
    minutes: raw[i],
  }));
}

export function generateNextDayRecommendations(
  plan: Plan,
  today: string,
  targetDate = addDays(today, 1),
): NextDayRecommendationPlan {
  const daysRemaining = daysBetween(today, plan.exam);
  const phase: StudyPhase =
    daysRemaining <= 30
      ? "final-sprint"
      : daysRemaining <= 90
        ? "consolidation"
        : "foundation";

  const availableMinutes = budget(plan, targetDate);
  const attempts = plan.mockStudioAttempts ?? [];
  const summary = computeAnalyticsSummary(attempts, plan.goal, plan.stretch);
  const topicAnalytics = computeTopicAnalytics(attempts);
  const pyqStats = subjectStats(plan);

  const candidates: Omit<StudyPriorityItem, "minutes">[] = [];
  const seenTopics = new Set<string>();

  // 1. Weak mock topics (repeated <75% or lowest accuracy)
  for (const t of topicAnalytics.topicAccuracy) {
    if (t.accuracy >= 75 && !t.repeatedWeak) continue;
    if (seenTopics.has(t.topic)) continue;
    seenTopics.add(t.topic);
    const urgencyBoost = phase === "final-sprint" ? 20 : 10;
    const trendBoost = summary.trend === "declining" ? 15 : 0;
    candidates.push({
      id: `rec-mock-${candidates.length + 1}`,
      title: `Revise ${t.topic}`,
      subject: t.subject,
      topic: t.topic,
      category: "weak-mock",
      priorityScore:
        (t.repeatedWeak ? 95 : 75) +
        Math.round((100 - t.accuracy) / 5) +
        urgencyBoost +
        trendBoost,
      reason: t.repeatedWeak
        ? `Repeatedly below 75% in Mock Studio (${t.accuracy}% across ${t.attempts} attempts).`
        : `Low mock accuracy (${t.accuracy}%) — targeted revision recommended.`,
    });
    if (candidates.length >= 2) break;
  }

  // 2. PYQ accuracy gaps
  const weakPyqs = pyqStats
    .filter((s) => s.attempted > 0 && s.accuracy < 75)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);
  for (const s of weakPyqs.slice(0, 1)) {
    candidates.push({
      id: `rec-pyq-${candidates.length + 1}`,
      title: `PYQ drill: ${s.name}`,
      subject: s.name,
      topic: null,
      category: "pyq-gap",
      priorityScore: 80 + Math.round((100 - s.accuracy) / 4),
      reason: `PYQ accuracy in ${s.name} is ${s.accuracy}% (${s.correct}/${s.attempted}).`,
    });
  }

  // 3. Incomplete syllabus topics
  const incompleteBySubject = groups
    .map((name, gIdx) => {
      const unitList = topics.filter((t) => t.subject === gIdx);
      const pending = unitList.filter((t) => !plan.done[t.id]);
      return { name, pending, total: unitList.length };
    })
    .filter((g) => g.pending.length > 0)
    .sort((a, b) => b.pending.length / b.total - a.pending.length / a.total);

  for (const grp of incompleteBySubject.slice(0, 2)) {
    const nextTopic = grp.pending[0];
    if (!nextTopic || seenTopics.has(nextTopic.title)) continue;
    seenTopics.add(nextTopic.title);
    candidates.push({
      id: `rec-syl-${candidates.length + 1}`,
      title: `Complete: ${nextTopic.title}`,
      subject: grp.name,
      topic: nextTopic.id,
      category: "syllabus",
      priorityScore: phase === "foundation" ? 85 : 65,
      reason: `${grp.pending.length} of ${grp.total} syllabus units remaining in ${grp.name}.`,
    });
  }

  // 4. Score-trend / exam-proximity mock practice
  if (summary.trend === "declining" || phase === "final-sprint" || candidates.length < 3) {
    candidates.push({
      id: `rec-trend-${candidates.length + 1}`,
      title:
        summary.trend === "declining"
          ? "Timed mixed-topic recovery set"
          : "Timed GATE DA practice set",
      subject: "Mixed",
      topic: null,
      category: "mock-review",
      priorityScore: summary.trend === "declining" ? 90 : 60,
      reason:
        summary.trend === "declining"
          ? "Recent mock scores dipped — rebuild pacing with a timed mixed set."
          : `${daysRemaining} days until GATE DA 2027 — maintain timed problem-solving speed.`,
    });
  }

  const top = candidates
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 4);

  const priorities = allocateMinutes(top, availableMinutes);

  const headline =
    availableMinutes === 0
      ? `${targetDate} is a rest day (0 min scheduled). Light review optional.`
      : summary.trend === "declining"
        ? `Recovery focus for ${targetDate}: address weak mock topics and stabilize pacing (${availableMinutes} min).`
        : phase === "final-sprint"
          ? `Final sprint (${daysRemaining} days left): high-yield weak topics and timed drills (${availableMinutes} min).`
          : `Balanced next-day plan for ${targetDate} (${availableMinutes} min across ${priorities.length} priorities).`;

  return {
    targetDate,
    availableMinutes,
    daysRemaining,
    phase,
    trend: summary.trend,
    headline,
    priorities,
  };
}

export function applyRecommendationsToSchedule(
  plan: Plan,
  rec: NextDayRecommendationPlan,
): Plan {
  if (rec.availableMinutes <= 0 || rec.priorities.length === 0) {
    return plan;
  }
  const slots: Slot[] = rec.priorities
    .filter((p) => p.minutes > 0)
    .map((p, idx) => ({
      id: `rec-slot-${rec.targetDate}-${idx + 1}`,
      category: p.category === "syllabus" ? 0 : p.category === "pyq-gap" ? 2 : 3,
      title: p.title.slice(0, 300),
      minutes: p.minutes,
      links: p.topic && findTopic(p.topic) ? [p.topic] : [],
    }));

  return {
    ...plan,
    sessions: {
      ...plan.sessions,
      [rec.targetDate]: slots,
    },
  };
}

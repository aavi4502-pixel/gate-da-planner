import { budget, type Plan, type Slot, subjectStats } from "./planner.ts";
import {
  computeAnalyticsSummary,
  computeTopicAnalytics,
  type TrendKind,
} from "./mockAnalytics.ts";
import { findTopic, groups, topics } from "./syllabus.ts";
import {
  addDays,
  type PriorityCategory,
} from "./studyRecommendations.ts";

export interface WeeklySessionItem {
  id: string;
  title: string;
  subject: string;
  topicId: string | null;
  category: PriorityCategory;
  minutes: number;
  reason: string;
}

export interface WeeklyDayPlan {
  date: string;
  availableMinutes: number;
  isRestDay: boolean;
  items: WeeklySessionItem[];
}

export interface WeeklyAdaptivePlan {
  startDate: string;
  endDate: string;
  totalMinutes: number;
  activeDaysCount: number;
  restDaysCount: number;
  trend: TrendKind;
  focusAreas: string[];
  days: WeeklyDayPlan[];
}

function splitMinutes(total: number, weights: number[]): number[] {
  if (total <= 0 || weights.length === 0) return weights.map(() => 0);
  const sumW = weights.reduce((s, w) => s + Math.max(1, w), 0);
  const out = weights.map((w) =>
    Math.max(15, Math.round((total * Math.max(1, w)) / sumW / 5) * 5),
  );
  let sum = out.reduce((s, x) => s + x, 0);
  let i = 0;
  while (sum > total && i < 200) {
    const idx = i % out.length;
    if (out[idx] > 15) {
      out[idx] -= 5;
      sum -= 5;
    }
    i++;
  }
  while (sum + 5 <= total && i < 200) {
    const idx = i % out.length;
    out[idx] += 5;
    sum += 5;
    i++;
  }
  if (sum > total) {
    let excess = sum - total;
    for (let k = out.length - 1; k >= 0 && excess > 0; k--) {
      const cut = Math.min(out[k] - 5, excess);
      if (cut > 0) {
        out[k] -= cut;
        excess -= cut;
      }
    }
  }
  return out;
}

export function generateWeeklyAdaptivePlan(
  plan: Plan,
  today: string,
  startDate = addDays(today, 1),
): WeeklyAdaptivePlan {
  const attempts = plan.mockStudioAttempts ?? [];
  const summary = computeAnalyticsSummary(attempts, plan.goal, plan.stretch);
  const topicAnalytics = computeTopicAnalytics(attempts);
  const pyqStats = subjectStats(plan);

  const weakMockTopics = topicAnalytics.topicAccuracy.filter(
    (t) => t.accuracy < 75 || t.repeatedWeak,
  );
  const weakPyqs = pyqStats
    .filter((s) => s.attempted > 0 && s.accuracy < 75)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);
  const incompleteTopics = topics.filter((t) => !plan.done[t.id]);

  const focusAreas: string[] = [];
  for (const t of weakMockTopics.slice(0, 2)) focusAreas.push(t.topic);
  for (const p of weakPyqs.slice(0, 2)) {
    if (!focusAreas.includes(p.name)) focusAreas.push(p.name);
  }
  if (focusAreas.length === 0 && incompleteTopics.length > 0) {
    focusAreas.push(groups[incompleteTopics[0].subject]);
  }

  let syllabusCursor = 0;
  let weakCursor = 0;
  let pyqCursor = 0;

  const days: WeeklyDayPlan[] = [];
  for (let d = 0; d < 7; d++) {
    const date = addDays(startDate, d);
    const availableMinutes = date >= plan.exam ? 0 : budget(plan, date);

    if (availableMinutes <= 0) {
      days.push({
        date,
        availableMinutes: 0,
        isRestDay: true,
        items: [],
      });
      continue;
    }

    const rawItems: Omit<WeeklySessionItem, "minutes">[] = [];
    const weights: number[] = [];

    // Slot 1: Weak mock topic or PYQ gap
    if (weakMockTopics.length > 0 && (d % 2 === 0 || weakPyqs.length === 0)) {
      const wm = weakMockTopics[weakCursor % weakMockTopics.length];
      weakCursor++;
      rawItems.push({
        id: `wk-${date}-1`,
        title: `Revise: ${wm.topic}`,
        subject: wm.subject,
        topicId: null,
        category: "weak-mock",
        reason: `Mock accuracy ${wm.accuracy}% (${wm.attempts} attempts).`,
      });
      weights.push(4);
    } else if (weakPyqs.length > 0) {
      const pq = weakPyqs[pyqCursor % weakPyqs.length];
      pyqCursor++;
      rawItems.push({
        id: `wk-${date}-1`,
        title: `PYQ drill: ${pq.name}`,
        subject: pq.name,
        topicId: null,
        category: "pyq-gap",
        reason: `PYQ accuracy ${pq.accuracy}% (${pq.correct}/${pq.attempted}).`,
      });
      weights.push(4);
    }

    // Slot 2: Next incomplete syllabus topic (non-repeating across the week)
    if (syllabusCursor < incompleteTopics.length) {
      const unit = incompleteTopics[syllabusCursor++];
      rawItems.push({
        id: `wk-${date}-2`,
        title: `Complete: ${unit.title}`,
        subject: groups[unit.subject],
        topicId: unit.id,
        category: "syllabus",
        reason: `Next uncompleted unit in ${groups[unit.subject]}.`,
      });
      weights.push(3);
    }

    // Slot 3: Timed mock / review on day 3 or 6 (or if fewer than 2 items)
    if (d === 2 || d === 5 || rawItems.length < 2) {
      rawItems.push({
        id: `wk-${date}-3`,
        title:
          d === 5
            ? "Timed GATE DA Mock & Review"
            : summary.trend === "declining"
              ? "Timed Recovery Practice Set"
              : "Mixed PYQ & Formula Review",
        subject: "Mixed",
        topicId: null,
        category: "mock-review",
        reason:
          d === 5
            ? "Weekly timed benchmark & error log."
            : "Maintain exam speed across subjects.",
      });
      weights.push(d === 5 ? 4 : 2);
    }

    const mins = splitMinutes(availableMinutes, weights);
    const items: WeeklySessionItem[] = rawItems.map((item, idx) => ({
      ...item,
      minutes: mins[idx],
    }));

    days.push({
      date,
      availableMinutes,
      isRestDay: false,
      items,
    });
  }

  return {
    startDate,
    endDate: addDays(startDate, 6),
    totalMinutes: days.reduce((s, day) => s + day.availableMinutes, 0),
    activeDaysCount: days.filter((d) => !d.isRestDay).length,
    restDaysCount: days.filter((d) => d.isRestDay).length,
    trend: summary.trend,
    focusAreas,
    days,
  };
}

export function applyWeeklyPlanToSchedule(
  plan: Plan,
  weekly: WeeklyAdaptivePlan,
): Plan {
  const nextSessions = { ...plan.sessions };
  for (const day of weekly.days) {
    if (day.isRestDay || day.items.length === 0) continue;
    const slots: Slot[] = day.items
      .filter((item) => item.minutes > 0)
      .map((item, idx) => ({
        id: `wk-slot-${day.date}-${idx + 1}`,
        category:
          item.category === "syllabus"
            ? 0
            : item.category === "pyq-gap"
              ? 2
              : 3,
        title: item.title.slice(0, 300),
        minutes: item.minutes,
        links: item.topicId && findTopic(item.topicId) ? [item.topicId] : [],
      }));
    if (slots.length > 0) {
      nextSessions[day.date] = slots;
    }
  }
  return {
    ...plan,
    sessions: nextSessions,
  };
}

import { budget, isDone, type Plan, type Slot, total } from "./planner.ts";
import { addDays } from "./studyRecommendations.ts";
import { type MistakeReason } from "./mockStudio.ts";

export interface RevisionSchedulePreview {
  targetDate: string;
  availableBudget: number;
  existingMinutes: number;
  revisionMinutes: number;
  canFit: boolean;
  preservedSessionsCount: number;
  skippedRestDays: number;
  slot: Slot | null;
}

export function previewRevisionSchedule(
  plan: Plan,
  options: {
    topic: string;
    subject: string;
    reason?: MistakeReason;
    today: string;
    minutes?: number;
  },
): RevisionSchedulePreview {
  const requested = options.minutes ?? 30;
  let skippedRestDays = 0;

  for (let offset = 1; offset <= 14; offset++) {
    const d = addDays(options.today, offset);
    if (d >= plan.exam) break;
    const dayBudget = budget(plan, d);
    if (dayBudget <= 0) {
      skippedRestDays++;
      continue;
    }

    const existing = plan.sessions[d] ?? [];
    const existingMins = total(existing);
    const remaining = Math.max(0, dayBudget - existingMins);
    if (remaining >= 15 && existing.length < 12) {
      const alloc = Math.min(requested, remaining);
      const reasonLabel = options.reason ? ` (${options.reason})` : "";
      return {
        targetDate: d,
        availableBudget: dayBudget,
        existingMinutes: existingMins,
        revisionMinutes: alloc,
        canFit: true,
        preservedSessionsCount: existing.length,
        skippedRestDays,
        slot: {
          id: `rev-${d}-${existing.length + 1}`,
          category: 3,
          title: `Revise ${options.topic}${reasonLabel}`.slice(0, 300),
          minutes: alloc,
          links: [],
        },
      };
    }
  }

  return {
    targetDate: addDays(options.today, 1),
    availableBudget: 0,
    existingMinutes: 0,
    revisionMinutes: 0,
    canFit: false,
    preservedSessionsCount: 0,
    skippedRestDays,
    slot: null,
  };
}

export function applyRevisionBlock(
  plan: Plan,
  preview: RevisionSchedulePreview,
): Plan {
  if (!preview.canFit || !preview.slot) return plan;
  const existing = plan.sessions[preview.targetDate] ?? [];
  const completedOrCustom = existing.filter(
    (s) => isDone(plan, s) || !s.id.startsWith("rev-"),
  );
  const next = [...completedOrCustom, preview.slot];
  if (total(next) > 1440 || next.length > 12) return plan;
  return {
    ...plan,
    sessions: {
      ...plan.sessions,
      [preview.targetDate]: next,
    },
  };
}

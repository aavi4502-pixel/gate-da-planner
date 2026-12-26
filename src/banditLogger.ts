import { type MistakeReason } from "./mockStudio.ts";

export type BanditAction =
  | "worked-example"
  | "easier-drill"
  | "fresh-followup"
  | "delayed-retry";

export interface BanditOutcomeRecord {
  id: string;
  timestamp: string;
  subject: string;
  topic: string;
  sourceQuestionId: string;
  mistakeReason?: MistakeReason;
  actionChosen: BanditAction;
  policyMode: "baseline-rule";
  followUpQuestionId?: string;
  followUpCorrect: boolean | null;
  reward: number | null;
}

export function createBanditOutcome(options: {
  id: string;
  timestamp?: string;
  subject: string;
  topic: string;
  sourceQuestionId: string;
  mistakeReason?: MistakeReason;
  actionChosen: BanditAction;
  followUpQuestionId?: string;
}): BanditOutcomeRecord {
  return {
    id: options.id,
    timestamp: options.timestamp ?? new Date().toISOString(),
    subject: options.subject,
    topic: options.topic,
    sourceQuestionId: options.sourceQuestionId,
    mistakeReason: options.mistakeReason,
    actionChosen: options.actionChosen,
    policyMode: "baseline-rule",
    followUpQuestionId: options.followUpQuestionId,
    followUpCorrect: null,
    reward: null,
  };
}

export function resolveFollowUpOutcome(
  logs: BanditOutcomeRecord[],
  followUpQuestionId: string,
  isCorrect: boolean,
): BanditOutcomeRecord[] {
  let updated = false;
  return logs.map((entry) => {
    if (
      !updated &&
      entry.followUpQuestionId === followUpQuestionId &&
      entry.followUpCorrect === null
    ) {
      updated = true;
      return {
        ...entry,
        followUpCorrect: isCorrect,
        reward: isCorrect ? 1 : 0,
      };
    }
    return entry;
  });
}

export function summarizeBanditOutcomes(logs: BanditOutcomeRecord[]): {
  total: number;
  resolved: number;
  pending: number;
  byAction: {
    action: BanditAction;
    count: number;
    resolved: number;
    avgReward: number | null;
  }[];
} {
  const actions: BanditAction[] = [
    "worked-example",
    "easier-drill",
    "fresh-followup",
    "delayed-retry",
  ];
  const byAction = actions.map((action) => {
    const matching = logs.filter((l) => l.actionChosen === action);
    const resolvedItems = matching.filter((l) => l.reward !== null);
    const avgReward =
      resolvedItems.length > 0
        ? Math.round(
            (resolvedItems.reduce((s, x) => s + (x.reward ?? 0), 0) /
              resolvedItems.length) *
              100,
          ) / 100
        : null;
    return {
      action,
      count: matching.length,
      resolved: resolvedItems.length,
      avgReward,
    };
  });

  const resolved = logs.filter((l) => l.followUpCorrect !== null).length;
  return {
    total: logs.length,
    resolved,
    pending: logs.length - resolved,
    byAction: byAction.filter((b) => b.count > 0),
  };
}

import { type MistakeReason } from "./mockStudio.ts";

export type InterventionAction =
  | "worked-example"
  | "easier-drill"
  | "delayed-retry";

export type BanditAction = InterventionAction | "fresh-followup";

export type AttributionStatus = "linked" | "unlinked" | "legacy";

export interface BanditOutcomeRecord {
  id: string;
  interventionId?: string;
  attributionStatus?: AttributionStatus;
  timestamp: string;
  followUpTimestamp?: string;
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

export function isInterventionAction(
  action: BanditAction,
): action is InterventionAction {
  return (
    action === "worked-example" ||
    action === "easier-drill" ||
    action === "delayed-retry"
  );
}

export function getRecordAttributionStatus(
  rec: BanditOutcomeRecord,
): AttributionStatus {
  if (rec.actionChosen === "fresh-followup") {
    return rec.attributionStatus === "unlinked" ? "unlinked" : "legacy";
  }
  if (rec.attributionStatus === "linked" && rec.interventionId) {
    return "linked";
  }
  if (rec.attributionStatus === "unlinked") {
    return "unlinked";
  }
  if (rec.interventionId) {
    return "linked";
  }
  return "legacy";
}

export function createBanditOutcome(options: {
  id: string;
  interventionId?: string;
  attributionStatus?: AttributionStatus;
  timestamp?: string;
  subject: string;
  topic: string;
  sourceQuestionId: string;
  mistakeReason?: MistakeReason;
  actionChosen: BanditAction;
  followUpQuestionId?: string;
}): BanditOutcomeRecord {
  const isIntervention = isInterventionAction(options.actionChosen);
  const interventionId = isIntervention
    ? (options.interventionId ?? options.id)
    : options.interventionId;
  const attributionStatus: AttributionStatus =
    options.attributionStatus ?? (isIntervention ? "linked" : "unlinked");

  return {
    id: options.id,
    ...(interventionId ? { interventionId } : {}),
    attributionStatus,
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

export function attachFollowUpToIntervention(
  logs: BanditOutcomeRecord[],
  options: {
    interventionId: string;
    followUpQuestionId: string;
  },
): BanditOutcomeRecord[] {
  let attached = false;
  return logs.map((entry) => {
    if (
      !attached &&
      entry.interventionId === options.interventionId &&
      isInterventionAction(entry.actionChosen) &&
      !entry.followUpQuestionId &&
      entry.followUpCorrect === null
    ) {
      attached = true;
      return {
        ...entry,
        attributionStatus: "linked",
        followUpQuestionId: options.followUpQuestionId,
      };
    }
    return entry;
  });
}

export function resolveFollowUpOutcome(
  logs: BanditOutcomeRecord[],
  followUpQuestionId: string,
  isCorrect: boolean,
  options?: {
    interventionId?: string;
    followUpTimestamp?: string;
  },
): BanditOutcomeRecord[] {
  const ts = options?.followUpTimestamp ?? new Date().toISOString();
  let updated = false;

  if (options?.interventionId) {
    return logs.map((entry) => {
      if (
        !updated &&
        entry.interventionId === options.interventionId &&
        entry.followUpQuestionId === followUpQuestionId &&
        entry.followUpCorrect === null
      ) {
        updated = true;
        return {
          ...entry,
          followUpCorrect: isCorrect,
          reward: isCorrect ? 1 : 0,
          followUpTimestamp: ts,
        };
      }
      return entry;
    });
  }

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
        followUpTimestamp: ts,
      };
    }
    return entry;
  });
}

export function summarizeBanditOutcomes(logs: BanditOutcomeRecord[]): {
  total: number;
  resolved: number;
  pending: number;
  linked: number;
  unlinkedOrLegacy: number;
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
    "delayed-retry",
    "fresh-followup",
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
  const linked = logs.filter(
    (l) => getRecordAttributionStatus(l) === "linked",
  ).length;
  return {
    total: logs.length,
    resolved,
    pending: logs.length - resolved,
    linked,
    unlinkedOrLegacy: logs.length - linked,
    byAction: byAction.filter((b) => b.count > 0),
  };
}

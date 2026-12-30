import {
  getRecordAttributionStatus,
  type BanditOutcomeRecord,
  type InterventionAction,
} from "./banditLogger.ts";

export const MIN_FRESH_OUTCOMES_FOR_COMPARISON = 10;

export type LearningOutcomeDateRange = "all" | "7d" | "30d";

export interface LearningOutcomeFilters {
  subject: string;
  topic: string;
  dateRange: LearningOutcomeDateRange;
}

export interface ActivityOutcomeStats {
  action: InterventionAction;
  label: string;
  recordedAttempts: number;
  freshFollowUpCount: number;
  resolvedFreshFollowUpCount: number;
  repeatedFollowUpCount: number;
  freshFollowUpCorrectCount: number;
  freshFollowUpCorrectnessRate: number | null;
  rewardSampleCount: number;
  averageReward: number | null;
  subjects: string[];
  topics: string[];
  hasEnoughData: boolean;
  statusMessage: string;
}

export interface LearningOutcomesSummary {
  policyMode: "baseline-rule";
  policyLabel: string;
  totalRecords: number;
  linkedRecordsCount: number;
  unlinkedRecordsCount: number;
  legacyRecordsCount: number;
  unlinkedOrLegacyCount: number;
  totalFreshFollowUps: number;
  totalResolvedFreshFollowUps: number;
  totalRepeatedFollowUps: number;
  activities: ActivityOutcomeStats[];
  eligibleForComparisonCount: number;
  comparisonReady: boolean;
  recommendedActivity: InterventionAction | null;
  comparisonMessage: string;
}

const ACTION_LABELS: Record<InterventionAction, string> = {
  "worked-example": "Worked Example",
  "easier-drill": "Easier Drill",
  "delayed-retry": "Delayed Retry",
};

const INTERVENTION_ACTIONS: InterventionAction[] = [
  "worked-example",
  "easier-drill",
  "delayed-retry",
];

function shiftDateDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function filterBanditOutcomes(
  logs: BanditOutcomeRecord[],
  filters: Partial<LearningOutcomeFilters>,
  referenceDate: string,
): BanditOutcomeRecord[] {
  const subject = filters.subject ?? "All";
  const topic = filters.topic ?? "All";
  const dateRange = filters.dateRange ?? "all";
  const cutoff =
    dateRange === "7d"
      ? shiftDateDays(referenceDate, -6)
      : dateRange === "30d"
        ? shiftDateDays(referenceDate, -29)
        : null;

  return logs.filter((rec) => {
    if (subject !== "All" && rec.subject !== subject) return false;
    if (topic !== "All" && rec.topic !== topic) return false;
    if (cutoff) {
      const recDate = rec.timestamp.slice(0, 10);
      if (recDate < cutoff || recDate > referenceDate) return false;
    }
    return true;
  });
}

export function classifyFreshFollowUps(
  logs: BanditOutcomeRecord[],
): Map<string, { isFreshFollowUp: boolean; isRepeatedFollowUp: boolean }> {
  const chronological = [...logs].sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp),
  );
  const seenQuestionIds = new Set<string>();
  const result = new Map<
    string,
    { isFreshFollowUp: boolean; isRepeatedFollowUp: boolean }
  >();

  for (const rec of chronological) {
    let isFreshFollowUp = false;
    let isRepeatedFollowUp = false;

    if (rec.followUpQuestionId) {
      if (
        rec.followUpQuestionId === rec.sourceQuestionId ||
        seenQuestionIds.has(rec.followUpQuestionId)
      ) {
        isRepeatedFollowUp = true;
      } else {
        isFreshFollowUp = true;
      }
    }

    result.set(rec.id, { isFreshFollowUp, isRepeatedFollowUp });

    seenQuestionIds.add(rec.sourceQuestionId);
    if (rec.followUpQuestionId) {
      seenQuestionIds.add(rec.followUpQuestionId);
    }
  }

  return result;
}

export function computeLearningOutcomes(
  logs: BanditOutcomeRecord[],
  filters: Partial<LearningOutcomeFilters> = {},
  referenceDate: string = new Date().toISOString().slice(0, 10),
): LearningOutcomesSummary {
  const filtered = filterBanditOutcomes(logs, filters, referenceDate);

  const linkedRecords = filtered.filter(
    (r) => getRecordAttributionStatus(r) === "linked",
  );
  const unlinkedRecordsCount = filtered.filter(
    (r) => getRecordAttributionStatus(r) === "unlinked",
  ).length;
  const legacyRecordsCount = filtered.filter(
    (r) => getRecordAttributionStatus(r) === "legacy",
  ).length;

  const freshness = classifyFreshFollowUps(linkedRecords);

  const activities: ActivityOutcomeStats[] = INTERVENTION_ACTIONS.map(
    (action) => {
      const matching = linkedRecords.filter((r) => r.actionChosen === action);
      const freshRecords = matching.filter(
        (r) => freshness.get(r.id)?.isFreshFollowUp,
      );
      const repeatedRecords = matching.filter(
        (r) => freshness.get(r.id)?.isRepeatedFollowUp,
      );
      const resolvedFresh = freshRecords.filter(
        (r) => r.followUpCorrect !== null,
      );
      const freshCorrectCount = resolvedFresh.filter(
        (r) => r.followUpCorrect === true,
      ).length;
      const freshFollowUpCorrectnessRate =
        resolvedFresh.length > 0
          ? Math.round((freshCorrectCount / resolvedFresh.length) * 1000) / 10
          : null;

      const rewardSamples = matching.filter((r) => r.reward !== null);
      const averageReward =
        rewardSamples.length > 0
          ? Math.round(
              (rewardSamples.reduce((sum, r) => sum + (r.reward ?? 0), 0) /
                rewardSamples.length) *
                100,
            ) / 100
          : null;

      const subjects = Array.from(new Set(matching.map((r) => r.subject)));
      const topics = Array.from(new Set(matching.map((r) => r.topic)));
      const hasEnoughData =
        resolvedFresh.length >= MIN_FRESH_OUTCOMES_FOR_COMPARISON;

      return {
        action,
        label: ACTION_LABELS[action],
        recordedAttempts: matching.length,
        freshFollowUpCount: freshRecords.length,
        resolvedFreshFollowUpCount: resolvedFresh.length,
        repeatedFollowUpCount: repeatedRecords.length,
        freshFollowUpCorrectCount: freshCorrectCount,
        freshFollowUpCorrectnessRate,
        rewardSampleCount: rewardSamples.length,
        averageReward,
        subjects,
        topics,
        hasEnoughData,
        statusMessage: hasEnoughData
          ? `Ready for comparison (n = ${resolvedFresh.length})`
          : "Not enough data yet",
      };
    },
  );

  const eligible = activities.filter((a) => a.hasEnoughData);
  const comparisonReady = eligible.length >= 2;

  let recommendedActivity: InterventionAction | null = null;
  let comparisonMessage =
    "No winning activity recommended yet — at least two activities each need 10 linked resolved fresh follow-up outcomes.";

  if (comparisonReady) {
    const sorted = [...eligible].sort((a, b) => {
      const rateDiff =
        (b.freshFollowUpCorrectnessRate ?? 0) -
        (a.freshFollowUpCorrectnessRate ?? 0);
      if (rateDiff !== 0) return rateDiff;
      return (b.averageReward ?? 0) - (a.averageReward ?? 0);
    });
    const best = sorted[0];
    recommendedActivity = best.action;
    comparisonMessage = `Highest observed linked fresh follow-up correctness under baseline logging: ${best.label} (${best.freshFollowUpCorrectnessRate}% across n = ${best.resolvedFreshFollowUpCount} linked fresh follow-ups).`;
  }

  return {
    policyMode: "baseline-rule",
    policyLabel: "Baseline rule-based policy (not trained RL)",
    totalRecords: filtered.length,
    linkedRecordsCount: linkedRecords.length,
    unlinkedRecordsCount,
    legacyRecordsCount,
    unlinkedOrLegacyCount: unlinkedRecordsCount + legacyRecordsCount,
    totalFreshFollowUps: activities.reduce(
      (s, a) => s + a.freshFollowUpCount,
      0,
    ),
    totalResolvedFreshFollowUps: activities.reduce(
      (s, a) => s + a.resolvedFreshFollowUpCount,
      0,
    ),
    totalRepeatedFollowUps: activities.reduce(
      (s, a) => s + a.repeatedFollowUpCount,
      0,
    ),
    activities,
    eligibleForComparisonCount: eligible.length,
    comparisonReady,
    recommendedActivity,
    comparisonMessage,
  };
}

export function buildFilteredOutcomesExport(
  logs: BanditOutcomeRecord[],
  filters: Partial<LearningOutcomeFilters>,
  referenceDate: string,
): string {
  const filtered = filterBanditOutcomes(logs, filters, referenceDate).map(
    (r) => ({
      id: r.id,
      ...(r.interventionId ? { interventionId: r.interventionId } : {}),
      attributionStatus: getRecordAttributionStatus(r),
      timestamp: r.timestamp,
      ...(r.followUpTimestamp ? { followUpTimestamp: r.followUpTimestamp } : {}),
      subject: r.subject,
      topic: r.topic,
      sourceQuestionId: r.sourceQuestionId,
      ...(r.mistakeReason ? { mistakeReason: r.mistakeReason } : {}),
      actionChosen: r.actionChosen,
      policyMode: r.policyMode,
      ...(r.followUpQuestionId
        ? { followUpQuestionId: r.followUpQuestionId }
        : {}),
      followUpCorrect: r.followUpCorrect,
      reward: r.reward,
    }),
  );
  return JSON.stringify(filtered, null, 2);
}

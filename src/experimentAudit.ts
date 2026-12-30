import {
  EXPERIMENT_ACTIVITIES,
  EXPERIMENT_ACTIVITY_LABELS,
  type ExperimentActivity,
  type ExperimentFilters,
  type ExperimentOutcomeRecord,
  filterExperimentLogs,
  MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
} from "./experimentMode.ts";

export const AUDIT_EXPORT_SCHEMA = "gate-da-experiment-audit";
export const AUDIT_EXPORT_VERSION = 1;

export type ExclusionReason =
  | "unlinked-or-legacy"
  | "pending-outcome"
  | "duplicate-or-non-fresh"
  | "invalid-timestamp"
  | "invalid-response-time";

export interface ExcludedExperimentRecord {
  id: string;
  selectedActivity: ExperimentActivity;
  timestamp: string;
  attributionStatus: string;
  reasons: ExclusionReason[];
  explanation: string;
}

export interface TrialBlockAudit {
  blockIndex: number;
  seed: string;
  counts: Record<ExperimentActivity, number>;
  totalInBlock: number;
  isBalanced: boolean;
}

export interface AuditedActivityStats {
  activity: ExperimentActivity;
  label: string;
  assignedCount: number;
  validCount: number;
  correctCount: number;
  correctnessRate: number | null;
  wilsonCi95: { low: number; high: number } | null;
  isExploratory: boolean;
  responseTimeCount: number;
  missingResponseTimeCount: number;
  averageResponseTimeSeconds: number | null;
  medianResponseTimeSeconds: number | null;
  subjects: string[];
  topics: string[];
}

export interface ExperimentDataQualityReport {
  totalRecords: number;
  validRecordsCount: number;
  excludedRecordsCount: number;
  linkedCount: number;
  unlinkedCount: number;
  legacyCount: number;
  pendingCount: number;
  resolvedCount: number;
  uniqueFreshCount: number;
  duplicateOrNonFreshCount: number;
  missingResponseTimeCount: number;
  invalidResponseTimeCount: number;
  invalidTimestampCount: number;
  blocks: TrialBlockAudit[];
  balancedBlocksCount: number;
  unbalancedBlocksCount: number;
  activities: AuditedActivityStats[];
  subjectCounts: Record<string, number>;
  sharedTopics: string[];
  canCompareDescriptively: boolean;
  descriptiveBestActivity: ExperimentActivity | null;
  comparisonMessage: string;
  observationalDisclaimer: string;
  validRecords: ExperimentOutcomeRecord[];
  excludedRecords: ExcludedExperimentRecord[];
}

function isValidIsoTimestamp(ts: string | undefined): boolean {
  if (!ts || typeof ts !== "string") return false;
  const parsed = Date.parse(ts);
  return !Number.isNaN(parsed);
}

/**
 * Wilson score 95% confidence interval for binomial proportion (returned in 0..100%).
 * Only appropriate when sample size n >= 10.
 */
export function wilsonScoreCi95(
  successes: number,
  n: number,
): { low: number; high: number } | null {
  if (n < MIN_EXPERIMENT_OUTCOMES_PER_GROUP || successes < 0 || successes > n) {
    return null;
  }
  const z = 1.959963984540054;
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half =
    (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;
  return {
    low: Math.round(Math.max(0, center - half) * 1000) / 10,
    high: Math.round(Math.min(1, center + half) * 1000) / 10,
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const val =
    sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  return Math.round(val * 10) / 10;
}

export function auditExperimentData(
  logs: ExperimentOutcomeRecord[],
  filters: Partial<ExperimentFilters> = {},
  referenceDate: string = new Date().toISOString().slice(0, 10),
): ExperimentDataQualityReport {
  const filtered = filterExperimentLogs(logs, filters, referenceDate);
  const chronological = [...filtered].sort((a, b) =>
    String(a.timestamp ?? "").localeCompare(String(b.timestamp ?? "")),
  );

  let linkedCount = 0;
  let unlinkedCount = 0;
  let legacyCount = 0;
  let pendingCount = 0;
  let resolvedCount = 0;
  let uniqueFreshCount = 0;
  let duplicateOrNonFreshCount = 0;
  let missingResponseTimeCount = 0;
  let invalidResponseTimeCount = 0;
  let invalidTimestampCount = 0;

  const seenFollowUps = new Set<string>();
  const validRecords: ExperimentOutcomeRecord[] = [];
  const excludedRecords: ExcludedExperimentRecord[] = [];

  // Block-level balance tracking
  const blockMap = new Map<string, TrialBlockAudit>();

  for (const rec of chronological) {
    const reasons: ExclusionReason[] = [];
    const explanations: string[] = [];

    const hasValidLink =
      rec.attributionStatus === "linked" &&
      typeof rec.interventionId === "string" &&
      rec.interventionId.trim().length > 0 &&
      typeof rec.experimentId === "string" &&
      rec.experimentId.trim().length > 0 &&
      rec.assignmentMode === "balanced-seeded";

    if (hasValidLink) {
      linkedCount++;
    } else if (!rec.attributionStatus || !rec.experimentId) {
      legacyCount++;
      reasons.push("unlinked-or-legacy");
      explanations.push(
        "Legacy or incomplete attribution record (not inferred or repaired).",
      );
    } else {
      unlinkedCount++;
      reasons.push("unlinked-or-legacy");
      explanations.push(
        "Unlinked attribution status or missing intervention/experiment ID.",
      );
    }

    if (rec.followUpCorrect === null) {
      pendingCount++;
      reasons.push("pending-outcome");
      explanations.push("Follow-up outcome is pending (not yet submitted).");
    } else {
      resolvedCount++;
    }

    const isDuplicateFollowUp =
      !rec.isFreshFollowUp ||
      rec.followUpQuestionId === rec.sourceQuestionId ||
      seenFollowUps.has(rec.followUpQuestionId);

    if (isDuplicateFollowUp) {
      duplicateOrNonFreshCount++;
      reasons.push("duplicate-or-non-fresh");
      explanations.push(
        "Duplicate or non-fresh follow-up question ID excluded to prevent repeat-exposure bias.",
      );
    } else {
      uniqueFreshCount++;
    }
    if (rec.followUpQuestionId) {
      seenFollowUps.add(rec.followUpQuestionId);
    }
    if (rec.sourceQuestionId) {
      seenFollowUps.add(rec.sourceQuestionId);
    }

    const tsValid =
      isValidIsoTimestamp(rec.timestamp) &&
      (rec.followUpTimestamp === undefined ||
        (isValidIsoTimestamp(rec.followUpTimestamp) &&
          Date.parse(rec.followUpTimestamp) >= Date.parse(rec.timestamp)));
    if (!tsValid) {
      invalidTimestampCount++;
      reasons.push("invalid-timestamp");
      explanations.push("Missing or out-of-order ISO timestamp.");
    }

    if (rec.responseTimeSeconds !== null && rec.responseTimeSeconds !== undefined) {
      if (
        typeof rec.responseTimeSeconds !== "number" ||
        !Number.isFinite(rec.responseTimeSeconds) ||
        rec.responseTimeSeconds < 0
      ) {
        invalidResponseTimeCount++;
        reasons.push("invalid-response-time");
        explanations.push("Invalid negative or non-finite response time.");
      }
    } else if (rec.followUpCorrect !== null && hasValidLink && !isDuplicateFollowUp) {
      missingResponseTimeCount++;
    }

    // Track balanced-seed block counts
    const blockIdx = Math.floor(Math.max(0, rec.trialIndex ?? 0) / 3);
    const seedKey = rec.seed || "default";
    const blockKey = `${seedKey}::${blockIdx}`;
    if (!blockMap.has(blockKey)) {
      blockMap.set(blockKey, {
        blockIndex: blockIdx,
        seed: seedKey,
        counts: {
          "worked-example": 0,
          "easier-drill": 0,
          "delayed-retry": 0,
        },
        totalInBlock: 0,
        isBalanced: false,
      });
    }
    const blk = blockMap.get(blockKey)!;
    if (EXPERIMENT_ACTIVITIES.includes(rec.selectedActivity)) {
      blk.counts[rec.selectedActivity]++;
      blk.totalInBlock++;
    }

    if (reasons.length === 0) {
      validRecords.push(rec);
    } else {
      excludedRecords.push({
        id: rec.id,
        selectedActivity: rec.selectedActivity,
        timestamp: rec.timestamp,
        attributionStatus: rec.attributionStatus ?? "legacy",
        reasons,
        explanation: explanations.join(" "),
      });
    }
  }

  const blocks = Array.from(blockMap.values()).map((b) => ({
    ...b,
    isBalanced:
      b.counts["worked-example"] === 1 &&
      b.counts["easier-drill"] === 1 &&
      b.counts["delayed-retry"] === 1 &&
      b.totalInBlock === 3,
  }));
  const balancedBlocksCount = blocks.filter((b) => b.isBalanced).length;
  const unbalancedBlocksCount = blocks.length - balancedBlocksCount;

  const subjectCounts: Record<string, number> = {};
  for (const r of validRecords) {
    subjectCounts[r.subject] = (subjectCounts[r.subject] ?? 0) + 1;
  }

  const activities: AuditedActivityStats[] = EXPERIMENT_ACTIVITIES.map(
    (activity) => {
      const assigned = chronological.filter(
        (r) => r.selectedActivity === activity,
      );
      const valid = validRecords.filter((r) => r.selectedActivity === activity);
      const correctCount = valid.filter((r) => r.followUpCorrect === true).length;
      const correctnessRate =
        valid.length > 0
          ? Math.round((correctCount / valid.length) * 1000) / 10
          : null;
      const wilsonCi95 = wilsonScoreCi95(correctCount, valid.length);
      const times = valid
        .map((r) => r.responseTimeSeconds)
        .filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t >= 0);
      const missingRt = valid.length - times.length;
      const avgRt =
        times.length > 0
          ? Math.round(
              (times.reduce((s, t) => s + t, 0) / times.length) * 10,
            ) / 10
          : null;

      return {
        activity,
        label: EXPERIMENT_ACTIVITY_LABELS[activity],
        assignedCount: assigned.length,
        validCount: valid.length,
        correctCount,
        correctnessRate,
        wilsonCi95,
        isExploratory: valid.length < MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
        responseTimeCount: times.length,
        missingResponseTimeCount: missingRt,
        averageResponseTimeSeconds: avgRt,
        medianResponseTimeSeconds: median(times),
        subjects: Array.from(new Set(valid.map((r) => r.subject))),
        topics: Array.from(new Set(valid.map((r) => r.topic))),
      };
    },
  );

  const qualified = activities.filter(
    (a) => a.validCount >= MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
  );
  let sharedTopics: string[] = [];
  if (qualified.length >= 2) {
    const topicSets = qualified.map((a) => new Set(a.topics));
    sharedTopics = Array.from(topicSets[0]).filter((t) =>
      topicSets.every((s) => s.has(t)),
    );
  }

  const counts = qualified.map((a) => a.validCount);
  const minCount = counts.length > 0 ? Math.min(...counts) : 0;
  const maxCount = counts.length > 0 ? Math.max(...counts) : 0;
  const groupSizesBalanced =
    qualified.length >= 2 &&
    maxCount - minCount <= Math.max(2, Math.ceil(minCount * 0.5));

  const canCompareDescriptively =
    qualified.length >= 2 &&
    sharedTopics.length > 0 &&
    groupSizesBalanced &&
    unbalancedBlocksCount === 0;

  let descriptiveBestActivity: ExperimentActivity | null = null;
  let comparisonMessage =
    "No best activity is named: groups require at least 10 valid linked fresh outcomes per compared activity, balanced trial blocks, and shared topic coverage.";

  if (canCompareDescriptively) {
    const sorted = [...qualified].sort(
      (a, b) => (b.correctnessRate ?? 0) - (a.correctnessRate ?? 0),
    );
    const best = sorted[0];
    descriptiveBestActivity = best.activity;
    comparisonMessage = `Descriptive observation only (cannot establish causal effectiveness): ${best.label} had the highest observed correctness rate (${best.correctnessRate}%, n = ${best.validCount}${best.wilsonCi95 ? `, 95% Wilson CI ${best.wilsonCi95.low}%–${best.wilsonCi95.high}%` : ""}) across shared topic(s): ${sharedTopics.join(", ")}.`;
  }

  return {
    totalRecords: filtered.length,
    validRecordsCount: validRecords.length,
    excludedRecordsCount: excludedRecords.length,
    linkedCount,
    unlinkedCount,
    legacyCount,
    pendingCount,
    resolvedCount,
    uniqueFreshCount,
    duplicateOrNonFreshCount,
    missingResponseTimeCount,
    invalidResponseTimeCount,
    invalidTimestampCount,
    blocks,
    balancedBlocksCount,
    unbalancedBlocksCount,
    activities,
    subjectCounts,
    sharedTopics,
    canCompareDescriptively,
    descriptiveBestActivity,
    comparisonMessage,
    observationalDisclaimer:
      "Single-student observational data only (baseline rule-based planner active, not a trained RL model). Cannot establish causal effectiveness.",
    validRecords,
    excludedRecords,
  };
}

export function buildAuditedExperimentExport(
  logs: ExperimentOutcomeRecord[],
  filters: Partial<ExperimentFilters> = {},
  referenceDate: string = new Date().toISOString().slice(0, 10),
): string {
  const report = auditExperimentData(logs, filters, referenceDate);
  const sanitizeRecord = (r: ExperimentOutcomeRecord) => ({
    id: r.id,
    experimentId: r.experimentId,
    interventionId: r.interventionId,
    seed: r.seed,
    trialIndex: r.trialIndex,
    subject: r.subject,
    topic: r.topic,
    selectedActivity: r.selectedActivity,
    policyMode: r.policyMode,
    assignmentMode: r.assignmentMode,
    attributionStatus: r.attributionStatus,
    baselineRecentAccuracy: r.baselineRecentAccuracy,
    baselineAttemptCount: r.baselineAttemptCount,
    sourceQuestionId: r.sourceQuestionId,
    followUpQuestionId: r.followUpQuestionId,
    timestamp: r.timestamp,
    isFreshFollowUp: r.isFreshFollowUp,
    followUpCorrect: r.followUpCorrect,
    ...(r.followUpTimestamp ? { followUpTimestamp: r.followUpTimestamp } : {}),
    responseTimeSeconds: r.responseTimeSeconds,
  });

  return JSON.stringify(
    {
      schema: AUDIT_EXPORT_SCHEMA,
      version: AUDIT_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      policyMode: "baseline-rule",
      disclaimer: report.observationalDisclaimer,
      summary: {
        totalRecords: report.totalRecords,
        validRecordsCount: report.validRecordsCount,
        excludedRecordsCount: report.excludedRecordsCount,
        linkedCount: report.linkedCount,
        unlinkedCount: report.unlinkedCount,
        legacyCount: report.legacyCount,
        pendingCount: report.pendingCount,
        resolvedCount: report.resolvedCount,
        uniqueFreshCount: report.uniqueFreshCount,
        duplicateOrNonFreshCount: report.duplicateOrNonFreshCount,
        missingResponseTimeCount: report.missingResponseTimeCount,
        invalidResponseTimeCount: report.invalidResponseTimeCount,
        invalidTimestampCount: report.invalidTimestampCount,
        balancedBlocksCount: report.balancedBlocksCount,
        unbalancedBlocksCount: report.unbalancedBlocksCount,
        sharedTopics: report.sharedTopics,
        canCompareDescriptively: report.canCompareDescriptively,
        descriptiveBestActivity: report.descriptiveBestActivity,
        activities: report.activities,
      },
      validRecords: report.validRecords.map(sanitizeRecord),
      excludedRecords: report.excludedRecords,
    },
    null,
    2,
  );
}

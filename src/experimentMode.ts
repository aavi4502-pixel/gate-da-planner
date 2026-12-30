import { DRILL_BANK, type MockQuestion } from "./mockQuestions.ts";
import { type Plan } from "./planner.ts";
import { TUTOR_NOTES, type ReviewStatus } from "./tutorNotes.ts";

export type ExperimentActivity =
  | "worked-example"
  | "easier-drill"
  | "delayed-retry";

export const EXPERIMENT_ACTIVITIES: ExperimentActivity[] = [
  "worked-example",
  "easier-drill",
  "delayed-retry",
];

export const EXPERIMENT_ACTIVITY_LABELS: Record<ExperimentActivity, string> = {
  "worked-example": "Worked Example",
  "easier-drill": "Easier Drill",
  "delayed-retry": "Delayed Retry",
};

export const MIN_EXPERIMENT_OUTCOMES_PER_GROUP = 10;

export type ExperimentDateRange = "all" | "7d" | "30d";

export interface ExperimentFilters {
  subject: string;
  topic: string;
  dateRange: ExperimentDateRange;
}

export interface ExperimentOutcomeRecord {
  id: string;
  experimentId: string;
  interventionId: string;
  seed: string;
  trialIndex: number;
  subject: string;
  topic: string;
  selectedActivity: ExperimentActivity;
  policyMode: "baseline-rule";
  assignmentMode: "balanced-seeded";
  attributionStatus: "linked" | "unlinked";
  baselineRecentAccuracy: number | null;
  baselineAttemptCount: number;
  sourceQuestionId: string;
  followUpQuestionId: string;
  timestamp: string;
  isFreshFollowUp: boolean;
  followUpCorrect: boolean | null;
  followUpTimestamp?: string;
  responseTimeSeconds: number | null;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Assigns an activity using balanced 3-trial blocks with deterministic seeded permutation.
 * Every block of 3 consecutive trials assigns worked-example, easier-drill, and delayed-retry once each.
 */
export function assignBalancedActivity(
  seed: string,
  trialIndex: number,
): ExperimentActivity {
  const safeIndex = Math.max(0, Math.floor(trialIndex));
  const blockIndex = Math.floor(safeIndex / EXPERIMENT_ACTIVITIES.length);
  const posInBlock = safeIndex % EXPERIMENT_ACTIVITIES.length;
  const rng = mulberry32(hashSeed(`${seed || "default"}:${blockIndex}`));
  const block = [...EXPERIMENT_ACTIVITIES];
  for (let i = block.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = block[i];
    block[i] = block[j];
    block[j] = tmp;
  }
  return block[posInBlock];
}

export function getReviewedDrillQuestions(
  reviewOverrides: Record<string, ReviewStatus> = {},
): MockQuestion[] {
  const reviewedIds = new Set(
    TUTOR_NOTES.filter((note) => {
      const status = reviewOverrides[note.id] ?? note.reviewStatus;
      return status === "reviewed";
    }).map((note) => note.drillQuestionId),
  );
  return DRILL_BANK.filter((q) => !q.paperId && reviewedIds.has(q.id));
}

export function collectUsedQuestionIds(plan: Plan): Set<string> {
  const used = new Set<string>();
  for (const b of plan.banditLogs ?? []) {
    used.add(b.sourceQuestionId);
    if (b.followUpQuestionId) used.add(b.followUpQuestionId);
  }
  for (const e of plan.experimentLogs ?? []) {
    used.add(e.sourceQuestionId);
    used.add(e.followUpQuestionId);
  }
  return used;
}

export function selectExperimentPair(options: {
  subject?: string;
  topic?: string;
  usedQuestionIds: Set<string>;
  reviewOverrides?: Record<string, ReviewStatus>;
}): {
  sourceQuestion: MockQuestion;
  followUpQuestion: MockQuestion;
  sameTopic: boolean;
} | null {
  const reviewed = getReviewedDrillQuestions(options.reviewOverrides);
  const bySubject =
    options.subject && options.subject !== "All" && options.subject !== "Mixed"
      ? reviewed.filter((q) => q.subject === options.subject)
      : reviewed;

  const byTopic =
    options.topic && options.topic !== "All"
      ? bySubject.filter((q) => q.topic === options.topic)
      : bySubject;

  const candidatePool = byTopic.length >= 2 ? byTopic : bySubject;
  const unusedFollowUps = candidatePool.filter(
    (q) => !options.usedQuestionIds.has(q.id),
  );
  if (unusedFollowUps.length === 0) return null;

  // Prefer followup-stage questions as the fresh follow-up, and beginner/worked as source
  const followUpQuestion =
    unusedFollowUps.find((q) => q.drillLevel === "followup") ??
    unusedFollowUps[0];

  const sameTopicPool = candidatePool.filter(
    (q) =>
      q.id !== followUpQuestion.id &&
      q.subject === followUpQuestion.subject &&
      q.topic === followUpQuestion.topic,
  );
  const sourcePool =
    sameTopicPool.length > 0
      ? sameTopicPool
      : candidatePool.filter((q) => q.id !== followUpQuestion.id);

  if (sourcePool.length === 0) return null;

  const sourceQuestion =
    sourcePool.find((q) => q.drillLevel === "beginner") ??
    sourcePool.find((q) => q.drillLevel === "worked") ??
    sourcePool[0];

  return {
    sourceQuestion,
    followUpQuestion,
    sameTopic: sourceQuestion.topic === followUpQuestion.topic,
  };
}

export function computeBaselineContext(plan: Plan): {
  baselineRecentAccuracy: number | null;
  baselineAttemptCount: number;
} {
  const studio = plan.mockStudioAttempts ?? [];
  const pyqs = plan.pyqs ?? [];
  const baselineAttemptCount = studio.length + pyqs.length;
  if (baselineAttemptCount === 0) {
    return { baselineRecentAccuracy: null, baselineAttemptCount: 0 };
  }

  const recentStudio = studio.slice(-5);
  const recentPyqs = pyqs.slice(-5);
  const percentages: number[] = [];
  for (const s of recentStudio) {
    if (s.maxMarks > 0) {
      percentages.push(Math.max(0, Math.min(100, (s.rawMarks / s.maxMarks) * 100)));
    }
  }
  for (const p of recentPyqs) {
    if (
      typeof p.attempted === "number" &&
      p.attempted > 0 &&
      typeof p.correct === "number"
    ) {
      percentages.push(
        Math.max(0, Math.min(100, (p.correct / p.attempted) * 100)),
      );
    }
  }
  if (percentages.length === 0) {
    return { baselineRecentAccuracy: null, baselineAttemptCount };
  }
  const avg = percentages.reduce((sum, x) => sum + x, 0) / percentages.length;
  return {
    baselineRecentAccuracy: Math.round(avg * 10) / 10,
    baselineAttemptCount,
  };
}

export function createExperimentRecord(options: {
  id: string;
  experimentId: string;
  interventionId: string;
  seed: string;
  trialIndex: number;
  subject: string;
  topic: string;
  selectedActivity: ExperimentActivity;
  attributionStatus?: "linked" | "unlinked";
  baselineRecentAccuracy: number | null;
  baselineAttemptCount: number;
  sourceQuestionId: string;
  followUpQuestionId: string;
  timestamp?: string;
  isFreshFollowUp: boolean;
}): ExperimentOutcomeRecord {
  return {
    id: options.id,
    experimentId: options.experimentId,
    interventionId: options.interventionId,
    seed: options.seed,
    trialIndex: options.trialIndex,
    subject: options.subject,
    topic: options.topic,
    selectedActivity: options.selectedActivity,
    policyMode: "baseline-rule",
    assignmentMode: "balanced-seeded",
    attributionStatus: options.attributionStatus ?? "linked",
    baselineRecentAccuracy: options.baselineRecentAccuracy,
    baselineAttemptCount: options.baselineAttemptCount,
    sourceQuestionId: options.sourceQuestionId,
    followUpQuestionId: options.followUpQuestionId,
    timestamp: options.timestamp ?? new Date().toISOString(),
    isFreshFollowUp: options.isFreshFollowUp,
    followUpCorrect: null,
    responseTimeSeconds: null,
  };
}

export interface QuestionResponseTimerState {
  questionId: string | null;
  startedAtMs: number | null;
  accumulatedMs: number;
}

export const EMPTY_QUESTION_TIMER: QuestionResponseTimerState = {
  questionId: null,
  startedAtMs: null,
  accumulatedMs: 0,
};

export function startQuestionTimer(
  questionId: string,
  nowMs: number,
): QuestionResponseTimerState {
  return {
    questionId,
    startedAtMs: nowMs,
    accumulatedMs: 0,
  };
}

export function pauseQuestionTimer(
  timer: QuestionResponseTimerState,
  nowMs: number,
): QuestionResponseTimerState {
  if (timer.startedAtMs === null) return timer;
  return {
    ...timer,
    startedAtMs: null,
    accumulatedMs: timer.accumulatedMs + Math.max(0, nowMs - timer.startedAtMs),
  };
}

export function resumeQuestionTimer(
  timer: QuestionResponseTimerState,
  questionId: string,
  nowMs: number,
): QuestionResponseTimerState {
  if (timer.questionId !== questionId) {
    return startQuestionTimer(questionId, nowMs);
  }
  if (timer.startedAtMs !== null) return timer;
  return {
    ...timer,
    startedAtMs: nowMs,
  };
}

export function finalizeQuestionResponseTime(
  timer: QuestionResponseTimerState,
  options: {
    questionId: string;
    isAnswered: boolean;
    nowMs: number;
  },
): number | null {
  if (!options.isAnswered) return null;
  if (timer.questionId !== options.questionId) return null;
  if (timer.startedAtMs === null && timer.accumulatedMs <= 0) return null;
  const activeMs =
    timer.startedAtMs !== null ? Math.max(0, options.nowMs - timer.startedAtMs) : 0;
  const totalMs = timer.accumulatedMs + activeMs;
  if (totalMs <= 0) return 0;
  return Math.round((totalMs / 1000) * 10) / 10;
}

export function resolveExperimentOutcome(
  logs: ExperimentOutcomeRecord[],
  options: {
    interventionId: string;
    followUpQuestionId: string;
    isCorrect: boolean;
    responseTimeSeconds: number | null;
    followUpTimestamp?: string;
  },
): ExperimentOutcomeRecord[] {
  let updated = false;
  const ts = options.followUpTimestamp ?? new Date().toISOString();
  return logs.map((rec) => {
    if (
      !updated &&
      rec.interventionId === options.interventionId &&
      rec.followUpQuestionId === options.followUpQuestionId &&
      rec.followUpCorrect === null
    ) {
      updated = true;
      return {
        ...rec,
        followUpCorrect: options.isCorrect,
        followUpTimestamp: ts,
        responseTimeSeconds: options.responseTimeSeconds,
      };
    }
    return rec;
  });
}

function shiftDateDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function filterExperimentLogs(
  logs: ExperimentOutcomeRecord[],
  filters: Partial<ExperimentFilters>,
  referenceDate: string,
): ExperimentOutcomeRecord[] {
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

export interface ExperimentActivityStats {
  activity: ExperimentActivity;
  label: string;
  assignedCount: number;
  completedFreshCount: number;
  correctCount: number;
  correctnessRate: number | null;
  responseTimeCount: number;
  averageResponseTimeSeconds: number | null;
  subjects: string[];
  topics: string[];
  hasEnoughData: boolean;
}

export interface ExperimentSummary {
  policyNote: string;
  totalFilteredRecords: number;
  pendingCount: number;
  unlinkedOrNonFreshCount: number;
  activities: ExperimentActivityStats[];
  sharedTopics: string[];
  isBalancedForDescriptiveComparison: boolean;
  descriptiveBestActivity: ExperimentActivity | null;
  comparisonMessage: string;
}

export function computeExperimentSummary(
  logs: ExperimentOutcomeRecord[],
  filters: Partial<ExperimentFilters> = {},
  referenceDate: string = new Date().toISOString().slice(0, 10),
): ExperimentSummary {
  const filtered = filterExperimentLogs(logs, filters, referenceDate);

  const pendingCount = filtered.filter((r) => r.followUpCorrect === null).length;
  const unlinkedOrNonFreshCount = filtered.filter(
    (r) => r.attributionStatus !== "linked" || !r.isFreshFollowUp,
  ).length;

  const validCompleted = filtered.filter(
    (r) =>
      r.attributionStatus === "linked" &&
      r.isFreshFollowUp &&
      r.followUpCorrect !== null,
  );

  const activities: ExperimentActivityStats[] = EXPERIMENT_ACTIVITIES.map(
    (activity) => {
      const assigned = filtered.filter((r) => r.selectedActivity === activity);
      const completed = validCompleted.filter(
        (r) => r.selectedActivity === activity,
      );
      const correctCount = completed.filter(
        (r) => r.followUpCorrect === true,
      ).length;
      const correctnessRate =
        completed.length > 0
          ? Math.round((correctCount / completed.length) * 1000) / 10
          : null;
      const withTime = completed.filter(
        (r) => typeof r.responseTimeSeconds === "number",
      );
      const averageResponseTimeSeconds =
        withTime.length > 0
          ? Math.round(
              (withTime.reduce(
                (s, r) => s + (r.responseTimeSeconds ?? 0),
                0,
              ) /
                withTime.length) *
                10,
            ) / 10
          : null;

      return {
        activity,
        label: EXPERIMENT_ACTIVITY_LABELS[activity],
        assignedCount: assigned.length,
        completedFreshCount: completed.length,
        correctCount,
        correctnessRate,
        responseTimeCount: withTime.length,
        averageResponseTimeSeconds,
        subjects: Array.from(new Set(completed.map((r) => r.subject))),
        topics: Array.from(new Set(completed.map((r) => r.topic))),
        hasEnoughData: completed.length >= MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
      };
    },
  );

  const qualified = activities.filter((a) => a.hasEnoughData);
  let sharedTopics: string[] = [];
  if (qualified.length >= 2) {
    const topicSets = qualified.map((a) => new Set(a.topics));
    sharedTopics = Array.from(topicSets[0]).filter((t) =>
      topicSets.every((s) => s.has(t)),
    );
  }

  const counts = qualified.map((a) => a.completedFreshCount);
  const minCount = counts.length > 0 ? Math.min(...counts) : 0;
  const maxCount = counts.length > 0 ? Math.max(...counts) : 0;
  const groupSizesBalanced =
    qualified.length >= 2 &&
    maxCount - minCount <= Math.max(2, Math.ceil(minCount * 0.5));

  const isBalancedForDescriptiveComparison =
    qualified.length >= 2 && sharedTopics.length > 0 && groupSizesBalanced;

  let descriptiveBestActivity: ExperimentActivity | null = null;
  let comparisonMessage =
    "Not enough balanced data for a descriptive comparison — each compared activity needs at least 10 linked fresh outcomes and coverage across the same topics.";

  if (isBalancedForDescriptiveComparison) {
    const sorted = [...qualified].sort(
      (a, b) => (b.correctnessRate ?? 0) - (a.correctnessRate ?? 0),
    );
    const best = sorted[0];
    descriptiveBestActivity = best.activity;
    comparisonMessage = `Observational & descriptive comparison only (not a causal proof or trained RL policy): ${best.label} had the highest observed correctness rate (${best.correctnessRate}%, n = ${best.completedFreshCount}) across shared topic(s): ${sharedTopics.join(", ")}.`;
  }

  return {
    policyNote:
      "Optional balanced experiment mode (observational & descriptive only; baseline rule-based planner remains active, not a trained RL policy).",
    totalFilteredRecords: filtered.length,
    pendingCount,
    unlinkedOrNonFreshCount,
    activities,
    sharedTopics,
    isBalancedForDescriptiveComparison,
    descriptiveBestActivity,
    comparisonMessage,
  };
}

export function buildFilteredExperimentExport(
  logs: ExperimentOutcomeRecord[],
  filters: Partial<ExperimentFilters>,
  referenceDate: string,
): string {
  const filtered = filterExperimentLogs(logs, filters, referenceDate).map(
    (r) => ({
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
    }),
  );
  return JSON.stringify(filtered, null, 2);
}

export interface StagedExperimentTrial {
  seed: string;
  trialIndex: number;
  selectedActivity: ExperimentActivity;
  sourceQuestion: MockQuestion;
  followUpQuestion: MockQuestion;
  sameTopic: boolean;
  baselineRecentAccuracy: number | null;
  baselineAttemptCount: number;
}

export function previewNextExperimentTrial(
  plan: Plan,
  options: {
    seed: string;
    subject?: string;
    topic?: string;
    reviewOverrides?: Record<string, ReviewStatus>;
  },
): StagedExperimentTrial | null {
  const used = collectUsedQuestionIds(plan);
  const pair = selectExperimentPair({
    subject: options.subject,
    topic: options.topic,
    usedQuestionIds: used,
    reviewOverrides: options.reviewOverrides,
  });
  if (!pair) return null;

  const logs = plan.experimentLogs ?? [];
  const trialIndex = logs.length;
  const cleanSeed = options.seed.trim() || "gate-da-exp-1";
  const selectedActivity = assignBalancedActivity(cleanSeed, trialIndex);
  const baseline = computeBaselineContext(plan);

  return {
    seed: cleanSeed,
    trialIndex,
    selectedActivity,
    sourceQuestion: pair.sourceQuestion,
    followUpQuestion: pair.followUpQuestion,
    sameTopic: pair.sameTopic,
    baselineRecentAccuracy: baseline.baselineRecentAccuracy,
    baselineAttemptCount: baseline.baselineAttemptCount,
  };
}

/**
 * Idempotently records a new experiment trial. Prevents duplicate starts
 * for the same interventionId or followUpQuestionId.
 */
export function commitExperimentTrial(
  logs: ExperimentOutcomeRecord[],
  record: ExperimentOutcomeRecord,
): ExperimentOutcomeRecord[] {
  const alreadyExists = logs.some(
    (l) =>
      l.interventionId === record.interventionId ||
      (l.followUpQuestionId === record.followUpQuestionId &&
        l.attributionStatus === "linked"),
  );
  if (alreadyExists) return logs;
  return [...logs, record];
}

/**
 * Marks a pending trial as unlinked (abandoned) without guessing or deleting history,
 * so it is excluded from valid comparisons and does not block new trials.
 */
export function abandonExperimentTrial(
  logs: ExperimentOutcomeRecord[],
  interventionId: string,
): ExperimentOutcomeRecord[] {
  return logs.map((l) =>
    l.interventionId === interventionId && l.followUpCorrect === null
      ? { ...l, attributionStatus: "unlinked" }
      : l,
  );
}

export interface TopicCollectionProgress {
  topic: string;
  subject: string;
  completedByActivity: Record<ExperimentActivity, number>;
  pendingCount: number;
  excludedCount: number;
  isSharedAcrossActivities: boolean;
}

export interface CollectionProgressReport {
  byActivity: {
    activity: ExperimentActivity;
    label: string;
    completed: number;
    pending: number;
    excluded: number;
    target: number;
  }[];
  byTopic: TopicCollectionProgress[];
  sharedTopicsCount: number;
  isExploratory: boolean;
  progressMessage: string;
}

export function computeCollectionProgress(
  logs: ExperimentOutcomeRecord[],
): CollectionProgressReport {
  const isExcluded = (r: ExperimentOutcomeRecord) =>
    r.attributionStatus !== "linked" || !r.isFreshFollowUp;

  const byActivity = EXPERIMENT_ACTIVITIES.map((activity) => {
    const matching = logs.filter((r) => r.selectedActivity === activity);
    const excluded = matching.filter(isExcluded).length;
    const completed = matching.filter(
      (r) => !isExcluded(r) && r.followUpCorrect !== null,
    ).length;
    const pending = matching.filter(
      (r) => !isExcluded(r) && r.followUpCorrect === null,
    ).length;
    return {
      activity,
      label: EXPERIMENT_ACTIVITY_LABELS[activity],
      completed,
      pending,
      excluded,
      target: MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
    };
  });

  const topicMap = new Map<string, TopicCollectionProgress>();
  for (const r of logs) {
    if (!topicMap.has(r.topic)) {
      topicMap.set(r.topic, {
        topic: r.topic,
        subject: r.subject,
        completedByActivity: {
          "worked-example": 0,
          "easier-drill": 0,
          "delayed-retry": 0,
        },
        pendingCount: 0,
        excludedCount: 0,
        isSharedAcrossActivities: false,
      });
    }
    const entry = topicMap.get(r.topic)!;
    if (isExcluded(r)) {
      entry.excludedCount++;
    } else if (r.followUpCorrect === null) {
      entry.pendingCount++;
    } else {
      entry.completedByActivity[r.selectedActivity]++;
    }
  }

  const byTopic = Array.from(topicMap.values()).map((t) => {
    const coveredActivities = EXPERIMENT_ACTIVITIES.filter(
      (act) => t.completedByActivity[act] > 0,
    ).length;
    return {
      ...t,
      isSharedAcrossActivities: coveredActivities >= 2,
    };
  });

  const sharedTopicsCount = byTopic.filter(
    (t) => t.isSharedAcrossActivities,
  ).length;
  const activitiesAtTarget = byActivity.filter(
    (a) => a.completed >= MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
  ).length;
  const isExploratory = activitiesAtTarget < 2 || sharedTopicsCount === 0;

  return {
    byActivity,
    byTopic,
    sharedTopicsCount,
    isExploratory,
    progressMessage: isExploratory
      ? `Exploratory collection phase: each compared activity needs at least ${MIN_EXPERIMENT_OUTCOMES_PER_GROUP} completed linked fresh outcomes and shared topic coverage before descriptive comparison.`
      : `Minimum data and shared-topic coverage reached (${sharedTopicsCount} shared topic(s)); comparisons remain observational and descriptive only.`,
  };
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  attachFollowUpToIntervention,
  createBanditOutcome,
  resolveFollowUpOutcome,
} from "../src/banditLogger.ts";
import { parseBackup, serialize } from "../src/backup.ts";
import { initial } from "../src/planner.ts";
import {
  buildFilteredOutcomesExport,
  computeLearningOutcomes,
  MIN_FRESH_OUTCOMES_FOR_COMPARISON,
} from "../src/learningOutcomes.ts";

function makeLinkedRecord(overrides) {
  return {
    ...createBanditOutcome({
      id: overrides.id ?? "rec-1",
      interventionId: overrides.interventionId ?? `int-${overrides.id ?? "1"}`,
      attributionStatus: "linked",
      timestamp: overrides.timestamp ?? "2026-12-25T10:00:00.000Z",
      subject: overrides.subject ?? "Machine Learning",
      topic: overrides.topic ?? "Classification metrics",
      sourceQuestionId: overrides.sourceQuestionId ?? "src-1",
      actionChosen: overrides.actionChosen ?? "worked-example",
      followUpQuestionId: overrides.followUpQuestionId,
    }),
    followUpTimestamp: overrides.followUpTimestamp,
    followUpCorrect: overrides.followUpCorrect ?? null,
    reward: overrides.reward ?? null,
  };
}

describe("learningOutcomes", () => {
  it("attributes fresh follow-up results to the originating intervention activity", () => {
    const started = createBanditOutcome({
      id: "r1",
      interventionId: "int-r1",
      timestamp: "2026-12-25T09:00:00.000Z",
      subject: "Machine Learning",
      topic: "Classification metrics",
      sourceQuestionId: "ml-1",
      actionChosen: "worked-example",
    });
    const attached = attachFollowUpToIntervention([started], {
      interventionId: "int-r1",
      followUpQuestionId: "ml-2",
    });
    const resolved = resolveFollowUpOutcome(attached, "ml-2", true, {
      interventionId: "int-r1",
      followUpTimestamp: "2026-12-25T09:10:00.000Z",
    });

    const delayed = makeLinkedRecord({
      id: "r2",
      interventionId: "int-r2",
      subject: "Algorithms",
      topic: "Sorting",
      sourceQuestionId: "alg-1",
      actionChosen: "delayed-retry",
      followUpQuestionId: "alg-2",
      followUpTimestamp: "2026-12-25T10:10:00.000Z",
      followUpCorrect: false,
      reward: 0,
    });

    const summary = computeLearningOutcomes([...resolved, delayed], {}, "2026-12-26");
    assert.equal(summary.policyMode, "baseline-rule");
    assert.equal(summary.linkedRecordsCount, 2);
    assert.equal(summary.unlinkedOrLegacyCount, 0);
    assert.equal(summary.totalFreshFollowUps, 2);
    assert.equal(summary.totalResolvedFreshFollowUps, 2);

    const worked = summary.activities.find((a) => a.action === "worked-example");
    assert.equal(worked?.recordedAttempts, 1);
    assert.equal(worked?.freshFollowUpCorrectnessRate, 100);
    assert.equal(worked?.averageReward, 1);
    assert.deepEqual(worked?.subjects, ["Machine Learning"]);

    const retry = summary.activities.find((a) => a.action === "delayed-retry");
    assert.equal(retry?.recordedAttempts, 1);
    assert.equal(retry?.freshFollowUpCorrectnessRate, 0);
    assert.equal(retry?.averageReward, 0);
    assert.deepEqual(retry?.topics, ["Sorting"]);
  });

  it("preserves legacy and unlinked records and excludes them from per-activity comparisons", () => {
    const legacy = {
      id: "leg-1",
      timestamp: "2026-12-20T10:00:00.000Z",
      subject: "DBMS",
      topic: "Normalization",
      sourceQuestionId: "dbms-1",
      actionChosen: "fresh-followup",
      policyMode: "baseline-rule",
      followUpQuestionId: "dbms-2",
      followUpCorrect: true,
      reward: 1,
    };
    const unlinked = createBanditOutcome({
      id: "unl-1",
      attributionStatus: "unlinked",
      timestamp: "2026-12-25T10:00:00.000Z",
      subject: "Algorithms",
      topic: "Graphs",
      sourceQuestionId: "alg-10",
      actionChosen: "fresh-followup",
      followUpQuestionId: "alg-11",
    });
    const linked = makeLinkedRecord({
      id: "lnk-1",
      subject: "Machine Learning",
      topic: "SVM",
      sourceQuestionId: "ml-10",
      actionChosen: "worked-example",
      followUpQuestionId: "ml-11",
      followUpCorrect: true,
      reward: 1,
    });

    const summary = computeLearningOutcomes([legacy, unlinked, linked], {}, "2026-12-26");
    assert.equal(summary.totalRecords, 3);
    assert.equal(summary.linkedRecordsCount, 1);
    assert.equal(summary.legacyRecordsCount, 1);
    assert.equal(summary.unlinkedRecordsCount, 1);
    assert.equal(summary.unlinkedOrLegacyCount, 2);
    assert.equal(summary.totalFreshFollowUps, 1);

    const worked = summary.activities.find((a) => a.action === "worked-example");
    assert.equal(worked?.recordedAttempts, 1);
    assert.equal(worked?.resolvedFreshFollowUpCount, 1);
  });

  it("excludes duplicate/repeated follow-up questions from fresh counts", () => {
    const records = [
      makeLinkedRecord({
        id: "f1",
        timestamp: "2026-12-24T10:00:00.000Z",
        sourceQuestionId: "q1",
        actionChosen: "worked-example",
        followUpQuestionId: "q2",
        followUpCorrect: true,
        reward: 1,
      }),
      makeLinkedRecord({
        id: "f2",
        timestamp: "2026-12-25T10:00:00.000Z",
        sourceQuestionId: "q3",
        actionChosen: "worked-example",
        followUpQuestionId: "q2",
        followUpCorrect: false,
        reward: 0,
      }),
    ];

    const summary = computeLearningOutcomes(records, {}, "2026-12-26");
    assert.equal(summary.totalFreshFollowUps, 1);
    assert.equal(summary.totalRepeatedFollowUps, 1);
    const worked = summary.activities.find((a) => a.action === "worked-example");
    assert.equal(worked?.freshFollowUpCorrectnessRate, 100);
    assert.equal(worked?.resolvedFreshFollowUpCount, 1);
  });

  it("blocks winning activity recommendation until at least two originating activities reach 10 linked fresh outcomes", () => {
    const tenWorkedExamples = Array.from(
      { length: MIN_FRESH_OUTCOMES_FOR_COMPARISON },
      (_, idx) =>
        makeLinkedRecord({
          id: `we-${idx}`,
          timestamp: `2026-12-20T10:0${idx}:00.000Z`,
          sourceQuestionId: `s-${idx}`,
          actionChosen: "worked-example",
          followUpQuestionId: `fu-${idx}`,
          followUpCorrect: idx < 8,
          reward: idx < 8 ? 1 : 0,
        }),
    );

    const nineDelayedRetries = Array.from(
      { length: MIN_FRESH_OUTCOMES_FOR_COMPARISON - 1 },
      (_, idx) =>
        makeLinkedRecord({
          id: `dr-${idx}`,
          timestamp: `2026-12-21T10:0${idx}:00.000Z`,
          sourceQuestionId: `s2-${idx}`,
          actionChosen: "delayed-retry",
          followUpQuestionId: `fu2-${idx}`,
          followUpCorrect: true,
          reward: 1,
        }),
    );

    const notReady = computeLearningOutcomes(
      [...tenWorkedExamples, ...nineDelayedRetries],
      {},
      "2026-12-26",
    );
    assert.equal(notReady.comparisonReady, false);
    assert.equal(notReady.recommendedActivity, null);
    assert.equal(
      notReady.activities.find((a) => a.action === "delayed-retry")?.statusMessage,
      "Not enough data yet",
    );

    const tenthDelayedRetry = makeLinkedRecord({
      id: "dr-9",
      timestamp: "2026-12-21T10:15:00.000Z",
      sourceQuestionId: "s2-9",
      actionChosen: "delayed-retry",
      followUpQuestionId: "fu2-9",
      followUpCorrect: true,
      reward: 1,
    });

    const ready = computeLearningOutcomes(
      [...tenWorkedExamples, ...nineDelayedRetries, tenthDelayedRetry],
      {},
      "2026-12-26",
    );
    assert.equal(ready.comparisonReady, true);
    assert.equal(ready.eligibleForComparisonCount, 2);
    assert.equal(ready.recommendedActivity, "delayed-retry");
  });

  it("filters by subject, topic, and date range, exports privacy-safe fields, and round-trips backup without affecting official mocks", () => {
    const plan = {
      ...structuredClone(initial),
      mocks: [
        {
          id: "official-1",
          date: "2026-12-25",
          name: "Paper A — Attempt #1",
          score: 54.5,
          notes: "Paper A baseline",
        },
      ],
      banditLogs: [
        makeLinkedRecord({
          id: "b-1",
          interventionId: "int-b1",
          timestamp: "2026-12-25T10:00:00.000Z",
          subject: "DBMS",
          topic: "Indexing",
          sourceQuestionId: "q1",
          actionChosen: "worked-example",
          followUpQuestionId: "q2",
          followUpTimestamp: "2026-12-25T10:05:00.000Z",
          followUpCorrect: true,
          reward: 1,
        }),
      ],
    };

    const exportJson = buildFilteredOutcomesExport(
      plan.banditLogs,
      { subject: "DBMS", topic: "Indexing", dateRange: "7d" },
      "2026-12-26",
    );
    const exported = JSON.parse(exportJson);
    assert.equal(exported.length, 1);
    assert.equal(exported[0].interventionId, "int-b1");
    assert.equal(exported[0].attributionStatus, "linked");
    assert.equal("name" in exported[0], false);
    assert.equal("email" in exported[0], false);

    const restored = parseBackup(serialize(plan));
    assert.equal(restored.banditLogs?.length, 1);
    assert.equal(restored.banditLogs?.[0].interventionId, "int-b1");
    assert.equal(restored.mocks.length, 1);
    assert.equal(restored.mocks[0].score, 54.5);
  });
});

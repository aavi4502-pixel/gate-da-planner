import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";
import {
  applyRevisionBlock,
  previewRevisionSchedule,
} from "../src/mockRevisionScheduler.ts";
import {
  assignBalancedActivity,
  buildFilteredExperimentExport,
  collectUsedQuestionIds,
  computeBaselineContext,
  computeExperimentSummary,
  createExperimentRecord,
  EMPTY_QUESTION_TIMER,
  finalizeQuestionResponseTime,
  getReviewedDrillQuestions,
  MIN_EXPERIMENT_OUTCOMES_PER_GROUP,
  pauseQuestionTimer,
  resolveExperimentOutcome,
  resumeQuestionTimer,
  selectExperimentPair,
  startQuestionTimer,
} from "../src/experimentMode.ts";

describe("experimentMode", () => {
  it("assigns balanced 3-trial blocks deterministically from a seed", () => {
    const seq1 = [0, 1, 2, 3, 4, 5].map((i) =>
      assignBalancedActivity("seed-alpha", i),
    );
    const seq2 = [0, 1, 2, 3, 4, 5].map((i) =>
      assignBalancedActivity("seed-alpha", i),
    );
    assert.deepEqual(seq1, seq2);

    // Every 3-trial block contains all 3 activities exactly once
    assert.deepEqual(new Set(seq1.slice(0, 3)), new Set(["worked-example", "easier-drill", "delayed-retry"]));
    assert.deepEqual(new Set(seq1.slice(3, 6)), new Set(["worked-example", "easier-drill", "delayed-retry"]));
  });

  it("selects only reviewed drills, prefers same-topic pairs, and never repeats used follow-ups", () => {
    const reviewed = getReviewedDrillQuestions();
    assert.ok(reviewed.length >= 71);
    assert.equal(reviewed.some((q) => Boolean(q.paperId)), false);

    // Excluding a draft-overridden note removes that drill from eligibility
    const withDraftOverride = getReviewedDrillQuestions({
      "note-ps-1": "draft",
    });
    assert.equal(
      withDraftOverride.some((q) => q.id === "drill-ps-1"),
      false,
    );

    const used = new Set();
    const pair1 = selectExperimentPair({
      subject: "Machine Learning",
      topic: "Classification metrics",
      usedQuestionIds: used,
    });
    assert.ok(pair1);
    assert.equal(pair1.sameTopic, true);
    assert.notEqual(pair1.sourceQuestion.id, pair1.followUpQuestion.id);

    // Mark follow-up as used; next pair must not repeat it
    used.add(pair1.followUpQuestion.id);
    const pair2 = selectExperimentPair({
      subject: "Machine Learning",
      topic: "Classification metrics",
      usedQuestionIds: used,
    });
    if (pair2) {
      assert.notEqual(pair2.followUpQuestion.id, pair1.followUpQuestion.id);
    }
  });

  it("records baseline context, links delayed-retry across schedule/backup, and resolves once", () => {
    const plan = {
      ...structuredClone(initial),
      mocks: [
        {
          id: "m1",
          date: "2026-12-25",
          name: "Paper A — Attempt #1",
          score: 56,
          notes: "Baseline",
        },
      ],
      pyqs: [
        {
          id: "p1",
          date: "2026-12-25",
          subject: "Machine Learning",
          name: "ML Set 1",
          year: 2025,
          attempted: 10,
          correct: 8,
          score: 8,
          total: 10,
          notes: "",
        },
      ],
    };

    const baseline = computeBaselineContext(plan);
    assert.equal(baseline.baselineAttemptCount, 1);
    assert.equal(baseline.baselineRecentAccuracy, 80);

    const rec = createExperimentRecord({
      id: "exp-rec-1",
      experimentId: "exp-gate-da-exp-1",
      interventionId: "expint-1",
      seed: "gate-da-exp-1",
      trialIndex: 0,
      subject: "Machine Learning",
      topic: "Classification metrics",
      selectedActivity: "delayed-retry",
      baselineRecentAccuracy: baseline.baselineRecentAccuracy,
      baselineAttemptCount: baseline.baselineAttemptCount,
      sourceQuestionId: "drill-ml-1",
      followUpQuestionId: "drill-ml-2",
      timestamp: "2026-12-26T10:00:00.000Z",
      isFreshFollowUp: true,
    });

    const preview = previewRevisionSchedule(plan, {
      topic: rec.topic,
      subject: rec.subject,
      today: "2026-12-26",
      interventionId: rec.interventionId,
      experimentId: rec.experimentId,
      sourceQuestionId: rec.sourceQuestionId,
    });
    assert.equal(preview.canFit, true);
    assert.equal(preview.slot?.experimentId, rec.experimentId);
    assert.equal(preview.slot?.interventionId, rec.interventionId);

    const scheduledPlan = {
      ...applyRevisionBlock(plan, preview),
      experimentLogs: [rec],
    };
    const restored = parseBackup(serialize(scheduledPlan));
    assert.equal(restored.experimentLogs?.length, 1);
    assert.equal(collectUsedQuestionIds(restored).has("drill-ml-2"), true);

    const resolved = resolveExperimentOutcome(restored.experimentLogs ?? [], {
      interventionId: "expint-1",
      followUpQuestionId: "drill-ml-2",
      isCorrect: true,
      responseTimeSeconds: 42,
      followUpTimestamp: "2026-12-27T09:00:00.000Z",
    });
    // Duplicate submission must not overwrite
    const afterDup = resolveExperimentOutcome(resolved, {
      interventionId: "expint-1",
      followUpQuestionId: "drill-ml-2",
      isCorrect: false,
      responseTimeSeconds: 99,
      followUpTimestamp: "2026-12-27T09:05:00.000Z",
    });
    assert.equal(afterDup[0].followUpCorrect, true);
    assert.equal(afterDup[0].responseTimeSeconds, 42);

    // Official mocks & targets remain untouched
    assert.equal(restored.mocks.length, 1);
    assert.equal(restored.mocks[0].score, 56);
    assert.equal(restored.goal, 50);
    assert.equal(restored.stretch, 60);
  });

  it("gates descriptive comparison on >= 10 linked fresh outcomes AND shared topic coverage, and excludes missing/unlinked data", () => {
    const makeCompleted = (id, idx, activity, topic, correct) => ({
      ...createExperimentRecord({
        id,
        experimentId: "exp-1",
        interventionId: `int-${id}`,
        seed: "s1",
        trialIndex: idx,
        subject: "Machine Learning",
        topic,
        selectedActivity: activity,
        baselineRecentAccuracy: 70,
        baselineAttemptCount: 2,
        sourceQuestionId: `src-${id}`,
        followUpQuestionId: `fu-${id}`,
        timestamp: "2026-12-25T10:00:00.000Z",
        isFreshFollowUp: true,
      }),
      followUpCorrect: correct,
      followUpTimestamp: "2026-12-25T10:05:00.000Z",
      responseTimeSeconds: 30,
    });

    // 10 worked-example on Topic A, 10 easier-drill on Topic B (no shared topic!) -> blocked
    const disjointTopics = [
      ...Array.from({ length: MIN_EXPERIMENT_OUTCOMES_PER_GROUP }, (_, i) =>
        makeCompleted(`we-${i}`, i, "worked-example", "Topic A", true),
      ),
      ...Array.from({ length: MIN_EXPERIMENT_OUTCOMES_PER_GROUP }, (_, i) =>
        makeCompleted(`ed-${i}`, i + 10, "easier-drill", "Topic B", false),
      ),
    ];
    const disjointSummary = computeExperimentSummary(
      disjointTopics,
      {},
      "2026-12-26",
    );
    assert.equal(disjointSummary.isBalancedForDescriptiveComparison, false);
    assert.equal(disjointSummary.descriptiveBestActivity, null);

    // Now 10 easier-drill on Topic A + 1 pending + 1 unlinked -> balanced & shared topic!
    const sharedTopics = [
      ...Array.from({ length: MIN_EXPERIMENT_OUTCOMES_PER_GROUP }, (_, i) =>
        makeCompleted(`we-${i}`, i, "worked-example", "Topic A", i < 9),
      ),
      ...Array.from({ length: MIN_EXPERIMENT_OUTCOMES_PER_GROUP }, (_, i) =>
        makeCompleted(`ed-${i}`, i + 10, "easier-drill", "Topic A", i < 6),
      ),
      createExperimentRecord({
        id: "pending-1",
        experimentId: "exp-1",
        interventionId: "int-pending",
        seed: "s1",
        trialIndex: 20,
        subject: "Machine Learning",
        topic: "Topic A",
        selectedActivity: "delayed-retry",
        baselineRecentAccuracy: 70,
        baselineAttemptCount: 2,
        sourceQuestionId: "src-p",
        followUpQuestionId: "fu-p",
        timestamp: "2026-12-25T10:00:00.000Z",
        isFreshFollowUp: true,
      }),
      {
        ...makeCompleted("unl-1", 21, "delayed-retry", "Topic A", true),
        attributionStatus: "unlinked",
      },
    ];

    const readySummary = computeExperimentSummary(
      sharedTopics,
      {},
      "2026-12-26",
    );
    assert.equal(readySummary.pendingCount, 1);
    assert.equal(readySummary.unlinkedOrNonFreshCount, 1);
    assert.equal(readySummary.isBalancedForDescriptiveComparison, true);
    assert.equal(readySummary.descriptiveBestActivity, "worked-example");
    assert.ok(
      readySummary.comparisonMessage.includes(
        "Observational & descriptive comparison only",
      ),
    );
  });

  it("exports filtered experiment JSON without PII and rejects malformed experiment backups", () => {
    const rec = {
      ...createExperimentRecord({
        id: "exp-export-1",
        experimentId: "exp-1",
        interventionId: "int-exp-1",
        seed: "s1",
        trialIndex: 0,
        subject: "Algorithms",
        topic: "Sorting",
        selectedActivity: "worked-example",
        baselineRecentAccuracy: null,
        baselineAttemptCount: 0,
        sourceQuestionId: "alg-1",
        followUpQuestionId: "alg-2",
        timestamp: "2026-12-25T10:00:00.000Z",
        isFreshFollowUp: true,
      }),
      followUpCorrect: true,
      responseTimeSeconds: 25,
    };

    const exported = JSON.parse(
      buildFilteredExperimentExport(
        [rec],
        { subject: "Algorithms", dateRange: "7d" },
        "2026-12-26",
      ),
    );
    assert.equal(exported.length, 1);
    assert.equal("name" in exported[0], false);
    assert.equal("email" in exported[0], false);
    assert.equal("answerText" in exported[0], false);

    const badBackup = JSON.stringify({
      ...JSON.parse(serialize(structuredClone(initial))),
      experimentLogs: [{ id: "bad", selectedActivity: "unknown" }],
    });
    assert.throws(() => parseBackup(badBackup));
  });

  it("measures per-question response time accurately across known duration, pause/resume, reload, skipped question, and duplicate submit", () => {
    // 1. Known duration with pause (e.g. 8.0s active + 30s paused on review + 4.5s active = 12.5s)
    let timer = startQuestionTimer("drill-ml-lr-3", 1000);
    timer = pauseQuestionTimer(timer, 9000); // +8000ms
    timer = resumeQuestionTimer(timer, "drill-ml-lr-3", 39000); // 30s paused
    const knownDuration = finalizeQuestionResponseTime(timer, {
      questionId: "drill-ml-lr-3",
      isAnswered: true,
      nowMs: 43500, // +4500ms -> total 12500ms = 12.5s
    });
    assert.equal(knownDuration, 12.5);

    // 2. Question change resets timer rather than leaking previous question's elapsed time
    const switchedTimer = resumeQuestionTimer(timer, "drill-ml-other", 50000);
    assert.equal(switchedTimer.questionId, "drill-ml-other");
    assert.equal(switchedTimer.accumulatedMs, 0);

    // 3. Browser reload loses in-memory timer -> returns null (unavailable), never total mock duration
    const reloadDuration = finalizeQuestionResponseTime(EMPTY_QUESTION_TIMER, {
      questionId: "drill-ml-lr-3",
      isAnswered: true,
      nowMs: 999999,
    });
    assert.equal(reloadDuration, null);

    // 4. Skipped (unanswered) question -> returns null
    const skippedDuration = finalizeQuestionResponseTime(timer, {
      questionId: "drill-ml-lr-3",
      isAnswered: false,
      nowMs: 43500,
    });
    assert.equal(skippedDuration, null);

    // 5. Duplicate submit does not overwrite recorded responseTimeSeconds or correctness
    const baseRec = createExperimentRecord({
      id: "rt-1",
      experimentId: "exp-rt",
      interventionId: "int-rt-1",
      seed: "s1",
      trialIndex: 0,
      subject: "Machine Learning",
      topic: "Linear & logistic regression",
      selectedActivity: "worked-example",
      baselineRecentAccuracy: null,
      baselineAttemptCount: 0,
      sourceQuestionId: "drill-ml-lr-1",
      followUpQuestionId: "drill-ml-lr-3",
      timestamp: "2026-12-26T10:00:00.000Z",
      isFreshFollowUp: true,
    });
    const resolvedOnce = resolveExperimentOutcome([baseRec], {
      interventionId: "int-rt-1",
      followUpQuestionId: "drill-ml-lr-3",
      isCorrect: true,
      responseTimeSeconds: knownDuration,
      followUpTimestamp: "2026-12-26T10:00:15.000Z",
    });
    const resolvedDuplicate = resolveExperimentOutcome(resolvedOnce, {
      interventionId: "int-rt-1",
      followUpQuestionId: "drill-ml-lr-3",
      isCorrect: false,
      responseTimeSeconds: 912,
      followUpTimestamp: "2026-12-26T10:15:00.000Z",
    });
    assert.equal(resolvedDuplicate[0].followUpCorrect, true);
    assert.equal(resolvedDuplicate[0].responseTimeSeconds, 12.5);

    // 6. Average response time uses only valid linked fresh-follow-up response times and shows sample count
    const rec2 = {
      ...createExperimentRecord({
        id: "rt-2",
        experimentId: "exp-rt",
        interventionId: "int-rt-2",
        seed: "s1",
        trialIndex: 1,
        subject: "Machine Learning",
        topic: "Linear & logistic regression",
        selectedActivity: "worked-example",
        baselineRecentAccuracy: null,
        baselineAttemptCount: 0,
        sourceQuestionId: "drill-ml-lr-2",
        followUpQuestionId: "drill-ml-lr-4",
        timestamp: "2026-12-26T10:02:00.000Z",
        isFreshFollowUp: true,
      }),
      followUpCorrect: true,
      responseTimeSeconds: 17.5,
    };
    const rec3Skipped = {
      ...createExperimentRecord({
        id: "rt-3",
        experimentId: "exp-rt",
        interventionId: "int-rt-3",
        seed: "s1",
        trialIndex: 2,
        subject: "Machine Learning",
        topic: "Linear & logistic regression",
        selectedActivity: "worked-example",
        baselineRecentAccuracy: null,
        baselineAttemptCount: 0,
        sourceQuestionId: "drill-ml-lr-5",
        followUpQuestionId: "drill-ml-lr-6",
        timestamp: "2026-12-26T10:03:00.000Z",
        isFreshFollowUp: true,
      }),
      followUpCorrect: false,
      responseTimeSeconds: null,
    };
    const rec4Unlinked = {
      ...rec2,
      id: "rt-4",
      interventionId: "int-rt-4",
      attributionStatus: "unlinked",
      responseTimeSeconds: 999,
    };

    const summary = computeExperimentSummary(
      [resolvedDuplicate[0], rec2, rec3Skipped, rec4Unlinked],
      {},
      "2026-12-26",
    );
    const worked = summary.activities.find((a) => a.action === "worked-example" || a.activity === "worked-example");
    assert.equal(worked?.completedFreshCount, 3);
    assert.equal(worked?.responseTimeCount, 2);
    assert.equal(worked?.averageResponseTimeSeconds, 15);
  });
});

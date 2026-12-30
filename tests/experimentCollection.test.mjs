import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";
import {
  abandonExperimentTrial,
  assignBalancedActivity,
  buildFilteredExperimentExport,
  commitExperimentTrial,
  computeCollectionProgress,
  createExperimentRecord,
  EMPTY_QUESTION_TIMER,
  finalizeQuestionResponseTime,
  previewNextExperimentTrial,
  resolveExperimentOutcome,
} from "../src/experimentMode.ts";
import { auditExperimentData } from "../src/experimentAudit.ts";

describe("experimentCollection", () => {
  it("previews and commits a trial idempotently without duplicate starts", () => {
    const plan = structuredClone(initial);
    assert.equal(plan.experimentLogs?.length ?? 0, 0);

    const staged = previewNextExperimentTrial(plan, {
      seed: "collect-1",
      subject: "Machine Learning",
      topic: "Classification metrics",
    });
    assert.ok(staged);
    assert.equal(staged.sameTopic, true);
    assert.notEqual(staged.sourceQuestion.id, staged.followUpQuestion.id);

    const record = createExperimentRecord({
      id: "col-1",
      experimentId: "exp-collect-1",
      interventionId: "expint-1",
      seed: staged.seed,
      trialIndex: staged.trialIndex,
      subject: staged.followUpQuestion.subject,
      topic: staged.followUpQuestion.topic,
      selectedActivity: staged.selectedActivity,
      baselineRecentAccuracy: staged.baselineRecentAccuracy,
      baselineAttemptCount: staged.baselineAttemptCount,
      sourceQuestionId: staged.sourceQuestion.id,
      followUpQuestionId: staged.followUpQuestion.id,
      timestamp: "2026-12-27T10:00:00.000Z",
      isFreshFollowUp: true,
    });

    const afterFirst = commitExperimentTrial(plan.experimentLogs ?? [], record);
    assert.equal(afterFirst.length, 1);

    // Duplicate commit with same interventionId or followUpQuestionId must be a no-op
    const afterDup = commitExperimentTrial(afterFirst, {
      ...record,
      id: "col-1-dup",
    });
    assert.equal(afterDup.length, 1);
  });

  it("recovers pending trials after reload with unavailable response time and prevents duplicate submissions", () => {
    const pending = createExperimentRecord({
      id: "rel-1",
      experimentId: "exp-collect-1",
      interventionId: "expint-rel-1",
      seed: "collect-1",
      trialIndex: 0,
      subject: "Machine Learning",
      topic: "Classification metrics",
      selectedActivity: "worked-example",
      baselineRecentAccuracy: null,
      baselineAttemptCount: 0,
      sourceQuestionId: "drill-ml-1",
      followUpQuestionId: "drill-ml-2",
      timestamp: "2026-12-27T10:00:00.000Z",
      isFreshFollowUp: true,
    });

    const reloaded = parseBackup(
      serialize({
        ...structuredClone(initial),
        experimentLogs: [pending],
      }),
    );
    assert.equal(reloaded.experimentLogs?.length, 1);
    assert.equal(reloaded.experimentLogs?.[0].followUpCorrect, null);

    // After reload, in-memory timer is empty -> responseTimeSeconds must be null
    const reloadRt = finalizeQuestionResponseTime(EMPTY_QUESTION_TIMER, {
      questionId: "drill-ml-2",
      isAnswered: true,
      nowMs: 500000,
    });
    assert.equal(reloadRt, null);

    const resolvedOnce = resolveExperimentOutcome(reloaded.experimentLogs ?? [], {
      interventionId: "expint-rel-1",
      followUpQuestionId: "drill-ml-2",
      isCorrect: true,
      responseTimeSeconds: reloadRt,
      followUpTimestamp: "2026-12-27T10:15:00.000Z",
    });
    const resolvedDup = resolveExperimentOutcome(resolvedOnce, {
      interventionId: "expint-rel-1",
      followUpQuestionId: "drill-ml-2",
      isCorrect: false,
      responseTimeSeconds: 12,
      followUpTimestamp: "2026-12-27T10:16:00.000Z",
    });

    assert.equal(resolvedDup[0].followUpCorrect, true);
    assert.equal(resolvedDup[0].responseTimeSeconds, null);
  });

  it("handles abandoned trials, tracks collection progress by activity and shared topic, and exports privacy-safe JSON", () => {
    const acts = [0, 1, 2].map((i) => assignBalancedActivity("collect-seed", i));
    assert.equal(new Set(acts).size, 3);

    const t1 = {
      ...createExperimentRecord({
        id: "t1",
        experimentId: "exp-1",
        interventionId: "int-1",
        seed: "collect-seed",
        trialIndex: 0,
        subject: "Machine Learning",
        topic: "Classification metrics",
        selectedActivity: "worked-example",
        baselineRecentAccuracy: 80,
        baselineAttemptCount: 2,
        sourceQuestionId: "ml-1",
        followUpQuestionId: "ml-2",
        timestamp: "2026-12-27T10:00:00.000Z",
        isFreshFollowUp: true,
      }),
      followUpCorrect: true,
      responseTimeSeconds: 14,
    };

    const t2 = {
      ...createExperimentRecord({
        id: "t2",
        experimentId: "exp-1",
        interventionId: "int-2",
        seed: "collect-seed",
        trialIndex: 1,
        subject: "Machine Learning",
        topic: "Classification metrics",
        selectedActivity: "easier-drill",
        baselineRecentAccuracy: 80,
        baselineAttemptCount: 2,
        sourceQuestionId: "ml-3",
        followUpQuestionId: "ml-4",
        timestamp: "2026-12-27T10:05:00.000Z",
        isFreshFollowUp: true,
      }),
      followUpCorrect: false,
      responseTimeSeconds: 21,
    };

    const t3Pending = createExperimentRecord({
      id: "t3",
      experimentId: "exp-1",
      interventionId: "int-3",
      seed: "collect-seed",
      trialIndex: 2,
      subject: "Machine Learning",
      topic: "Classification metrics",
      selectedActivity: "delayed-retry",
      baselineRecentAccuracy: 80,
      baselineAttemptCount: 2,
      sourceQuestionId: "ml-5",
      followUpQuestionId: "ml-6",
      timestamp: "2026-12-27T10:10:00.000Z",
      isFreshFollowUp: true,
    });

    const afterAbandon = abandonExperimentTrial([t1, t2, t3Pending], "int-3");
    assert.equal(afterAbandon[2].attributionStatus, "unlinked");

    const progress = computeCollectionProgress(afterAbandon);
    assert.equal(progress.sharedTopicsCount, 1);
    assert.equal(progress.isExploratory, true);
    assert.equal(
      progress.byActivity.find((a) => a.activity === "worked-example")?.completed,
      1,
    );
    assert.equal(
      progress.byActivity.find((a) => a.activity === "delayed-retry")?.excluded,
      1,
    );

    const audit = auditExperimentData(afterAbandon, {}, "2026-12-27");
    assert.equal(audit.validRecordsCount, 2);
    assert.equal(audit.excludedRecordsCount, 1);

    const exported = JSON.parse(
      buildFilteredExperimentExport(afterAbandon, {}, "2026-12-27"),
    );
    assert.equal(exported.length, 3);
    assert.equal("name" in exported[0], false);
    assert.equal("email" in exported[0], false);
    assert.equal("answerText" in exported[0], false);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";
import {
  attachFollowUpToIntervention,
  createBanditOutcome,
  getRecordAttributionStatus,
  resolveFollowUpOutcome,
} from "../src/banditLogger.ts";
import {
  applyRevisionBlock,
  listScheduledDelayedRetries,
  previewRevisionSchedule,
} from "../src/mockRevisionScheduler.ts";
import { computeLearningOutcomes } from "../src/learningOutcomes.ts";

describe("delayedRetryPersistence", () => {
  it("schedules a delayed retry with a stable interventionId, survives reload/backup, and attributes the later follow-up to delayed-retry", () => {
    const basePlan = {
      ...structuredClone(initial),
      mocks: [
        {
          id: "official-mock-1",
          date: "2026-12-25",
          name: "Paper A — Attempt #1",
          score: 58.25,
          notes: "Official mock baseline",
        },
      ],
    };

    const interventionId = "int-delayed-101";
    const preview = previewRevisionSchedule(basePlan, {
      topic: "Classification metrics",
      subject: "Machine Learning",
      reason: "concept-gap",
      today: "2026-12-26",
      interventionId,
      sourceQuestionId: "drill-ml-cm-1",
    });
    assert.equal(preview.canFit, true);
    assert.equal(preview.slot?.interventionId, interventionId);
    assert.equal(preview.slot?.retryTopic, "Classification metrics");

    const scheduledPlan = applyRevisionBlock(basePlan, preview);
    const outcome = createBanditOutcome({
      id: "log-delayed-101",
      interventionId,
      attributionStatus: "linked",
      timestamp: "2026-12-26T10:00:00.000Z",
      subject: "Machine Learning",
      topic: "Classification metrics",
      sourceQuestionId: "drill-ml-cm-1",
      mistakeReason: "concept-gap",
      actionChosen: "delayed-retry",
    });

    const savedPlan = {
      ...scheduledPlan,
      banditLogs: [outcome],
    };

    // Simulate reload via serialize + parseBackup
    const reloadedPlan = parseBackup(serialize(savedPlan));
    const pendingRetries = listScheduledDelayedRetries(reloadedPlan);
    assert.equal(pendingRetries.length, 1);
    assert.equal(pendingRetries[0].interventionId, interventionId);
    assert.equal(pendingRetries[0].topic, "Classification metrics");
    assert.equal(pendingRetries[0].sourceQuestionId, "drill-ml-cm-1");

    // Later session opens the scheduled retry and completes a fresh follow-up
    const attachedLogs = attachFollowUpToIntervention(
      reloadedPlan.banditLogs ?? [],
      {
        interventionId,
        followUpQuestionId: "drill-ml-cm-2",
      },
    );
    const resolvedLogs = resolveFollowUpOutcome(
      attachedLogs,
      "drill-ml-cm-2",
      true,
      {
        interventionId,
        followUpTimestamp: "2026-12-27T09:00:00.000Z",
      },
    );

    // Duplicate submission on the same follow-up must not overwrite or double-count
    const afterDuplicate = resolveFollowUpOutcome(
      resolvedLogs,
      "drill-ml-cm-2",
      false,
      {
        interventionId,
        followUpTimestamp: "2026-12-27T09:05:00.000Z",
      },
    );
    assert.equal(afterDuplicate.length, 1);
    assert.equal(afterDuplicate[0].followUpCorrect, true);
    assert.equal(afterDuplicate[0].reward, 1);

    const afterCompletionPlan = { ...reloadedPlan, banditLogs: afterDuplicate };
    assert.equal(listScheduledDelayedRetries(afterCompletionPlan).length, 0);

    const summary = computeLearningOutcomes(afterDuplicate, {}, "2026-12-27");
    const delayedStats = summary.activities.find(
      (a) => a.action === "delayed-retry",
    );
    assert.equal(delayedStats?.recordedAttempts, 1);
    assert.equal(delayedStats?.resolvedFreshFollowUpCount, 1);
    assert.equal(delayedStats?.freshFollowUpCorrectnessRate, 100);
    assert.equal(delayedStats?.averageReward, 1);

    // Official mock scores remain completely untouched
    assert.equal(afterCompletionPlan.mocks.length, 1);
    assert.equal(afterCompletionPlan.mocks[0].score, 58.25);
  });

  it("rejects malformed interventionIds in backup restore without altering valid plans and keeps missing IDs unlinked", () => {
    const validPlan = structuredClone(initial);
    const badBackup = JSON.stringify({
      ...JSON.parse(serialize(validPlan)),
      banditLogs: [
        {
          id: "b-bad",
          interventionId: "bad id with spaces!",
          attributionStatus: "linked",
          timestamp: "2026-12-26T10:00:00.000Z",
          subject: "Algorithms",
          topic: "Sorting",
          sourceQuestionId: "alg-1",
          actionChosen: "delayed-retry",
          policyMode: "baseline-rule",
          followUpCorrect: null,
          reward: null,
        },
      ],
    });
    assert.throws(() => parseBackup(badBackup));

    const badSlotBackup = JSON.stringify({
      ...JSON.parse(serialize(validPlan)),
      sessions: {
        "2026-12-27": [
          {
            id: "rev-1",
            category: 3,
            title: "Revise Sorting",
            minutes: 30,
            links: [],
            interventionId: "",
          },
        ],
      },
    });
    assert.throws(() => parseBackup(badSlotBackup));

    // Missing ID -> unlinked & excluded from per-activity comparison, plus repeated question excluded
    const unlinked = createBanditOutcome({
      id: "unl-missing",
      subject: "Algorithms",
      topic: "Sorting",
      sourceQuestionId: "alg-1",
      actionChosen: "fresh-followup",
      followUpQuestionId: "alg-2",
    });
    assert.equal(getRecordAttributionStatus(unlinked), "unlinked");

    const linked1 = {
      ...createBanditOutcome({
        id: "lnk-1",
        interventionId: "int-1",
        attributionStatus: "linked",
        timestamp: "2026-12-25T10:00:00.000Z",
        subject: "Algorithms",
        topic: "Sorting",
        sourceQuestionId: "alg-3",
        actionChosen: "delayed-retry",
        followUpQuestionId: "alg-4",
      }),
      followUpCorrect: true,
      reward: 1,
    };
    const repeatedLinked = {
      ...createBanditOutcome({
        id: "lnk-2",
        interventionId: "int-2",
        attributionStatus: "linked",
        timestamp: "2026-12-26T10:00:00.000Z",
        subject: "Algorithms",
        topic: "Sorting",
        sourceQuestionId: "alg-5",
        actionChosen: "delayed-retry",
        followUpQuestionId: "alg-4",
      }),
      followUpCorrect: false,
      reward: 0,
    };

    const summary = computeLearningOutcomes(
      [unlinked, linked1, repeatedLinked],
      {},
      "2026-12-26",
    );
    assert.equal(summary.unlinkedOrLegacyCount, 1);
    assert.equal(summary.totalFreshFollowUps, 1);
    assert.equal(summary.totalRepeatedFollowUps, 1);
  });
});

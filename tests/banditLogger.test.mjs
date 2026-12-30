import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  attachFollowUpToIntervention,
  createBanditOutcome,
  getRecordAttributionStatus,
  resolveFollowUpOutcome,
  summarizeBanditOutcomes,
} from "../src/banditLogger.ts";
import { parseBackup, serialize } from "../src/backup.ts";
import { initial } from "../src/planner.ts";

describe("banditLogger", () => {
  it("creates linked intervention records with stable interventionId and unresolved outcome", () => {
    const rec = createBanditOutcome({
      id: "log-1",
      interventionId: "int-1",
      timestamp: "2026-12-26T10:00:00.000Z",
      subject: "Machine Learning",
      topic: "Bias-Variance Tradeoff",
      sourceQuestionId: "drill-ml-1",
      mistakeReason: "concept-gap",
      actionChosen: "worked-example",
    });

    assert.equal(rec.policyMode, "baseline-rule");
    assert.equal(rec.interventionId, "int-1");
    assert.equal(rec.attributionStatus, "linked");
    assert.equal(getRecordAttributionStatus(rec), "linked");
    assert.equal(rec.followUpCorrect, null);
    assert.equal(rec.reward, null);
  });

  it("attaches a fresh follow-up to the originating intervention and resolves once without overwriting on duplicate retries", () => {
    const intervention = createBanditOutcome({
      id: "log-a",
      interventionId: "int-a",
      timestamp: "2026-12-26T10:00:00.000Z",
      subject: "Algorithms",
      topic: "Sorting",
      sourceQuestionId: "drill-alg-1",
      actionChosen: "worked-example",
    });

    const attached = attachFollowUpToIntervention([intervention], {
      interventionId: "int-a",
      followUpQuestionId: "drill-alg-2",
    });
    assert.equal(attached[0].followUpQuestionId, "drill-alg-2");
    assert.equal(attached[0].actionChosen, "worked-example");

    const resolved = resolveFollowUpOutcome(attached, "drill-alg-2", true, {
      interventionId: "int-a",
      followUpTimestamp: "2026-12-26T10:05:00.000Z",
    });
    assert.equal(resolved[0].followUpCorrect, true);
    assert.equal(resolved[0].reward, 1);
    assert.equal(resolved[0].followUpTimestamp, "2026-12-26T10:05:00.000Z");

    // Duplicate retry on the same followUpQuestionId / interventionId must not overwrite
    const afterDuplicateRetry = resolveFollowUpOutcome(
      resolved,
      "drill-alg-2",
      false,
      {
        interventionId: "int-a",
        followUpTimestamp: "2026-12-26T10:09:00.000Z",
      },
    );
    assert.equal(afterDuplicateRetry[0].followUpCorrect, true);
    assert.equal(afterDuplicateRetry[0].reward, 1);
    assert.equal(
      afterDuplicateRetry[0].followUpTimestamp,
      "2026-12-26T10:05:00.000Z",
    );
  });

  it("summarizes total, resolved, pending, linked, and unlinked/legacy counts", () => {
    const logs = [
      createBanditOutcome({
        id: "1",
        interventionId: "int-1",
        subject: "Probability and Statistics",
        topic: "Bayes",
        sourceQuestionId: "q1",
        actionChosen: "worked-example",
      }),
      {
        ...createBanditOutcome({
          id: "2",
          attributionStatus: "unlinked",
          subject: "Machine Learning",
          topic: "SVM",
          sourceQuestionId: "q2",
          actionChosen: "fresh-followup",
          followUpQuestionId: "q3",
        }),
        followUpCorrect: true,
        reward: 1,
      },
      {
        ...createBanditOutcome({
          id: "3",
          interventionId: "int-3",
          subject: "Machine Learning",
          topic: "SVM",
          sourceQuestionId: "q4",
          actionChosen: "delayed-retry",
          followUpQuestionId: "q5",
        }),
        followUpCorrect: false,
        reward: 0,
      },
    ];

    const summary = summarizeBanditOutcomes(logs);
    assert.equal(summary.total, 3);
    assert.equal(summary.resolved, 2);
    assert.equal(summary.pending, 1);
    assert.equal(summary.linked, 2);
    assert.equal(summary.unlinkedOrLegacy, 1);
  });

  it("round-trips linked and legacy banditLogs through serialize and parseBackup and rejects malformed records", () => {
    const plan = {
      ...structuredClone(initial),
      banditLogs: [
        {
          ...createBanditOutcome({
            id: "b-1",
            interventionId: "int-b1",
            timestamp: "2026-12-26T10:15:00.000Z",
            subject: "Artificial Intelligence",
            topic: "Search",
            sourceQuestionId: "drill-ai-1",
            actionChosen: "worked-example",
            followUpQuestionId: "drill-ai-2",
          }),
          followUpTimestamp: "2026-12-26T10:20:00.000Z",
          followUpCorrect: true,
          reward: 1,
        },
        // Older legacy record without interventionId / attributionStatus
        {
          id: "legacy-1",
          timestamp: "2026-12-20T10:00:00.000Z",
          subject: "DBMS",
          topic: "Normalization",
          sourceQuestionId: "drill-dbms-1",
          actionChosen: "fresh-followup",
          policyMode: "baseline-rule",
          followUpQuestionId: "drill-dbms-2",
          followUpCorrect: true,
          reward: 1,
        },
      ],
    };

    const json = serialize(plan);
    const parsed = parseBackup(json);
    assert.equal(parsed.banditLogs?.length, 2);
    assert.equal(parsed.banditLogs?.[0].interventionId, "int-b1");
    assert.equal(parsed.banditLogs?.[0].attributionStatus, "linked");
    assert.equal(getRecordAttributionStatus(parsed.banditLogs[1]), "legacy");

    const badJson = JSON.stringify({
      ...JSON.parse(json),
      banditLogs: [
        {
          id: "bad-1",
          timestamp: "2026-12-26T10:15:00.000Z",
          subject: "AI",
          topic: "Search",
          sourceQuestionId: "q1",
          actionChosen: "invalid-action",
          policyMode: "baseline-rule",
          followUpCorrect: null,
          reward: null,
        },
      ],
    });
    assert.throws(() => parseBackup(badJson));
  });
});

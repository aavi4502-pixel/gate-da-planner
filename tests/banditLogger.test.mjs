import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createBanditOutcome,
  resolveFollowUpOutcome,
  summarizeBanditOutcomes,
} from "../src/banditLogger.ts";
import { parseBackup, serialize } from "../src/backup.ts";
import { initial } from "../src/planner.ts";

describe("banditLogger", () => {
  it("creates baseline outcome records with policyMode='baseline-rule' and unresolved reward", () => {
    const rec = createBanditOutcome({
      id: "log-1",
      timestamp: "2026-12-26T10:00:00.000Z",
      subject: "Machine Learning",
      topic: "Bias-Variance Tradeoff",
      sourceQuestionId: "drill-ml-1",
      mistakeReason: "concept-gap",
      actionChosen: "fresh-followup",
      followUpQuestionId: "drill-ml-2",
    });

    assert.equal(rec.policyMode, "baseline-rule");
    assert.equal(rec.followUpCorrect, null);
    assert.equal(rec.reward, null);
    assert.equal(rec.actionChosen, "fresh-followup");
  });

  it("resolves follow-up outcome to reward 1 when correct and 0 when incorrect", () => {
    const a = createBanditOutcome({
      id: "log-a",
      subject: "Algorithms",
      topic: "Sorting",
      sourceQuestionId: "drill-alg-1",
      actionChosen: "fresh-followup",
      followUpQuestionId: "drill-alg-2",
    });
    const b = createBanditOutcome({
      id: "log-b",
      subject: "DBMS",
      topic: "Normalization",
      sourceQuestionId: "drill-dbms-1",
      actionChosen: "fresh-followup",
      followUpQuestionId: "drill-dbms-2",
    });

    const afterPass = resolveFollowUpOutcome([a, b], "drill-alg-2", true);
    assert.equal(afterPass[0].followUpCorrect, true);
    assert.equal(afterPass[0].reward, 1);
    assert.equal(afterPass[1].followUpCorrect, null);

    const afterFail = resolveFollowUpOutcome(afterPass, "drill-dbms-2", false);
    assert.equal(afterFail[1].followUpCorrect, false);
    assert.equal(afterFail[1].reward, 0);
  });

  it("summarizes total, resolved, pending, and per-action average rewards", () => {
    const logs = [
      {
        ...createBanditOutcome({
          id: "1",
          subject: "Probability and Statistics",
          topic: "Bayes",
          sourceQuestionId: "q1",
          actionChosen: "worked-example",
        }),
      },
      {
        ...createBanditOutcome({
          id: "2",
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
          subject: "Machine Learning",
          topic: "SVM",
          sourceQuestionId: "q4",
          actionChosen: "fresh-followup",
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

    const followup = summary.byAction.find(
      (x) => x.action === "fresh-followup",
    );
    assert.equal(followup?.count, 2);
    assert.equal(followup?.resolved, 2);
    assert.equal(followup?.avgReward, 0.5);
  });

  it("round-trips banditLogs through serialize and parseBackup and rejects malformed records", () => {
    const plan = {
      ...structuredClone(initial),
      banditLogs: [
        {
          ...createBanditOutcome({
            id: "b-1",
            timestamp: "2026-12-26T10:15:00.000Z",
            subject: "Artificial Intelligence",
            topic: "Search",
            sourceQuestionId: "drill-ai-1",
            actionChosen: "fresh-followup",
            followUpQuestionId: "drill-ai-2",
          }),
          followUpCorrect: true,
          reward: 1,
        },
      ],
    };

    const json = serialize(plan);
    const parsed = parseBackup(json);
    assert.equal(parsed.banditLogs?.length, 1);
    assert.equal(parsed.banditLogs?.[0].reward, 1);
    assert.equal(parsed.banditLogs?.[0].policyMode, "baseline-rule");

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

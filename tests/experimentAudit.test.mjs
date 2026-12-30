import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createExperimentRecord } from "../src/experimentMode.ts";
import {
  AUDIT_EXPORT_SCHEMA,
  AUDIT_EXPORT_VERSION,
  auditExperimentData,
  buildAuditedExperimentExport,
  wilsonScoreCi95,
} from "../src/experimentAudit.ts";

function makeValidRecord(overrides) {
  return {
    ...createExperimentRecord({
      id: overrides.id ?? "rec-1",
      experimentId: overrides.experimentId ?? "exp-1",
      interventionId: overrides.interventionId ?? `int-${overrides.id ?? "1"}`,
      seed: overrides.seed ?? "seed-1",
      trialIndex: overrides.trialIndex ?? 0,
      subject: overrides.subject ?? "Machine Learning",
      topic: overrides.topic ?? "Classification metrics",
      selectedActivity: overrides.selectedActivity ?? "worked-example",
      attributionStatus: overrides.attributionStatus ?? "linked",
      baselineRecentAccuracy: 75,
      baselineAttemptCount: 3,
      sourceQuestionId: overrides.sourceQuestionId ?? `src-${overrides.id ?? "1"}`,
      followUpQuestionId: overrides.followUpQuestionId ?? `fu-${overrides.id ?? "1"}`,
      timestamp: overrides.timestamp ?? "2026-12-25T10:00:00.000Z",
      isFreshFollowUp: overrides.isFreshFollowUp ?? true,
    }),
    followUpCorrect:
      overrides.followUpCorrect === undefined ? true : overrides.followUpCorrect,
    followUpTimestamp:
      overrides.followUpTimestamp === undefined
        ? "2026-12-25T10:02:00.000Z"
        : overrides.followUpTimestamp,
    responseTimeSeconds:
      overrides.responseTimeSeconds === undefined
        ? 20
        : overrides.responseTimeSeconds,
  };
}

describe("experimentAudit", () => {
  it("handles empty data cleanly without errors or recommendations", () => {
    const report = auditExperimentData([], {}, "2026-12-26");
    assert.equal(report.totalRecords, 0);
    assert.equal(report.validRecordsCount, 0);
    assert.equal(report.excludedRecordsCount, 0);
    assert.equal(report.balancedBlocksCount, 0);
    assert.equal(report.unbalancedBlocksCount, 0);
    assert.equal(report.canCompareDescriptively, false);
    assert.equal(report.descriptiveBestActivity, null);
    assert.ok(report.observationalDisclaimer.includes("Single-student observational data"));
  });

  it("checks balanced vs unbalanced trial blocks and blocks best-activity recommendations when unbalanced", () => {
    // Block 0 balanced (0: worked-example, 1: easier-drill, 2: delayed-retry)
    // Block 1 unbalanced (3: worked-example, 4: worked-example)
    const logs = [
      makeValidRecord({ id: "b0-0", trialIndex: 0, selectedActivity: "worked-example" }),
      makeValidRecord({ id: "b0-1", trialIndex: 1, selectedActivity: "easier-drill" }),
      makeValidRecord({ id: "b0-2", trialIndex: 2, selectedActivity: "delayed-retry" }),
      makeValidRecord({ id: "b1-0", trialIndex: 3, selectedActivity: "worked-example" }),
      makeValidRecord({ id: "b1-1", trialIndex: 4, selectedActivity: "worked-example" }),
    ];

    const report = auditExperimentData(logs, {}, "2026-12-26");
    assert.equal(report.blocks.length, 2);
    assert.equal(report.balancedBlocksCount, 1);
    assert.equal(report.unbalancedBlocksCount, 1);
    assert.equal(report.canCompareDescriptively, false);
    assert.equal(report.descriptiveBestActivity, null);
  });

  it("excludes duplicate follow-ups, invalid links, legacy records, and invalid timestamps/timing without inferring attribution", () => {
    const valid = makeValidRecord({
      id: "v1",
      trialIndex: 0,
      sourceQuestionId: "q-src-1",
      followUpQuestionId: "q-fu-1",
      responseTimeSeconds: 18,
    });
    const duplicateFu = makeValidRecord({
      id: "dup1",
      trialIndex: 1,
      selectedActivity: "easier-drill",
      sourceQuestionId: "q-src-2",
      followUpQuestionId: "q-fu-1", // repeated follow-up!
    });
    const unlinked = makeValidRecord({
      id: "unl1",
      trialIndex: 2,
      selectedActivity: "delayed-retry",
      attributionStatus: "unlinked",
      sourceQuestionId: "q-src-3",
      followUpQuestionId: "q-fu-3",
    });
    const legacy = {
      ...makeValidRecord({
        id: "leg1",
        trialIndex: 3,
        sourceQuestionId: "q-src-4",
        followUpQuestionId: "q-fu-4",
      }),
      experimentId: "",
      attributionStatus: undefined,
    };
    const missingTiming = makeValidRecord({
      id: "mt1",
      trialIndex: 4,
      selectedActivity: "worked-example",
      sourceQuestionId: "q-src-5",
      followUpQuestionId: "q-fu-5",
      responseTimeSeconds: null,
    });
    const invalidTiming = makeValidRecord({
      id: "it1",
      trialIndex: 5,
      selectedActivity: "easier-drill",
      sourceQuestionId: "q-src-6",
      followUpQuestionId: "q-fu-6",
      responseTimeSeconds: -5,
    });
    const invalidTimestamp = makeValidRecord({
      id: "its1",
      trialIndex: 6,
      selectedActivity: "delayed-retry",
      sourceQuestionId: "q-src-7",
      followUpQuestionId: "q-fu-7",
      timestamp: "not-a-date",
    });

    const report = auditExperimentData(
      [valid, duplicateFu, unlinked, legacy, missingTiming, invalidTiming, invalidTimestamp],
      {},
      "2026-12-26",
    );

    assert.equal(report.totalRecords, 7);
    assert.equal(report.validRecordsCount, 2); // valid + missingTiming (valid for correctness, excluded from RT)
    assert.equal(report.excludedRecordsCount, 5);
    assert.equal(report.duplicateOrNonFreshCount, 1);
    assert.equal(report.unlinkedCount, 1);
    assert.equal(report.legacyCount, 1);
    assert.equal(report.missingResponseTimeCount, 1);
    assert.equal(report.invalidResponseTimeCount, 1);
    assert.equal(report.invalidTimestampCount, 1);

    const worked = report.activities.find((a) => a.activity === "worked-example");
    assert.equal(worked?.validCount, 2);
    assert.equal(worked?.responseTimeCount, 1);
    assert.equal(worked?.missingResponseTimeCount, 1);
    assert.equal(worked?.averageResponseTimeSeconds, 18);
    assert.equal(worked?.isExploratory, true);
    assert.equal(worked?.wilsonCi95, null);
  });

  it("computes Wilson 95% CI only when n >= 10 and exports a privacy-safe schema-versioned audit JSON", () => {
    assert.equal(wilsonScoreCi95(5, 9), null);
    const ci10 = wilsonScoreCi95(8, 10);
    assert.ok(ci10 && ci10.low > 40 && ci10.high < 100);

    // 10 balanced blocks (30 records) across shared topic -> valid descriptive comparison
    const records = [];
    for (let b = 0; b < 10; b++) {
      records.push(
        makeValidRecord({
          id: `we-${b}`,
          trialIndex: b * 3,
          selectedActivity: "worked-example",
          followUpCorrect: b < 9,
          responseTimeSeconds: 15 + b,
        }),
        makeValidRecord({
          id: `ed-${b}`,
          trialIndex: b * 3 + 1,
          selectedActivity: "easier-drill",
          followUpCorrect: b < 6,
          responseTimeSeconds: 20 + b,
        }),
        makeValidRecord({
          id: `dr-${b}`,
          trialIndex: b * 3 + 2,
          selectedActivity: "delayed-retry",
          followUpCorrect: b < 7,
          responseTimeSeconds: 25 + b,
        }),
      );
    }

    const exported = JSON.parse(
      buildAuditedExperimentExport(records, {}, "2026-12-26"),
    );
    assert.equal(exported.schema, AUDIT_EXPORT_SCHEMA);
    assert.equal(exported.version, AUDIT_EXPORT_VERSION);
    assert.equal(exported.policyMode, "baseline-rule");
    assert.equal(exported.summary.canCompareDescriptively, true);
    assert.equal(exported.summary.descriptiveBestActivity, "worked-example");
    assert.equal(exported.validRecords.length, 30);

    const first = exported.validRecords[0];
    assert.equal("name" in first, false);
    assert.equal("email" in first, false);
    assert.equal("answerText" in first, false);
    assert.equal("apiKey" in first, false);
  });
});

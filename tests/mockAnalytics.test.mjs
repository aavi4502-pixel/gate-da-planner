import test from "node:test";
import assert from "node:assert/strict";
import {
  computeAnalyticsSummary,
  computeSectionComparison,
  computeTopicAnalytics,
  filterAttempts,
} from "../src/mockAnalytics.ts";
import { evaluateMockAttempt } from "../src/mockStudio.ts";
import { QUESTION_BANK } from "../src/mockQuestions.ts";
import { initial, latestMockEntry } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

function makeAttempt({
  id,
  date,
  mode = "custom",
  projectedScore,
  daMarks = 20,
  daMaxMarks = 40,
  gaMarks = 10,
  gaMaxMarks = 15,
  weakestTopic = "Bayes' theorem",
  topicAccuracy = 50,
}) {
  return {
    id,
    date,
    completedAt: `${date}T10:00:00.000Z`,
    title: `Mock ${id}`,
    mode,
    subjectFilter: "Mixed",
    difficulty: "adaptive",
    durationMinutes: mode === "full-blueprint" ? 180 : 30,
    timeSpentSeconds: 600,
    autoSubmitted: false,
    completionStatus: "completed",
    totalQuestions: mode === "full-blueprint" ? 65 : 10,
    attemptedCount: 10,
    correctCount: Math.round(topicAccuracy / 10),
    rawMarks: daMarks + gaMarks,
    maxMarks: daMaxMarks + gaMaxMarks,
    projectedScore,
    daMarks,
    daMaxMarks,
    gaMarks,
    gaMaxMarks,
    weakestTopic,
    recommendedTopic: weakestTopic,
    topicBreakdown: [
      {
        topic: weakestTopic,
        subject: "Probability and Statistics",
        attempted: 4,
        correct: Math.round((topicAccuracy / 100) * 4),
        total: 4,
        accuracy: topicAccuracy,
        marks: 2,
        maxMarks: 6,
      },
    ],
  };
}

test("Storing completed attempts includes timestamp and completionStatus", () => {
  const q = QUESTION_BANK[0];
  const attempt = evaluateMockAttempt(
    [q],
    { [q.id]: { type: "MCQ", option: q.correctOption ?? 0 } },
    {
      id: "store-1",
      date: "2026-12-25",
      title: "Stored Mock",
      mode: "custom",
      subjectFilter: "Mixed",
      difficulty: "adaptive",
      durationMinutes: 15,
      timeSpentSeconds: 90,
      autoSubmitted: false,
    },
  );
  assert.ok(attempt.completedAt);
  assert.equal(attempt.completionStatus, "completed");
});

test("Average, best, delta, and trend (improving, stable, declining, insufficient)", () => {
  const insufficient = computeAnalyticsSummary([
    makeAttempt({ id: "a1", date: "2026-12-20", projectedScore: 45 }),
  ]);
  assert.equal(insufficient.trend, "insufficient");
  assert.equal(insufficient.deltaFromPrevious, null);

  const improving = computeAnalyticsSummary([
    makeAttempt({ id: "a1", date: "2026-12-10", projectedScore: 40 }),
    makeAttempt({ id: "a2", date: "2026-12-20", projectedScore: 62 }),
  ]);
  assert.equal(improving.averageScore, 51);
  assert.equal(improving.bestScore, 62);
  assert.equal(improving.deltaFromPrevious, 22);
  assert.equal(improving.trend, "improving");
  assert.equal(improving.targetStatus, "On stretch target (60+)");

  const stable = computeAnalyticsSummary([
    makeAttempt({ id: "a1", date: "2026-12-10", projectedScore: 54 }),
    makeAttempt({ id: "a2", date: "2026-12-20", projectedScore: 55 }),
  ]);
  assert.equal(stable.trend, "stable");

  const declining = computeAnalyticsSummary([
    makeAttempt({ id: "a1", date: "2026-12-10", projectedScore: 65 }),
    makeAttempt({ id: "a2", date: "2026-12-20", projectedScore: 48 }),
  ]);
  assert.equal(declining.trend, "declining");
});

test("Weakest-topic frequency and repeated weak-topic detection (<75%)", () => {
  const attempts = [
    makeAttempt({
      id: "w1",
      date: "2026-12-10",
      projectedScore: 50,
      weakestTopic: "Bayes' theorem",
      topicAccuracy: 50,
    }),
    makeAttempt({
      id: "w2",
      date: "2026-12-15",
      projectedScore: 55,
      weakestTopic: "Bayes' theorem",
      topicAccuracy: 50,
    }),
    makeAttempt({
      id: "w3",
      date: "2026-12-20",
      projectedScore: 70,
      weakestTopic: "Hashing",
      topicAccuracy: 75,
    }),
  ];

  const analytics = computeTopicAnalytics(attempts);
  assert.equal(analytics.weakestTopicFrequency[0].topic, "Bayes' theorem");
  assert.equal(analytics.weakestTopicFrequency[0].count, 2);
  assert.equal(analytics.repeatedWeakTopics.length, 1);
  assert.equal(analytics.repeatedWeakTopics[0].topic, "Bayes' theorem");
  assert.equal(analytics.recommendedTopic?.topic, "Bayes' theorem");

  const sections = computeSectionComparison(attempts);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].daPct, 50);
});

test("Filters by mock mode and time range (7d, 30d, all)", () => {
  const attempts = [
    makeAttempt({ id: "f1", date: "2026-11-01", mode: "full-blueprint", projectedScore: 50 }),
    makeAttempt({ id: "f2", date: "2026-12-10", mode: "custom", projectedScore: 55 }),
    makeAttempt({ id: "f3", date: "2026-12-23", mode: "full-blueprint", projectedScore: 62 }),
  ];

  assert.equal(
    filterAttempts(attempts, { modeFilter: "full", rangeFilter: "all", today: "2026-12-25" }).length,
    2,
  );
  assert.equal(
    filterAttempts(attempts, { modeFilter: "practice", rangeFilter: "all", today: "2026-12-25" }).length,
    1,
  );
  assert.equal(
    filterAttempts(attempts, { modeFilter: "all", rangeFilter: "7d", today: "2026-12-25" }).length,
    1,
  );
  assert.equal(
    filterAttempts(attempts, { modeFilter: "all", rangeFilter: "30d", today: "2026-12-25" }).length,
    2,
  );
});

test("Backup round-trip preserves analytics and rejects malformed analytics records", () => {
  const attempt = makeAttempt({
    id: "bk-1",
    date: "2026-12-25",
    mode: "full-blueprint",
    projectedScore: 64,
  });
  const restored = parseBackup(
    serialize({ ...initial, mockStudioAttempts: [attempt] }),
  );
  assert.equal(restored.mockStudioAttempts?.length, 1);
  assert.equal(restored.mockStudioAttempts?.[0].completionStatus, "completed");

  const malformed = JSON.parse(serialize({ ...initial, mockStudioAttempts: [attempt] }));
  malformed.plan.mockStudioAttempts[0].projectedScore = 999;
  assert.throws(() => parseBackup(JSON.stringify(malformed)));
});

test("latestMockEntry picks latest completedAt on the same date and falls back to date", () => {
  const earlier = {
    id: "m1",
    date: "2026-12-25",
    completedAt: "2026-12-25T09:00:00.000Z",
    name: "Morning Mock",
    score: 28.57,
    notes: "",
  };
  const later = {
    id: "m2",
    date: "2026-12-25",
    completedAt: "2026-12-25T14:30:00.000Z",
    name: "Afternoon Mock",
    score: 71.43,
    notes: "",
  };

  assert.equal(latestMockEntry([earlier, later])?.score, 71.43);
  assert.equal(latestMockEntry([later, earlier])?.score, 71.43);

  const legacyOld = {
    id: "l1",
    date: "2026-12-20",
    name: "Legacy Mock 1",
    score: 40,
    notes: "",
  };
  const legacyNew = {
    id: "l2",
    date: "2026-12-24",
    name: "Legacy Mock 2",
    score: 55,
    notes: "",
  };
  assert.equal(latestMockEntry([legacyNew, legacyOld])?.score, 55);
  assert.equal(latestMockEntry([]), undefined);
});

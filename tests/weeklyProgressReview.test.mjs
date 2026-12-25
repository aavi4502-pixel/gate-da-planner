import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRecoveryPlan,
  generateWeeklyProgressReview,
} from "../src/weeklyProgressReview.ts";
import { applyWeeklyPlanToSchedule } from "../src/weeklyAdaptivePlanner.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("Empty-state behavior returns no-activity and zeroed metrics", () => {
  const review = generateWeeklyProgressReview(initial, "2026-12-25");
  assert.equal(review.status, "no-activity");
  assert.equal(review.statusMessage, "No activity recorded");
  assert.equal(review.plannedMinutes, 0);
  assert.equal(review.completedMinutes, 0);
  assert.equal(review.completionPct, 0);
  assert.equal(review.pyqAttempts, 0);
  assert.equal(review.pyqAccuracy, null);
  assert.equal(review.mocksCompleted, 0);
});

test("Calculates planned/completed minutes, completion %, topics, missed sessions, rest days, PYQ accuracy, and mock scores", () => {
  const plan = {
    ...initial,
    activeDays: [0, 1, 2, 3, 4, 5], // Saturday (2026-12-19) is rest day
    weekend: 240,
    done: { "0-0": true },
    sessions: {
      "2026-12-20": [
        { id: "s1", category: 0, title: "Topic 1", minutes: 90, links: ["0-0"] },
        { id: "s2", category: 0, title: "Topic 2", minutes: 60, links: ["0-1"] },
      ],
      "2026-12-21": [
        { id: "s3", category: 3, title: "Mixed Drill", minutes: 50, links: [], checked: true },
      ],
    },
    pyqs: [
      {
        id: "p1",
        date: "2026-12-21",
        name: "LA Set",
        subject: "Linear Algebra",
        year: 2025,
        attempted: 10,
        correct: 6,
        total: 15,
        score: 6,
        notes: "",
      },
    ],
    mockStudioAttempts: [
      {
        id: "m1",
        date: "2026-12-22",
        completedAt: "2026-12-22T10:00:00.000Z",
        title: "Mock 1",
        mode: "custom",
        subjectFilter: "Mixed",
        difficulty: "adaptive",
        durationMinutes: 30,
        timeSpentSeconds: 900,
        autoSubmitted: false,
        totalQuestions: 5,
        attemptedCount: 5,
        correctCount: 3,
        rawMarks: 3,
        maxMarks: 7,
        projectedScore: 60,
        daMarks: 3,
        daMaxMarks: 7,
        gaMarks: 0,
        gaMaxMarks: 0,
        weakestTopic: "Bayes' theorem",
        recommendedTopic: "Bayes' theorem",
        topicBreakdown: [],
      },
    ],
  };

  // This week: 2026-12-19 .. 2026-12-25
  const review = generateWeeklyProgressReview(plan, "2026-12-25");
  assert.equal(review.plannedMinutes, 200);
  assert.equal(review.completedMinutes, 140);
  assert.equal(review.completionPct, 70);
  assert.equal(review.plannedSessions, 3);
  assert.equal(review.completedSessions, 2);
  assert.equal(review.missedSessions, 1);
  assert.deepEqual(review.plannedTopics, ["0-0", "0-1"]);
  assert.deepEqual(review.completedTopics, ["0-0"]);
  assert.deepEqual(review.remainingTopics, ["0-1"]);
  assert.equal(review.restDaysUsed, 1);
  assert.equal(review.pyqAttempts, 10);
  assert.equal(review.pyqAccuracy, 60);
  assert.equal(review.mocksCompleted, 1);
  assert.equal(review.latestMockScore, 60);
  assert.equal(review.averageMockScore, 60);
  assert.equal(review.bestMockScore, 60);
  assert.equal(review.status, "on-track");
});

test("Week-to-week comparison, recovery recommendations, and backup round-trip", () => {
  const plan = {
    ...initial,
    done: { "0-0": true, "1-0": false },
    sessions: {
      "2026-12-13": [
        { id: "p-s1", category: 0, title: "Prev", minutes: 60, links: ["0-0"] },
      ],
      "2026-12-20": [
        { id: "c-s1", category: 0, title: "Cur", minutes: 120, links: ["1-0"] },
        { id: "c-s2", category: 3, title: "Done", minutes: 30, links: [], checked: true },
      ],
    },
    pyqs: [
      {
        id: "pyq-prev",
        date: "2026-12-14",
        name: "Prev PYQ",
        subject: "Linear Algebra",
        year: 2025,
        attempted: 10,
        correct: 8,
        total: 10,
        score: 8,
        notes: "",
      },
      {
        id: "pyq-cur",
        date: "2026-12-21",
        name: "Cur PYQ",
        subject: "Linear Algebra",
        year: 2025,
        attempted: 10,
        correct: 5,
        total: 10,
        score: 5,
        notes: "",
      },
    ],
    mocks: [
      {
        id: "mk-prev",
        date: "2026-12-15",
        name: "Prev Mock",
        score: 70,
        notes: "",
      },
      {
        id: "mk-cur",
        date: "2026-12-22",
        name: "Cur Mock",
        score: 55,
        notes: "",
      },
    ],
  };

  const review = generateWeeklyProgressReview(plan, "2026-12-25");
  assert.equal(review.status, "needs-recovery");
  assert.equal(review.scoreChangeFromPrevWeek, -15);
  assert.equal(review.pyqAccuracyChangeFromPrevWeek, -30);
  assert.equal(review.topicCompletionChangeFromPrevWeek, -1);
  assert.ok(review.recommendations.some((r) => r.includes("unfinished topic")));
  assert.ok(review.recommendations.some((r) => r.includes("weak PYQ")));
  assert.ok(review.recommendations.some((r) => r.includes("Mock score changed")));

  const recovery = buildRecoveryPlan(plan, review, "2026-12-25");
  const updated = applyWeeklyPlanToSchedule(plan, recovery);
  const restored = parseBackup(serialize(updated));
  assert.ok(restored.sessions["2026-12-26"].length > 0);
});

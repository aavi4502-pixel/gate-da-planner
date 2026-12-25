import test from "node:test";
import assert from "node:assert/strict";
import {
  applyRecommendationsToSchedule,
  generateNextDayRecommendations,
} from "../src/studyRecommendations.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("Generates next-day priorities combining weak mock topics, PYQ gaps, syllabus, and budget", () => {
  const plan = {
    ...initial,
    minutes: 180,
    exam: "2027-02-07",
    pyqs: [
      {
        id: "p1",
        date: "2026-12-24",
        name: "LA PYQ",
        subject: "Linear Algebra",
        year: 2025,
        attempted: 10,
        correct: 4,
        total: 15,
        score: 4,
        notes: "",
      },
    ],
    mockStudioAttempts: [
      {
        id: "m1",
        date: "2026-12-20",
        title: "Mock 1",
        mode: "custom",
        subjectFilter: "Mixed",
        difficulty: "adaptive",
        durationMinutes: 30,
        timeSpentSeconds: 900,
        autoSubmitted: false,
        totalQuestions: 5,
        attemptedCount: 5,
        correctCount: 2,
        rawMarks: 2,
        maxMarks: 7,
        projectedScore: 55,
        daMarks: 2,
        daMaxMarks: 7,
        gaMarks: 0,
        gaMaxMarks: 0,
        weakestTopic: "Bayes' theorem",
        recommendedTopic: "Bayes' theorem",
        topicBreakdown: [
          {
            topic: "Bayes' theorem",
            subject: "Probability and Statistics",
            attempted: 2,
            correct: 0,
            total: 2,
            accuracy: 0,
            marks: -0.67,
            maxMarks: 4,
          },
        ],
      },
      {
        id: "m2",
        date: "2026-12-24",
        title: "Mock 2",
        mode: "custom",
        subjectFilter: "Mixed",
        difficulty: "adaptive",
        durationMinutes: 30,
        timeSpentSeconds: 900,
        autoSubmitted: false,
        totalQuestions: 5,
        attemptedCount: 5,
        correctCount: 1,
        rawMarks: 1,
        maxMarks: 7,
        projectedScore: 40,
        daMarks: 1,
        daMaxMarks: 7,
        gaMarks: 0,
        gaMaxMarks: 0,
        weakestTopic: "Bayes' theorem",
        recommendedTopic: "Bayes' theorem",
        topicBreakdown: [
          {
            topic: "Bayes' theorem",
            subject: "Probability and Statistics",
            attempted: 2,
            correct: 1,
            total: 2,
            accuracy: 50,
            marks: 1,
            maxMarks: 4,
          },
        ],
      },
    ],
  };

  const rec = generateNextDayRecommendations(plan, "2026-12-25", "2026-12-26");
  assert.equal(rec.targetDate, "2026-12-26");
  assert.equal(rec.trend, "declining");
  assert.equal(rec.phase, "consolidation");
  assert.ok(rec.priorities.length >= 2);
  assert.equal(rec.priorities[0].category, "weak-mock");
  assert.ok(
    rec.priorities.reduce((s, p) => s + p.minutes, 0) <= rec.availableMinutes,
  );

  const updated = applyRecommendationsToSchedule(plan, rec);
  assert.ok(updated.sessions["2026-12-26"].length > 0);
  const restored = parseBackup(serialize(updated));
  assert.equal(
    restored.sessions["2026-12-26"].length,
    updated.sessions["2026-12-26"].length,
  );
});

test("Handles rest days (0 available minutes) and final-sprint phase", () => {
  const plan = {
    ...initial,
    activeDays: [1, 2, 3, 4, 5],
    weekend: null,
    exam: "2027-02-07",
  };
  // 2026-12-26 is Saturday (day 6, inactive)
  const rec = generateNextDayRecommendations(plan, "2027-01-20", "2027-01-23");
  assert.equal(rec.phase, "final-sprint");
  assert.equal(rec.availableMinutes, 0);
  assert.ok(rec.priorities.every((p) => p.minutes === 0));
});

test("Fresh initial plan on 2026-12-25 IST defaults to 2027-02-14 with 51 days remaining", () => {
  assert.equal(initial.exam, "2027-02-14");
  const rec = generateNextDayRecommendations(initial, "2026-12-25");
  assert.equal(rec.daysRemaining, 51);
});

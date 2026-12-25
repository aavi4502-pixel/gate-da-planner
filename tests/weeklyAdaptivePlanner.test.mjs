import test from "node:test";
import assert from "node:assert/strict";
import {
  applyWeeklyPlanToSchedule,
  generateWeeklyAdaptivePlan,
} from "../src/weeklyAdaptivePlanner.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("Generates a 7-day adaptive schedule respecting rest days, weak mocks, PYQs, and syllabus", () => {
  const plan = {
    ...initial,
    activeDays: [0, 1, 2, 3, 4, 5], // Saturday (6) is rest day
    minutes: 180,
    weekend: 240,
    done: { "0-0": true },
    pyqs: [
      {
        id: "p1",
        date: "2026-12-24",
        name: "LA PYQ",
        subject: "Linear Algebra",
        year: 2025,
        attempted: 10,
        correct: 3,
        total: 15,
        score: 3,
        notes: "",
      },
    ],
    mockStudioAttempts: [
      {
        id: "m1",
        date: "2026-12-24",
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
        projectedScore: 40,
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
    ],
  };

  // 2026-12-25 is Friday; 2026-12-26 is Saturday (rest day)
  const weekly = generateWeeklyAdaptivePlan(plan, "2026-12-25", "2026-12-26");
  assert.equal(weekly.days.length, 7);
  assert.equal(weekly.restDaysCount, 1);
  assert.equal(weekly.activeDaysCount, 6);
  assert.equal(weekly.days[0].isRestDay, true);
  assert.equal(weekly.days[0].items.length, 0);

  // Active days stay within their daily budget and do not repeat syllabus units
  const seenSyllabus = new Set();
  for (const day of weekly.days) {
    if (day.isRestDay) continue;
    const sum = day.items.reduce((s, x) => s + x.minutes, 0);
    assert.ok(sum <= day.availableMinutes);
    for (const item of day.items) {
      if (item.category === "syllabus" && item.topicId) {
        assert.equal(seenSyllabus.has(item.topicId), false);
        seenSyllabus.add(item.topicId);
      }
    }
  }

  // Apply to schedule and verify backup round-trip
  const updated = applyWeeklyPlanToSchedule(plan, weekly);
  assert.equal(updated.sessions["2026-12-26"], undefined);
  assert.ok(updated.sessions["2026-12-27"].length > 0);
  const restored = parseBackup(serialize(updated));
  assert.equal(
    restored.sessions["2026-12-27"].length,
    updated.sessions["2026-12-27"].length,
  );
});

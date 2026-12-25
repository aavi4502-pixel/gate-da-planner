import test from "node:test";
import assert from "node:assert/strict";
import {
  computeMonthlyProgress,
  resolveMonthlyRange,
} from "../src/monthlyProgress.ts";
import { initial } from "../src/planner.ts";

test("Empty state monthly progress computes phase and recommends >=2 mocks", () => {
  const m = computeMonthlyProgress(initial, "2026-12-25");
  assert.equal(m.mocksCompleted, 0);
  assert.equal(m.monthlyAverageScore, null);
  assert.equal(m.studyMinutesCompleted, 0);
  assert.equal(m.syllabusCompleted, 0);
  assert.equal(m.weeklyBuckets.length, 5);
  assert.ok(m.recommendations.some((r) => r.includes("at least 2 mocks")));
});

test("Computes monthly score growth, average/best, syllabus %, PYQs, study hours, consistency, and weak topics", () => {
  const plan = {
    ...initial,
    done: { "0-0": true, "0-1": true, "1-0": true },
    sessions: {
      "2026-12-02": [
        { id: "s1", category: 0, title: "Study 1", minutes: 90, links: ["0-0"] },
      ],
      "2026-12-10": [
        { id: "s2", category: 0, title: "Study 2", minutes: 120, links: ["0-1"] },
      ],
      "2026-12-20": [
        { id: "s3", category: 3, title: "Study 3", minutes: 60, links: [], checked: true },
      ],
    },
    pyqs: [
      {
        id: "p1",
        date: "2026-12-15",
        name: "PYQ 1",
        subject: "Linear Algebra",
        year: 2025,
        attempted: 10,
        correct: 6,
        total: 10,
        score: 6,
        notes: "",
      },
    ],
    mockStudioAttempts: [
      {
        id: "m1",
        date: "2026-12-05",
        completedAt: "2026-12-05T10:00:00.000Z",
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
            correct: 1,
            total: 2,
            accuracy: 50,
            marks: 1,
            maxMarks: 4,
          },
        ],
      },
      {
        id: "m2",
        date: "2026-12-22",
        completedAt: "2026-12-22T10:00:00.000Z",
        title: "Mock 2",
        mode: "custom",
        subjectFilter: "Mixed",
        difficulty: "adaptive",
        durationMinutes: 30,
        timeSpentSeconds: 900,
        autoSubmitted: false,
        totalQuestions: 5,
        attemptedCount: 5,
        correctCount: 4,
        rawMarks: 5,
        maxMarks: 7,
        projectedScore: 71.43,
        daMarks: 5,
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

  const m = computeMonthlyProgress(plan, "2026-12-25", "last-30d");
  assert.equal(m.mocksCompleted, 2);
  assert.equal(m.monthlyAverageScore, 55.72);
  assert.equal(m.monthlyBestScore, 71.43);
  assert.equal(m.scoreGrowth, 31.43);
  assert.equal(m.syllabusCompleted, 3);
  assert.equal(m.pyqAttempts, 10);
  assert.equal(m.pyqAccuracy, 60);
  assert.equal(m.studyMinutesCompleted, 270);
  assert.equal(m.studyHoursLabel, "4h 30m");
  assert.equal(m.activeStudyDays, 3);
  assert.equal(m.repeatedWeakTopics.length, 1);
  assert.equal(m.repeatedWeakTopics[0].topic, "Bayes' theorem");
  assert.equal(m.phase, "consolidation");

  const cal = resolveMonthlyRange("2026-12-25", "calendar-month");
  assert.equal(cal.startDate, "2026-12-01");
  assert.equal(cal.endDate, "2026-12-25");
});

test("Month-boundary isolation separates prev-30d and last-30d PYQs and mocks", () => {
  const plan = {
    ...initial,
    pyqs: [
      {
        id: "p-old",
        date: "2026-11-10",
        name: "Nov PYQ",
        subject: "Linear Algebra",
        year: 2024,
        attempted: 10,
        correct: 8,
        total: 10,
        score: 8,
        notes: "",
      },
      {
        id: "p-new",
        date: "2026-12-10",
        name: "Dec PYQ",
        subject: "Linear Algebra",
        year: 2025,
        attempted: 10,
        correct: 4,
        total: 10,
        score: 4,
        notes: "",
      },
    ],
  };

  const cur = computeMonthlyProgress(plan, "2026-12-25", "last-30d");
  const prev = computeMonthlyProgress(plan, "2026-12-25", "prev-30d");
  assert.equal(cur.pyqAccuracy, 40);
  assert.equal(prev.pyqAccuracy, 80);
});

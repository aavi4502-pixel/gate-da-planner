import test from "node:test";
import assert from "node:assert/strict";
import {
  DRILL_BANK,
  FULL_PAPERS,
  PAPER_A_QUESTIONS,
  PAPER_B_QUESTIONS,
  PAPER_C_QUESTIONS,
  QUESTION_BANK,
} from "../src/mockQuestions.ts";
import {
  countAvailableDrillQuestions,
  selectFreshDrillQuestion,
  selectQuestions,
} from "../src/mockStudio.ts";
import {
  classifyAttempt,
  computeFullPaperComparison,
} from "../src/mockAnalytics.ts";
import {
  applyRevisionBlock,
  previewRevisionSchedule,
} from "../src/mockRevisionScheduler.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("Papers A, B, C each have 65 questions, 100 marks (15 GA + 85 DA), and 195 total with zero ID/prompt overlap", () => {
  const papers = [PAPER_A_QUESTIONS, PAPER_B_QUESTIONS, PAPER_C_QUESTIONS];
  assert.equal(QUESTION_BANK.length, 195);

  const allIds = new Set();
  const allPrompts = new Set();

  for (const paper of papers) {
    assert.equal(paper.length, 65);
    const ga = paper.filter((q) => q.subject === "General Aptitude");
    const da = paper.filter((q) => q.subject !== "General Aptitude");
    assert.equal(ga.length, 10);
    assert.equal(da.length, 55);
    assert.equal(
      ga.reduce((s, q) => s + q.marks, 0),
      15,
    );
    assert.equal(
      da.reduce((s, q) => s + q.marks, 0),
      85,
    );
    assert.ok(paper.some((q) => q.type === "MCQ"));
    assert.ok(paper.some((q) => q.type === "MSQ"));
    assert.ok(paper.some((q) => q.type === "NAT"));

    for (const q of paper) {
      assert.equal(allIds.has(q.id), false, `Duplicate ID ${q.id}`);
      assert.equal(
        allPrompts.has(q.prompt.trim().toLowerCase()),
        false,
        `Duplicate prompt in ${q.id}`,
      );
      allIds.add(q.id);
      allPrompts.add(q.prompt.trim().toLowerCase());
    }
  }

  // Drill bank is also completely disjoint from Papers A, B, C
  for (const dq of DRILL_BANK) {
    assert.equal(allIds.has(dq.id), false, `Drill ID overlaps paper: ${dq.id}`);
    assert.equal(
      allPrompts.has(dq.prompt.trim().toLowerCase()),
      false,
      `Drill prompt overlaps paper: ${dq.id}`,
    );
  }
});

test("Drill-pool isolation: custom and revision mocks never leak Paper A/B/C questions", () => {
  const paperIds = new Set(QUESTION_BANK.map((q) => q.id));

  const custom = selectQuestions({
    subject: "Probability and Statistics",
    difficulty: "adaptive",
    count: 10,
    mode: "custom",
  });
  assert.ok(custom.length > 0);
  for (const q of custom) {
    assert.equal(paperIds.has(q.id), false);
  }

  const rev = selectQuestions({
    subject: "Mixed",
    difficulty: "adaptive",
    count: 5,
    mode: "revision",
    weakestTopic: "Bayes' theorem",
  });
  for (const q of rev) {
    assert.equal(paperIds.has(q.id), false);
  }

  const avail = countAvailableDrillQuestions({
    subject: "Linear Algebra",
    difficulty: "easy",
  });
  assert.ok(avail >= 1 && avail < 10);

  const fresh = selectFreshDrillQuestion({
    topic: "Bayes' theorem",
    subject: "Probability and Statistics",
    excludeIds: new Set(["drill-ps-2"]),
  });
  assert.ok(fresh && fresh.id !== "drill-ps-2");
  assert.equal(paperIds.has(fresh.id), false);
  assert.equal(Object.keys(FULL_PAPERS).length, 3);
});

test("Repeat-attempt labeling, full-paper comparison, and old-backup compatibility", () => {
  const a1 = {
    id: "att-1",
    date: "2026-12-20",
    title: "Paper A — Attempt #1",
    mode: "full-blueprint",
    paperId: "paper-a",
    paperVersion: "v1",
    attemptNumber: 1,
    subjectFilter: "Mixed",
    difficulty: "adaptive",
    durationMinutes: 180,
    timeSpentSeconds: 9000,
    autoSubmitted: false,
    totalQuestions: 65,
    attemptedCount: 60,
    correctCount: 40,
    rawMarks: 52,
    maxMarks: 100,
    projectedScore: 52,
    daMarks: 42,
    daMaxMarks: 85,
    gaMarks: 10,
    gaMaxMarks: 15,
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
  };
  const a1Retake = { ...a1, id: "att-2", attemptNumber: 2, projectedScore: 80 };
  const b1 = {
    ...a1,
    id: "att-3",
    paperId: "paper-b",
    attemptNumber: 1,
    projectedScore: 64,
    topicBreakdown: [
      {
        topic: "Bayes' theorem",
        subject: "Probability and Statistics",
        attempted: 2,
        correct: 2,
        total: 2,
        accuracy: 100,
        marks: 4,
        maxMarks: 4,
      },
    ],
  };
  const legacy = {
    ...a1,
    id: "att-legacy",
    paperId: undefined,
    attemptNumber: undefined,
  };
  const practice = { ...a1, id: "att-prac", mode: "custom", paperId: "drill" };

  assert.equal(classifyAttempt(a1), "First attempt");
  assert.equal(classifyAttempt(a1Retake), "Retake");
  assert.equal(classifyAttempt(legacy), "Legacy / Unassigned");
  assert.equal(classifyAttempt(practice), "Practice");

  const cmp = computeFullPaperComparison([a1, a1Retake, b1, practice], 50, 60);
  assert.equal(cmp.firstAttempts.length, 2);
  assert.equal(cmp.firstAttemptAvg, 58);
  assert.equal(cmp.topicDeltas[0].deltaAccuracy, 100);

  // Old backup without paperId/attemptNumber/mistakeReasons restores cleanly
  const restored = parseBackup(
    serialize({ ...initial, mockStudioAttempts: [legacy] }),
  );
  assert.equal(restored.mockStudioAttempts?.length, 1);
  assert.equal(restored.mockStudioAttempts?.[0].paperId, undefined);
});

test("Revision scheduler respects rest days, daily budget, and existing sessions", () => {
  const plan = {
    ...initial,
    activeDays: [0, 1, 2, 3, 4, 5], // Saturday (6) is rest day
    minutes: 180,
    sessions: {
      "2026-12-27": [
        { id: "c1", category: 0, title: "Existing", minutes: 120, links: [], checked: true },
      ],
    },
  };
  // 2026-12-25 is Friday; 2026-12-26 is Saturday (rest day -> skipped), picks 2026-12-27
  const preview = previewRevisionSchedule(plan, {
    topic: "Bayes' theorem",
    subject: "Probability and Statistics",
    reason: "concept-gap",
    today: "2026-12-25",
    minutes: 30,
  });
  assert.equal(preview.canFit, true);
  assert.equal(preview.skippedRestDays, 1);
  assert.equal(preview.targetDate, "2026-12-27");
  assert.equal(preview.preservedSessionsCount, 1);

  const updated = applyRevisionBlock(plan, preview);
  assert.equal(updated.sessions["2026-12-27"].length, 2);
  assert.equal(updated.sessions["2026-12-27"][0].checked, true);
});

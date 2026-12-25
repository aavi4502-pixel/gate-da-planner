import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateMockAttempt,
  FULL_MOCK_BLUEPRINT,
  scoreQuestion,
  selectQuestions,
  tickTimer,
} from "../src/mockStudio.ts";
import { QUESTION_BANK } from "../src/mockQuestions.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("MCQ negative marking: 1-mark wrong = -1/3, 2-mark wrong = -2/3", () => {
  const q1 = QUESTION_BANK.find((q) => q.type === "MCQ" && q.marks === 1);
  const q2 = QUESTION_BANK.find((q) => q.type === "MCQ" && q.marks === 2);
  assert.ok(q1 && q2);

  const wrong1 = (q1.correctOption + 1) % q1.options.length;
  const wrong2 = (q2.correctOption + 1) % q2.options.length;

  assert.equal(scoreQuestion(q1, { type: "MCQ", option: q1.correctOption }).marks, 1);
  assert.equal(scoreQuestion(q1, { type: "MCQ", option: wrong1 }).marks, -0.33);
  assert.equal(scoreQuestion(q2, { type: "MCQ", option: wrong2 }).marks, -0.67);
});

test("MSQ scoring: exact match gets full marks, wrong has no negative marking", () => {
  const msq = QUESTION_BANK.find((q) => q.type === "MSQ");
  assert.ok(msq);

  assert.equal(
    scoreQuestion(msq, { type: "MSQ", options: msq.correctOptions }).marks,
    msq.marks,
  );
  assert.equal(scoreQuestion(msq, { type: "MSQ", options: [0] }).marks, 0);
});

test("NAT scoring: within tolerance gets full marks, wrong has no negative marking", () => {
  const nat = QUESTION_BANK.find((q) => q.type === "NAT");
  assert.ok(nat);

  assert.equal(
    scoreQuestion(nat, { type: "NAT", value: String(nat.correctNumber) }).marks,
    nat.marks,
  );
  assert.equal(scoreQuestion(nat, { type: "NAT", value: "99999" }).marks, 0);
});

test("Section-wise DA & GA scores, projected score, and weakest topic detection", () => {
  const daQ = QUESTION_BANK.find((q) => q.subject !== "General Aptitude" && q.type === "MCQ");
  const gaQ = QUESTION_BANK.find((q) => q.subject === "General Aptitude" && q.type === "MCQ");
  assert.ok(daQ && gaQ);

  const wrongDa = (daQ.correctOption + 1) % daQ.options.length;
  const attempt = evaluateMockAttempt(
    [daQ, gaQ],
    {
      [daQ.id]: { type: "MCQ", option: wrongDa },
      [gaQ.id]: { type: "MCQ", option: gaQ.correctOption },
    },
    {
      id: "attempt-1",
      date: "2026-12-25",
      title: "Test Mock",
      mode: "custom",
      subjectFilter: "Mixed",
      difficulty: "adaptive",
      durationMinutes: 30,
      timeSpentSeconds: 120,
      autoSubmitted: false,
    },
  );

  assert.equal(attempt.gaMarks, gaQ.marks);
  assert.ok(attempt.daMarks < 0);
  assert.equal(attempt.weakestTopic, daQ.topic);
  assert.equal(
    attempt.projectedScore,
    Math.round(((attempt.rawMarks / attempt.maxMarks) * 100) * 100) / 100,
  );
});

test("Timer warns under 1 minute and auto-submits at zero", () => {
  const low = tickTimer(60);
  assert.equal(low.remainingSeconds, 59);
  assert.equal(low.isLowTime, true);
  assert.equal(low.shouldAutoSubmit, false);

  const zero = tickTimer(1);
  assert.equal(zero.remainingSeconds, 0);
  assert.equal(zero.shouldAutoSubmit, true);
});

test("Backup and restore preserves Mock Studio attempts", () => {
  const daQ = QUESTION_BANK[0];
  const attempt = evaluateMockAttempt(
    [daQ],
    { [daQ.id]: { type: "MCQ", option: daQ.correctOption ?? 0 } },
    {
      id: "mock-studio-1",
      date: "2026-12-25",
      title: "Backup Test Mock",
      mode: "custom",
      subjectFilter: "Mixed",
      difficulty: "adaptive",
      durationMinutes: 15,
      timeSpentSeconds: 60,
      autoSubmitted: false,
    },
  );
  const plan = {
    ...initial,
    mockStudioAttempts: [attempt],
  };
  const restored = parseBackup(serialize(plan));
  assert.equal(restored.mockStudioAttempts?.length, 1);
  assert.equal(restored.mockStudioAttempts?.[0].id, "mock-studio-1");
});

test("Question bank has >= 65 unique curated questions", () => {
  assert.ok(QUESTION_BANK.length >= 65);
  const ids = new Set(QUESTION_BANK.map((q) => q.id));
  assert.equal(ids.size, QUESTION_BANK.length);
});

test("Full 65-question blueprint: no duplicates, exact DA/GA distribution, 180-min timer, and score/backup", () => {
  const full = selectQuestions({
    subject: "Mixed",
    difficulty: "adaptive",
    count: FULL_MOCK_BLUEPRINT.totalQuestions,
    mode: "full-blueprint",
    blueprint: FULL_MOCK_BLUEPRINT,
  });

  assert.equal(full.length, 65);
  assert.equal(new Set(full.map((q) => q.id)).size, 65);

  const ga = full.filter((q) => q.subject === "General Aptitude");
  const da = full.filter((q) => q.subject !== "General Aptitude");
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
  assert.equal(FULL_MOCK_BLUEPRINT.durationMinutes, 180);

  const timer180 = tickTimer(FULL_MOCK_BLUEPRINT.durationMinutes * 60);
  assert.equal(timer180.remainingSeconds, 10799);
  assert.equal(timer180.isLowTime, false);
  assert.equal(timer180.shouldAutoSubmit, false);

  const answers = {};
  for (const q of full) {
    if (q.type === "MCQ") answers[q.id] = { type: "MCQ", option: q.correctOption };
    else if (q.type === "MSQ") answers[q.id] = { type: "MSQ", options: q.correctOptions };
    else answers[q.id] = { type: "NAT", value: String(q.correctNumber) };
  }
  const attempt = evaluateMockAttempt(full, answers, {
    id: "full-mock-1",
    date: "2026-12-25",
    title: "Full GATE DA Mock (65Q / 180m)",
    mode: "full-blueprint",
    subjectFilter: "Mixed",
    difficulty: "adaptive",
    durationMinutes: 180,
    timeSpentSeconds: 5400,
    autoSubmitted: false,
  });
  assert.equal(attempt.rawMarks, 100);
  assert.equal(attempt.projectedScore, 100);
  assert.equal(attempt.daMarks, 85);
  assert.equal(attempt.gaMarks, 15);

  const restored = parseBackup(
    serialize({ ...initial, mockStudioAttempts: [attempt] }),
  );
  assert.equal(restored.mockStudioAttempts?.[0].projectedScore, 100);
});

test("Partial MSQ gets 0 marks and revision mode prioritizes weakest topic without duplicates", () => {
  const msq = QUESTION_BANK.find(
    (q) => q.type === "MSQ" && (q.correctOptions?.length ?? 0) >= 2,
  );
  assert.ok(msq);
  const partial = scoreQuestion(msq, {
    type: "MSQ",
    options: [msq.correctOptions[0]],
  });
  assert.equal(partial.marks, 0);
  assert.equal(partial.isCorrect, false);
  assert.equal(partial.isAttempted, true);

  const rev = selectQuestions({
    subject: "Mixed",
    difficulty: "adaptive",
    count: 5,
    mode: "revision",
    weakestTopic: msq.topic,
  });
  assert.equal(rev.length, 5);
  assert.equal(rev[0].topic, msq.topic);
  assert.equal(new Set(rev.map((q) => q.id)).size, 5);
});

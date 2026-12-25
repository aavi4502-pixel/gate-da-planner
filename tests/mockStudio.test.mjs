import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateMockAttempt,
  FULL_MOCK_BLUEPRINT,
  scoreQuestion,
  selectQuestions,
  tickTimer,
} from "../src/mockStudio.ts";
import { computeAnalyticsSummary } from "../src/mockAnalytics.ts";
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
  const daQ = QUESTION_BANK.find((q) => q.subject !== "General Aptitude" && q.type === "MCQ" && q.marks === 2);
  const gaQ = QUESTION_BANK.find((q) => q.subject === "General Aptitude" && q.type === "MCQ" && q.marks === 1);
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
  assert.equal(attempt.projectedScore, 11.11);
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
    weakestTopic: "Bayes' theorem",
  });
  assert.equal(rev.length, 5);
  assert.equal(rev[0].topic, "Bayes' theorem");
  assert.equal(new Set(rev.map((q) => q.id)).size, 5);
});

test("NAT accepts equivalent numeric representations like 34.0 for 34", () => {
  const nat = QUESTION_BANK.find((q) => q.id === "pa-da-5"); // correctNumber: 34
  assert.ok(nat);
  assert.equal(scoreQuestion(nat, { type: "NAT", value: "34.0" }).marks, nat.marks);
  assert.equal(scoreQuestion(nat, { type: "NAT", value: " 34.00 " }).marks, nat.marks);
});

test("Exact penalty summation: +1, +1, -2/3 on 7-mark test yields 4/3 (19.05%)", () => {
  const qWrong2M = QUESTION_BANK.find((q) => q.id === "pa-da-26"); // 2M MCQ
  const qNat1 = QUESTION_BANK.find((q) => q.id === "pa-da-1"); // 1M NAT
  const qMsq2 = QUESTION_BANK.find((q) => q.id === "pa-da-27"); // 2M MSQ
  const qNat2 = QUESTION_BANK.find((q) => q.id === "pa-da-2"); // 1M NAT
  const qNat3 = QUESTION_BANK.find((q) => q.id === "pa-da-5"); // 1M NAT
  assert.ok(qWrong2M && qNat1 && qMsq2 && qNat2 && qNat3);

  const wrongOpt = (qWrong2M.correctOption + 1) % qWrong2M.options.length;
  const attempt = evaluateMockAttempt(
    [qWrong2M, qNat1, qMsq2, qNat2, qNat3],
    {
      [qWrong2M.id]: { type: "MCQ", option: wrongOpt },
      [qNat1.id]: { type: "NAT", value: "3.50" },
      [qMsq2.id]: { type: "MSQ", options: [qMsq2.correctOptions[0]] },
      [qNat2.id]: { type: "NAT", value: "2.1" },
    },
    {
      id: "exact-7m",
      date: "2026-12-25",
      title: "7-Mark Precision Test",
      mode: "custom",
      subjectFilter: "Mixed",
      difficulty: "adaptive",
      durationMinutes: 15,
      timeSpentSeconds: 120,
      autoSubmitted: false,
    },
  );

  assert.equal(attempt.maxMarks, 7);
  assert.equal(attempt.rawMarks, 1.33);
  assert.equal(attempt.projectedScore, 19.05);
  const analytics = computeAnalyticsSummary([attempt]);
  assert.equal(analytics.latestScore, 19.05);
});

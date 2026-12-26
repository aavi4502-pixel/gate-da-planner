import test from "node:test";
import assert from "node:assert/strict";
import { DRILL_BANK, PAPER_A_QUESTIONS } from "../src/mockQuestions.ts";
import { scoreQuestion } from "../src/mockStudio.ts";
import { TUTOR_NOTES } from "../src/tutorNotes.ts";
import { retrieveTutorNotes } from "../src/tutorRetriever.ts";
import { explainMistake } from "../src/tutorEngine.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("Tutor notes cover all 71 DRILL_BANK drills across all subjects with valid sourceMeta and reviewed status", () => {
  assert.equal(TUTOR_NOTES.length, DRILL_BANK.length);
  assert.equal(TUTOR_NOTES.length, 71);
  const reviewed = TUTOR_NOTES.filter((n) => n.reviewStatus === "reviewed");
  assert.equal(reviewed.length, 71);
  for (const n of TUTOR_NOTES) {
    assert.ok(n.conceptNote && n.workedSolution && n.commonMistakes && n.assumptions && n.sourceRef);
    assert.ok(n.sourceMeta.title.length > 0);
    assert.ok(n.sourceMeta.editionOrVersion.length > 0);
    assert.ok(n.sourceMeta.url.startsWith("https://"));
    assert.ok(n.sourceMeta.section.length > 0);
    assert.match(n.sourceMeta.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("Local browser tutorReviews (reviewer, date, status) survive backup round-trip", () => {
  const plan = {
    ...initial,
    tutorReviews: {
      "note-ps-2": {
        status: "reviewed",
        reviewer: "Avinash",
        reviewedAt: "2026-12-26",
      },
    },
  };
  const restored = parseBackup(serialize(plan));
  assert.equal(restored.tutorReviews?.["note-ps-2"]?.status, "reviewed");
  assert.equal(restored.tutorReviews?.["note-ps-2"]?.reviewer, "Avinash");
  assert.equal(restored.tutorReviews?.["note-ps-2"]?.reviewedAt, "2026-12-26");
});

test("Reversed conditional probability is detected and cites Bayes note", async () => {
  const q = DRILL_BANK.find((x) => x.id === "drill-ps-2");
  assert.ok(q);
  const ans = { type: "NAT", value: "0.6" };
  const res = scoreQuestion(q, ans);
  assert.equal(res.isCorrect, false);
  assert.equal(res.marks, 0);

  const exp = await explainMistake({
    question: q,
    userAnswer: ans,
    scoreResult: res,
  });
  assert.equal(exp.mode, "worked-solution");
  assert.equal(exp.label, "Worked solution");
  assert.equal(exp.modelTested, false);
  assert.ok(exp.possibleMistake?.includes("P(B|A)"));
  assert.ok(exp.citations.some((c) => c.id === "note-ps-2"));
});

test("Linear algebra calculation error (ad+bc instead of ad-bc) is detected", async () => {
  const q = DRILL_BANK.find((x) => x.id === "drill-la-2");
  assert.ok(q);
  const ans = { type: "NAT", value: "16" };
  const res = scoreQuestion(q, ans);
  assert.equal(res.isCorrect, false);

  const exp = await explainMistake({
    question: q,
    userAnswer: ans,
    scoreResult: res,
  });
  assert.ok(exp.possibleMistake?.includes("ad + bc"));
  assert.ok(exp.citations.some((c) => c.id === "note-la-2"));
});

test("Unanswered question teaches the first step", async () => {
  const q = DRILL_BANK.find((x) => x.id === "drill-ps-1");
  assert.ok(q);
  const res = scoreQuestion(q, undefined);
  assert.equal(res.isAttempted, false);

  const exp = await explainMistake({
    question: q,
    userAnswer: undefined,
    scoreResult: res,
  });
  assert.ok(exp.explanation.startsWith("First step:"));
  assert.ok(exp.citations.some((c) => c.id === "note-ps-1"));
});

test("Missing source material falls back to verified solution with empty citations", async () => {
  const q = DRILL_BANK.find((x) => x.id === "drill-pds-1");
  assert.ok(q);
  const ans = { type: "MCQ", option: 0 };
  const res = scoreQuestion(q, ans);

  const exp = await explainMistake({
    question: q,
    userAnswer: ans,
    scoreResult: res,
    notesPool: [],
  });
  assert.equal(exp.mode, "worked-solution");
  assert.equal(exp.citations.length, 0);
  assert.equal(exp.explanation, q.explanation);
});

test("Unavailable endpoint gracefully falls back to Worked solution", async () => {
  const q = DRILL_BANK.find((x) => x.id === "drill-la-1");
  assert.ok(q);
  const ans = { type: "NAT", value: "10" };
  const res = scoreQuestion(q, ans);

  const exp = await explainMistake({
    question: q,
    userAnswer: ans,
    scoreResult: res,
    endpointUrl: "https://invalid.example.local/tutor",
    fetchImpl: async () => {
      throw new Error("Network unavailable");
    },
  });
  assert.equal(exp.mode, "worked-solution");
  assert.equal(exp.label, "Worked solution");
  assert.equal(exp.endpointUnavailable, true);
  assert.equal(exp.modelTested, false);
  assert.ok(exp.citations.some((c) => c.id === "note-la-1"));
});

test("Attempt to request an unseen full-paper question is refused", async () => {
  const paperQ = PAPER_A_QUESTIONS[0];
  const retrieval = retrieveTutorNotes(paperQ);
  assert.equal(retrieval.refused, true);
  assert.equal(retrieval.notes.length, 0);

  const exp = await explainMistake({
    question: paperQ,
    userAnswer: undefined,
    scoreResult: scoreQuestion(paperQ, undefined),
  });
  assert.equal(exp.mode, "refused");
  assert.equal(exp.citations.length, 0);
});

test("Every reviewed Probability & Linear Algebra drill note has complete offline explanation, tolerance, unanswered hint, and citation", async () => {
  for (const note of TUTOR_NOTES) {
    const q = DRILL_BANK.find((d) => d.id === note.drillQuestionId);
    assert.ok(q, `Missing drill question ${note.drillQuestionId}`);

    // 1. Correct answer & tolerance check
    const correctAns =
      q.type === "NAT"
        ? { type: "NAT", value: String((q.correctNumber ?? 0) + (q.tolerance ?? 0) * 0.5) }
        : q.type === "MSQ"
          ? { type: "MSQ", options: q.correctOptions ?? [] }
          : { type: "MCQ", option: q.correctOption ?? 0 };
    const correctRes = scoreQuestion(q, correctAns);
    assert.equal(correctRes.isCorrect, true, `${q.id} tolerance failed`);

    // 2. Wrong answer offline explanation check
    const wrongAns =
      q.type === "NAT"
        ? { type: "NAT", value: "9999" }
        : q.type === "MSQ"
          ? { type: "MSQ", options: [((q.correctOptions?.[0] ?? 0) + 1) % (q.options?.length ?? 4)] }
          : { type: "MCQ", option: ((q.correctOption ?? 0) + 1) % (q.options?.length ?? 4) };
    const wrongRes = scoreQuestion(q, wrongAns);
    assert.equal(wrongRes.isCorrect, false);

    const wrongExp = await explainMistake({
      question: q,
      userAnswer: wrongAns,
      scoreResult: wrongRes,
    });
    assert.equal(wrongExp.mode, "worked-solution");
    assert.equal(wrongExp.modelTested, false);
    assert.ok(wrongExp.possibleMistake?.startsWith("One possible mistake is"));
    assert.ok(wrongExp.explanation.includes("Concept:"));
    assert.ok(wrongExp.explanation.includes("Steps:"));
    assert.ok(wrongExp.explanation.includes("Correct answer:"));
    assert.ok(wrongExp.explanation.includes("Common mistakes:"));
    assert.ok(wrongExp.explanation.includes("Reviewed source:"));
    assert.ok(wrongExp.citations.some((c) => c.id === note.id));

    // 3. Unanswered behavior check
    const unansRes = scoreQuestion(q, undefined);
    const unansExp = await explainMistake({
      question: q,
      userAnswer: undefined,
      scoreResult: unansRes,
    });
    assert.equal(unansExp.possibleMistake, null);
    assert.ok(unansExp.explanation.startsWith("First step:"));
  }
});

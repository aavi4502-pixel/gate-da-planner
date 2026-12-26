import test from "node:test";
import assert from "node:assert/strict";
import { ADDITIONAL_DRILL_QUESTIONS } from "../src/drillQuestionsAdditional.ts";
import { DRILL_BANK, QUESTION_BANK } from "../src/mockQuestions.ts";
import {
  countAvailableDrillQuestions,
  evaluateMockAttempt,
  scoreQuestion,
  selectQuestions,
} from "../src/mockStudio.ts";
import { TUTOR_NOTES } from "../src/tutorNotes.ts";
import { retrieveTutorNotes } from "../src/tutorRetriever.ts";
import { explainMistake } from "../src/tutorEngine.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("Expanded drill bank adds 48 unique questions (12 each for ML, Algorithms, DBMS, AI) with zero paper overlap", () => {
  assert.equal(ADDITIONAL_DRILL_QUESTIONS.length, 48);
  assert.equal(DRILL_BANK.length, 71);

  const bySubject = new Map();
  for (const q of ADDITIONAL_DRILL_QUESTIONS) {
    bySubject.set(q.subject, (bySubject.get(q.subject) ?? 0) + 1);
  }
  assert.equal(bySubject.get("Machine Learning"), 12);
  assert.equal(bySubject.get("Algorithms"), 12);
  assert.equal(bySubject.get("Database Management and Warehousing"), 12);
  assert.equal(bySubject.get("Artificial Intelligence"), 12);

  const drillIds = new Set(DRILL_BANK.map((q) => q.id));
  const drillPrompts = new Set(DRILL_BANK.map((q) => q.prompt.trim().toLowerCase()));
  assert.equal(drillIds.size, DRILL_BANK.length);
  assert.equal(drillPrompts.size, DRILL_BANK.length);

  for (const pq of QUESTION_BANK) {
    assert.equal(drillIds.has(pq.id), false);
    assert.equal(drillPrompts.has(pq.prompt.trim().toLowerCase()), false);
  }
});

test("All 16 new learning sets follow beginner -> worked -> followup stage ordering with valid keys & tolerances", async () => {
  for (let i = 0; i < ADDITIONAL_DRILL_QUESTIONS.length; i += 3) {
    const [b, w, f] = ADDITIONAL_DRILL_QUESTIONS.slice(i, i + 3);
    assert.equal(b.drillLevel, "beginner");
    assert.equal(w.drillLevel, "worked");
    assert.equal(f.drillLevel, "followup");
    assert.equal(b.subject, w.subject);
    assert.equal(w.subject, f.subject);
    assert.equal(b.topic, w.topic);
    assert.equal(w.topic, f.topic);
  }

  const noteByDrillId = new Map(TUTOR_NOTES.map((n) => [n.drillQuestionId, n]));
  for (const q of ADDITIONAL_DRILL_QUESTIONS) {
    assert.ok(q.explanation.length >= 10);
    const note = noteByDrillId.get(q.id);
    assert.ok(note, `Missing tutor note for ${q.id}`);
    assert.equal(note.reviewStatus, "reviewed");
    assert.ok(note.sourceMeta.url.startsWith("https://"));

    const ans =
      q.type === "NAT"
        ? { type: "NAT", value: String(q.correctNumber) }
        : q.type === "MCQ"
          ? { type: "MCQ", option: q.correctOption }
          : { type: "MSQ", options: q.correctOptions };
    assert.equal(scoreQuestion(q, ans).isCorrect, true);

    const unans = await explainMistake({
      question: q,
      userAnswer: undefined,
      scoreResult: scoreQuestion(q, undefined),
    });
    assert.equal(unans.possibleMistake, null);
    assert.ok(unans.explanation.startsWith("First step:"));
    assert.ok(unans.citations.some((c) => c.id === note.id));
  }
});

test("Draft notes stay excluded from tutor retrieval", () => {
  const q = ADDITIONAL_DRILL_QUESTIONS[0];
  const res = retrieveTutorNotes(q, TUTOR_NOTES, {
    "note-ml-lr-1": "draft",
  });
  assert.equal(res.refused, false);
  assert.equal(
    res.notes.some((r) => r.note.id === "note-ml-lr-1"),
    false,
  );
});

test("Subject, topic, and stage filters return accurate counts, stage order, and never leak full-paper questions", () => {
  const paperIds = new Set(QUESTION_BANK.map((q) => q.id));

  const mlSvmCount = countAvailableDrillQuestions({
    subject: "Machine Learning",
    topic: "Support vector machines",
    difficulty: "adaptive",
    stage: "all",
  });
  assert.equal(mlSvmCount, 3);

  const selected = selectQuestions({
    subject: "Machine Learning",
    topic: "Support vector machines",
    difficulty: "adaptive",
    stage: "all",
    count: 10,
    mode: "custom",
  });
  assert.equal(selected.length, 3);
  assert.deepEqual(
    selected.map((q) => q.drillLevel),
    ["beginner", "worked", "followup"],
  );
  for (const q of selected) {
    assert.equal(paperIds.has(q.id), false);
  }

  const workedOnly = selectQuestions({
    subject: "Algorithms",
    topic: "Dynamic programming",
    difficulty: "adaptive",
    stage: "worked",
    count: 5,
    mode: "custom",
  });
  assert.equal(workedOnly.length, 1);
  assert.equal(workedOnly[0].id, "drill-alg-dp-2");
});

test("Practice score stays isolated from full-length mock tracker and survives backup round-trip", () => {
  const qs = selectQuestions({
    subject: "Artificial Intelligence",
    topic: "Bayesian networks",
    difficulty: "adaptive",
    stage: "all",
    count: 3,
    mode: "custom",
  });
  const attempt = evaluateMockAttempt(
    qs,
    { [qs[0].id]: { type: "NAT", value: "2" } },
    {
      id: "drill-att-1",
      date: "2026-12-26",
      title: "Practice Drill: Artificial Intelligence (3Q)",
      mode: "custom",
      paperId: "drill",
      subjectFilter: "Artificial Intelligence",
      difficulty: "adaptive",
      durationMinutes: 15,
      timeSpentSeconds: 60,
      autoSubmitted: false,
    },
  );
  const plan = {
    ...initial,
    mockStudioAttempts: [attempt],
    mocks: [],
  };
  assert.equal(plan.mocks.length, 0);
  const restored = parseBackup(serialize(plan));
  assert.equal(restored.mockStudioAttempts?.length, 1);
  assert.equal(restored.mocks.length, 0);
});

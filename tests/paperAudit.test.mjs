import test from "node:test";
import assert from "node:assert/strict";
import { PAPER_AUDIT_RECORDS } from "../src/paperAudit.ts";
import {
  PAPER_A_QUESTIONS,
  PAPER_B_QUESTIONS,
  PAPER_C_QUESTIONS,
  QUESTION_BANK,
} from "../src/mockQuestions.ts";
import { retrieveTutorNotes } from "../src/tutorRetriever.ts";
import { scoreQuestion } from "../src/mockStudio.ts";

test("Every one of the 195 Paper A/B/C questions has review metadata and preserves 65Q/100M blueprint", () => {
  assert.equal(PAPER_AUDIT_RECORDS.length, 195);
  assert.equal(QUESTION_BANK.length, 195);

  const byId = new Map(PAPER_AUDIT_RECORDS.map((r) => [r.id, r]));
  for (const [paperId, qs] of [
    ["paper-a", PAPER_A_QUESTIONS],
    ["paper-b", PAPER_B_QUESTIONS],
    ["paper-c", PAPER_C_QUESTIONS],
  ]) {
    assert.equal(qs.length, 65);
    const totalMarks = qs.reduce((s, q) => s + q.marks, 0);
    assert.equal(totalMarks, 100);
    for (const q of qs) {
      const rec = byId.get(q.id);
      assert.ok(rec, `Missing audit record for ${q.id}`);
      assert.equal(rec.paperId, paperId);
      assert.ok(rec.reviewedBy.length > 0);
      assert.match(rec.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(retrieveTutorNotes(q).refused, true);
    }
  }

  const flagged = PAPER_AUDIT_RECORDS.filter((r) => r.status === "flagged");
  assert.equal(flagged.length, 0);
});

test("pa-da-44 accepts 11 and rejects 10 or 12", () => {
  const q = PAPER_A_QUESTIONS.find((x) => x.id === "pa-da-44");
  assert.ok(q);
  assert.equal(q.tolerance, 0.01);
  assert.equal(scoreQuestion(q, { type: "NAT", value: "11" }).marks, 2);
  assert.equal(scoreQuestion(q, { type: "NAT", value: "10" }).marks, 0);
  assert.equal(scoreQuestion(q, { type: "NAT", value: "12" }).marks, 0);
});

test("pb-ga-9 states non-empty assumption explicitly and scores [1, 2] as exact match", () => {
  const q = PAPER_B_QUESTIONS.find((x) => x.id === "pb-ga-9");
  assert.ok(q);
  assert.ok(q.prompt.includes("non-empty"));
  assert.equal(scoreQuestion(q, { type: "MSQ", options: [1, 2] }).marks, 2);
  assert.equal(scoreQuestion(q, { type: "MSQ", options: [2] }).marks, 0);
});

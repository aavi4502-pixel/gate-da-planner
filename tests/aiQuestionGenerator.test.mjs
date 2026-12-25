import test from "node:test";
import assert from "node:assert/strict";
import {
  generatePracticeQuestions,
  retrieveReviewedNotesForGeneration,
  scoreGeneratedDraft,
  validateGeneratedQuestion,
} from "../src/aiQuestionGenerator.ts";
import { TUTOR_NOTES } from "../src/tutorNotes.ts";
import { initial } from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";

test("Retrieves only reviewed notes and excludes draft or full-paper notes", () => {
  const unapproved = retrieveReviewedNotesForGeneration({
    subject: "Linear Algebra",
    topic: "Determinants",
    reviewOverrides: { "note-la-2": "draft" },
  });
  assert.equal(unapproved.available, false);
  assert.equal(unapproved.notes.length, 0);

  const approved = retrieveReviewedNotesForGeneration({
    subject: "Linear Algebra",
    topic: "Determinants",
  });
  assert.equal(approved.available, true);
  assert.equal(approved.notes.length, 1);
  assert.equal(approved.notes[0].id, "note-la-2");

  // Full-paper IDs are excluded even if injected into a pool
  const paperInjected = retrieveReviewedNotesForGeneration({
    subject: "Probability and Statistics",
    topic: "Bayes' theorem",
    notesPool: [
      { ...TUTOR_NOTES[1], drillQuestionId: "pa-da-26", reviewStatus: "reviewed" },
    ],
  });
  assert.equal(paperInjected.available, false);
});

test("Returns clear unavailable message when endpoint is missing or unreachable", async () => {
  const noEndpoint = await generatePracticeQuestions({
    subject: "Probability and Statistics",
    topic: "Bayes' theorem",
    type: "NAT",
    difficulty: "medium",
    count: 1,
    reviewOverrides: { "note-ps-2": "reviewed" },
  });
  assert.equal(noEndpoint.ok, false);
  assert.ok(noEndpoint.unavailableReason?.includes("no server-side LLM endpoint"));

  const downEndpoint = await generatePracticeQuestions({
    subject: "Probability and Statistics",
    topic: "Bayes' theorem",
    type: "NAT",
    difficulty: "medium",
    count: 1,
    endpointUrl: "http://127.0.0.1:59999/api/generate-question",
    reviewOverrides: { "note-ps-2": "reviewed" },
    fetchImpl: async () => {
      throw new Error("Connection refused");
    },
  });
  assert.equal(downEndpoint.ok, false);
  assert.ok(downEndpoint.unavailableReason?.includes("AI endpoint unavailable"));
});

test("Validates MCQ, MSQ, NAT, rejects malformed output and contradictory answers", () => {
  // Malformed
  const bad = validateGeneratedQuestion(
    { topic: "Bayes' theorem", type: "MCQ" },
    {
      expectedSubject: "Probability and Statistics",
      expectedTopic: "Bayes' theorem",
      expectedType: "MCQ",
      expectedDifficulty: "medium",
      retrievedNoteIds: ["note-ps-2"],
      id: "ai-bad",
    },
  );
  assert.equal(bad.ok, false);

  // Contradictory NAT answer vs explanation
  const contradicted = validateGeneratedQuestion(
    {
      topic: "Bayes' theorem",
      type: "NAT",
      difficulty: "medium",
      marks: 2,
      prompt: "Compute P(A|B) given P(A)=0.5, P(B|A)=0.8, P(B)=0.5.",
      correctNumber: 0.25,
      tolerance: 0.01,
      explanation: "P(A|B) = 0.8 * 0.5 / 0.5 = 0.80",
      sourceNoteIds: ["note-ps-2"],
    },
    {
      expectedSubject: "Probability and Statistics",
      expectedTopic: "Bayes' theorem",
      expectedType: "NAT",
      expectedDifficulty: "medium",
      retrievedNoteIds: ["note-ps-2"],
      id: "ai-contra",
    },
  );
  assert.equal(contradicted.ok, false);

  // Valid MCQ, MSQ, NAT
  const mcq = validateGeneratedQuestion(
    {
      topic: "Bayes' theorem",
      type: "MCQ",
      difficulty: "easy",
      marks: 1,
      prompt: "Which formula represents Bayes' theorem for P(A|B)?",
      options: ["P(B|A)P(A)/P(B)", "P(A|B)P(B)", "P(A)+P(B)", "P(A)P(B)"],
      correctOption: 0,
      explanation: "By Bayes' rule, P(A|B) = P(B|A)P(A)/P(B).",
      sourceNoteIds: ["note-ps-2"],
    },
    {
      expectedSubject: "Probability and Statistics",
      expectedTopic: "Bayes' theorem",
      expectedType: "MCQ",
      expectedDifficulty: "easy",
      retrievedNoteIds: ["note-ps-2"],
      id: "ai-mcq",
    },
  );
  assert.equal(mcq.ok, true);
  assert.equal(mcq.record.status, "ai-draft");

  const msq = validateGeneratedQuestion(
    {
      topic: "Bayes' theorem",
      type: "MSQ",
      difficulty: "medium",
      marks: 2,
      prompt: "Which quantities appear in the denominator P(B) of Bayes' theorem?",
      options: ["P(B|A)P(A)", "P(B|¬A)P(¬A)", "P(A|B)", "P(B|A)+P(A)"],
      correctOptions: [0, 1],
      explanation: "Total probability P(B) = P(B|A)P(A) + P(B|¬A)P(¬A).",
      sourceNoteIds: ["note-ps-2"],
    },
    {
      expectedSubject: "Probability and Statistics",
      expectedTopic: "Bayes' theorem",
      expectedType: "MSQ",
      expectedDifficulty: "medium",
      retrievedNoteIds: ["note-ps-2"],
      id: "ai-msq",
    },
  );
  assert.equal(msq.ok, true);

  const nat = validateGeneratedQuestion(
    {
      topic: "Bayes' theorem",
      type: "NAT",
      difficulty: "hard",
      marks: 2,
      prompt: "If P(A)=0.4, P(B|A)=0.5, P(B)=0.5, compute P(A|B).",
      correctNumber: 0.4,
      tolerance: 0.01,
      explanation: "P(A|B) = (0.5 * 0.4) / 0.5 = 0.4",
      sourceNoteIds: ["note-ps-2"],
    },
    {
      expectedSubject: "Probability and Statistics",
      expectedTopic: "Bayes' theorem",
      expectedType: "NAT",
      expectedDifficulty: "hard",
      retrievedNoteIds: ["note-ps-2"],
      id: "ai-nat",
    },
  );
  assert.equal(nat.ok, true);
  assert.equal(
    scoreGeneratedDraft(nat.record, { type: "NAT", value: "0.405" }).isCorrect,
    true,
  );
});

test("Generated drafts stay isolated from official mock tracker and survive backup round-trip", async () => {
  const res = await generatePracticeQuestions({
    subject: "Probability and Statistics",
    topic: "Bayes' theorem",
    type: "NAT",
    difficulty: "medium",
    count: 1,
    endpointUrl: "http://127.0.0.1:8787/api/generate-question",
    reviewOverrides: { "note-ps-2": "reviewed" },
    makeId: () => "ai-draft-1",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          questions: [
            {
              topic: "Bayes' theorem",
              type: "NAT",
              difficulty: "medium",
              marks: 2,
              prompt: "Given P(A)=0.2, P(B|A)=0.5, P(B)=0.25, find P(A|B).",
              correctNumber: 0.4,
              tolerance: 0.01,
              explanation: "P(A|B) = (0.5 * 0.2) / 0.25 = 0.4",
              sourceNoteIds: ["note-ps-2"],
              modelId: "mock-test-llm",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
  });

  assert.equal(res.ok, true);
  assert.equal(res.generated.length, 1);

  const plan = {
    ...initial,
    generatedQuestions: res.generated,
  };
  assert.equal(plan.mocks.length, 0);
  assert.equal(plan.mockStudioAttempts?.length ?? 0, 0);

  const restored = parseBackup(serialize(plan));
  assert.equal(restored.generatedQuestions?.length, 1);
  assert.equal(restored.generatedQuestions?.[0].id, "ai-draft-1");
  assert.equal(restored.generatedQuestions?.[0].status, "ai-draft");
});

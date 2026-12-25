import { z } from "zod";
import { type MockSubject, type QuestionType } from "./questionTypes.ts";
import { scoreQuestion, type UserAnswer } from "./mockStudio.ts";
import { TUTOR_NOTES, type ReviewStatus, type TutorNote } from "./tutorNotes.ts";

export type GeneratorDifficulty = "easy" | "medium" | "hard";

export interface GeneratedDraftRecord {
  id: string;
  createdAt: string;
  subject: MockSubject;
  topic: string;
  type: QuestionType;
  difficulty: GeneratorDifficulty;
  marks: 1 | 2;
  prompt: string;
  options?: string[];
  correctOption?: number;
  correctOptions?: number[];
  correctNumber?: number;
  tolerance?: number;
  explanation: string;
  sourceNoteIds: string[];
  modelId: string;
  status: "ai-draft" | "approved";
  studentAnswer?: string;
  isCorrect?: boolean;
  feedback?: "useful" | "error";
}

const rawGeneratedSchema = z
  .object({
    topic: z.string().min(1).max(120),
    type: z.enum(["MCQ", "MSQ", "NAT"]),
    difficulty: z.enum(["easy", "medium", "hard"]),
    marks: z.union([z.literal(1), z.literal(2)]),
    prompt: z.string().min(10).max(1000),
    options: z.array(z.string().min(1).max(300)).length(4).optional(),
    correctOption: z.number().int().min(0).max(3).optional(),
    correctOptions: z.array(z.number().int().min(0).max(3)).min(1).max(4).optional(),
    correctNumber: z.number().finite().optional(),
    tolerance: z.number().finite().min(0).max(1).optional(),
    explanation: z.string().min(10).max(1500),
    sourceNoteIds: z.array(z.string().min(1).max(80)).min(1).max(10),
    modelId: z.string().min(1).max(80).optional(),
  })
  .strict();

export function retrieveReviewedNotesForGeneration(options: {
  subject: string;
  topic: string;
  notesPool?: TutorNote[];
  reviewOverrides?: Record<string, ReviewStatus>;
}): { available: boolean; reason?: string; notes: TutorNote[] } {
  const pool = options.notesPool ?? TUTOR_NOTES;
  const matched = pool.filter((n) => {
    const status = options.reviewOverrides?.[n.id] ?? n.reviewStatus;
    return (
      status === "reviewed" &&
      n.subject === options.subject &&
      n.topic.toLowerCase() === options.topic.toLowerCase() &&
      !n.drillQuestionId.startsWith("pa-") &&
      !n.drillQuestionId.startsWith("pb-") &&
      !n.drillQuestionId.startsWith("pc-")
    );
  });

  if (matched.length === 0) {
    return {
      available: false,
      reason: `No reviewed study notes found for "${options.topic}". Approve a note in the Tutor Reviewer Checklist first.`,
      notes: [],
    };
  }

  return { available: true, notes: matched };
}

export function validateGeneratedQuestion(
  raw: unknown,
  context: {
    expectedSubject: MockSubject;
    expectedTopic: string;
    expectedType: QuestionType;
    expectedDifficulty: GeneratorDifficulty;
    retrievedNoteIds: string[];
    id: string;
    createdAt?: string;
  },
): { ok: true; record: GeneratedDraftRecord } | { ok: false; error: string } {
  const parsed = rawGeneratedSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Malformed model output schema." };
  }
  const d = parsed.data;

  if (d.type !== context.expectedType) {
    return { ok: false, error: `Expected ${context.expectedType}, got ${d.type}.` };
  }

  const allowedRefs = new Set(context.retrievedNoteIds);
  if (!d.sourceNoteIds.every((id) => allowedRefs.has(id))) {
    return { ok: false, error: "Citation references an unretrieved or invalid note." };
  }

  if (d.type === "MCQ") {
    if (!d.options || d.correctOption === undefined) {
      return { ok: false, error: "MCQ requires 4 options and correctOption." };
    }
    if (new Set(d.options.map((o) => o.trim().toLowerCase())).size < 4) {
      return { ok: false, error: "MCQ options must be distinct." };
    }
  } else if (d.type === "MSQ") {
    if (!d.options || !d.correctOptions || d.correctOptions.length === 0) {
      return { ok: false, error: "MSQ requires 4 options and non-empty correctOptions." };
    }
    if (new Set(d.options.map((o) => o.trim().toLowerCase())).size < 4) {
      return { ok: false, error: "MSQ options must be distinct." };
    }
    const uniqueSelected = new Set(d.correctOptions);
    if (uniqueSelected.size !== d.correctOptions.length) {
      return { ok: false, error: "MSQ correctOptions must not contain duplicates." };
    }
  } else if (d.type === "NAT") {
    if (d.correctNumber === undefined || d.tolerance === undefined) {
      return { ok: false, error: "NAT requires correctNumber and explicit tolerance." };
    }
    // Deterministic check: if explanation states "= <num>" at the end, verify consistency
    const match = d.explanation.match(/=\s*(-?\d+(?:\.\d+)?)\s*\.?$/);
    if (match) {
      const stated = Number(match[1]);
      if (Number.isFinite(stated) && Math.abs(stated - d.correctNumber) > Math.max(d.tolerance, 0.05)) {
        return {
          ok: false,
          error: `Answer key (${d.correctNumber}) contradicts explanation value (${stated}).`,
        };
      }
    }
  }

  return {
    ok: true,
    record: {
      id: context.id,
      createdAt: context.createdAt ?? new Date().toISOString(),
      subject: context.expectedSubject,
      topic: context.expectedTopic,
      type: d.type,
      difficulty: context.expectedDifficulty,
      marks: d.marks,
      prompt: d.prompt.trim(),
      options: d.options,
      correctOption: d.correctOption,
      correctOptions: d.correctOptions
        ? [...d.correctOptions].sort((a, b) => a - b)
        : undefined,
      correctNumber: d.correctNumber,
      tolerance: d.tolerance,
      explanation: d.explanation.trim(),
      sourceNoteIds: d.sourceNoteIds,
      modelId: d.modelId ?? "external-endpoint",
      status: "ai-draft",
    },
  };
}

export async function generatePracticeQuestions(options: {
  subject: MockSubject;
  topic: string;
  type: QuestionType;
  difficulty: GeneratorDifficulty;
  count: 1 | 3;
  endpointUrl?: string | null;
  notesPool?: TutorNote[];
  reviewOverrides?: Record<string, ReviewStatus>;
  fetchImpl?: typeof fetch;
  makeId?: () => string;
}): Promise<{
  ok: boolean;
  unavailableReason?: string;
  generated: GeneratedDraftRecord[];
  rejectedCount: number;
  errors: string[];
}> {
  const retrieval = retrieveReviewedNotesForGeneration({
    subject: options.subject,
    topic: options.topic,
    notesPool: options.notesPool,
    reviewOverrides: options.reviewOverrides,
  });

  if (!retrieval.available) {
    return {
      ok: false,
      unavailableReason: retrieval.reason,
      generated: [],
      rejectedCount: 0,
      errors: [],
    };
  }

  const endpoint = options.endpointUrl?.trim();
  if (!endpoint) {
    return {
      ok: false,
      unavailableReason:
        "AI question generation is unavailable: no server-side LLM endpoint is configured. Your offline planner, curated Papers A/B/C, and maths drills remain fully usable.",
      generated: [],
      rejectedCount: 0,
      errors: [],
    };
  }

  try {
    const doFetch = options.fetchImpl ?? fetch;
    const res = await doFetch(endpoint, {
      method: "POST",
      signal: options.fetchImpl ? undefined : AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: options.subject,
        topic: options.topic,
        type: options.type,
        difficulty: options.difficulty,
        count: options.count,
        reviewedNotes: retrieval.notes.map((n) => ({
          id: n.id,
          title: n.title,
          conceptNote: n.conceptNote,
          workedSolution: n.workedSolution,
          assumptions: n.assumptions,
          sourceRef: n.sourceRef,
        })),
      }),
    });
    if (!res.ok) {
      throw new Error(`Endpoint returned HTTP ${res.status}`);
    }
    const payload = (await res.json()) as { questions?: unknown[] };
    const items = Array.isArray(payload.questions) ? payload.questions : [];
    const generated: GeneratedDraftRecord[] = [];
    const errors: string[] = [];
    let rejectedCount = 0;

    for (const item of items.slice(0, options.count)) {
      const id = options.makeId ? options.makeId() : `ai-${crypto.randomUUID()}`;
      const v = validateGeneratedQuestion(item, {
        expectedSubject: options.subject,
        expectedTopic: options.topic,
        expectedType: options.type,
        expectedDifficulty: options.difficulty,
        retrievedNoteIds: retrieval.notes.map((n) => n.id),
        id,
      });
      if (v.ok) {
        generated.push(v.record);
      } else {
        rejectedCount++;
        errors.push(v.error);
      }
    }

    return {
      ok: generated.length > 0,
      unavailableReason:
        generated.length === 0
          ? "No generated questions passed validation."
          : undefined,
      generated,
      rejectedCount,
      errors,
    };
  } catch (err) {
    return {
      ok: false,
      unavailableReason:
        err instanceof Error
          ? `AI endpoint unavailable: ${err.message}`
          : "AI endpoint unavailable.",
      generated: [],
      rejectedCount: 0,
      errors: [],
    };
  }
}

export function scoreGeneratedDraft(
  draft: GeneratedDraftRecord,
  answer: UserAnswer,
): { isCorrect: boolean; marks: number } {
  const res = scoreQuestion(
    {
      id: draft.id,
      subject: draft.subject,
      topic: draft.topic,
      type: draft.type,
      difficulty: draft.difficulty === "hard" ? "medium" : draft.difficulty,
      marks: draft.marks,
      prompt: draft.prompt,
      options: draft.options,
      correctOption: draft.correctOption,
      correctOptions: draft.correctOptions,
      correctNumber: draft.correctNumber,
      tolerance: draft.tolerance,
      explanation: draft.explanation,
    },
    answer,
  );
  return { isCorrect: res.isCorrect, marks: res.marks };
}

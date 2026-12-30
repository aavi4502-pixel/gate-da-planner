import { z } from "zod";
import { groups, findTopic } from "./syllabus.ts";
import { type Plan, total } from "./planner.ts";
import { MOCK_SUBJECTS } from "./questionTypes.ts";

const id = z.string().regex(/^[A-Za-z0-9-]{1,80}$/);
const date = z.string().date();
const topic = z.string().refine((value) => !!findTopic(value));
const interventionIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/);
const slot = z
  .object({
    id,
    category: z.number().int().min(0).max(5),
    title: z.string().min(1).max(300),
    minutes: z.number().int().positive().max(1440),
    links: z.array(topic).max(3),
    checked: z.boolean().optional(),
    interventionId: interventionIdSchema.optional(),
    experimentId: interventionIdSchema.optional(),
    retryTopic: z.string().min(1).max(120).optional(),
    retrySubject: z.string().min(1).max(120).optional(),
    sourceQuestionId: z.string().min(1).max(80).optional(),
  })
  .strict();
const entry = z
  .object({
    id,
    date,
    completedAt: z.string().datetime().optional(),
    name: z.string().min(1).max(100),
    score: z.number().finite().min(-33.34).max(100),
    notes: z.string().max(400),
  })
  .strict();
const pyq = entry
  .extend({
    subject: z.string().refine((s) => ["Mixed", ...groups].includes(s)),
    year: z.number().int().min(2024).max(2026),
    attempted: z.number().int().min(1).max(65),
    correct: z.number().int().min(0).max(65),
    total: z.number().int().min(1).max(100),
  })
  .refine((r) => r.correct <= r.attempted && Math.abs(r.score) <= r.total);
const topicBreakdownItem = z
  .object({
    topic: z.string().min(1).max(120),
    subject: z.enum(MOCK_SUBJECTS),
    attempted: z.number().int().min(0).max(500),
    correct: z.number().int().min(0).max(500),
    total: z.number().int().min(1).max(500),
    accuracy: z.number().finite().min(0).max(100),
    marks: z.number().finite().min(-200).max(500),
    maxMarks: z.number().finite().min(1).max(500),
  })
  .strict();
const mistakeReason = z.enum([
  "concept-gap",
  "calculation-error",
  "time-pressure",
  "misread",
]);
const mockStudioAttempt = z
  .object({
    id,
    date,
    completedAt: z.string().datetime().optional(),
    title: z.string().min(1).max(120),
    mode: z.enum(["custom", "full-blueprint", "revision"]),
    paperId: z.enum(["paper-a", "paper-b", "paper-c", "drill"]).optional(),
    paperVersion: z.string().min(1).max(20).optional(),
    attemptNumber: z.number().int().min(1).max(500).optional(),
    mistakeReasons: z.record(z.string().min(1).max(80), mistakeReason).optional(),
    subjectFilter: z.string().min(1).max(120),
    difficulty: z.enum(["easy", "medium", "adaptive"]),
    durationMinutes: z.number().int().min(1).max(300),
    timeSpentSeconds: z.number().int().min(0).max(18000),
    autoSubmitted: z.boolean(),
    completionStatus: z.enum(["completed", "auto-submitted"]).optional(),
    totalQuestions: z.number().int().min(1).max(200),
    attemptedCount: z.number().int().min(0).max(200),
    correctCount: z.number().int().min(0).max(200),
    rawMarks: z.number().finite().min(-200).max(200),
    maxMarks: z.number().finite().min(1).max(200),
    projectedScore: z.number().finite().min(-100).max(100),
    daMarks: z.number().finite().min(-200).max(200),
    daMaxMarks: z.number().finite().min(0).max(200),
    gaMarks: z.number().finite().min(-200).max(200),
    gaMaxMarks: z.number().finite().min(0).max(200),
    weakestTopic: z.string().nullable(),
    recommendedTopic: z.string().nullable(),
    topicBreakdown: z.array(topicBreakdownItem).max(100),
  })
  .strict();
const generatedDraft = z
  .object({
    id,
    createdAt: z.string().datetime(),
    subject: z.enum(MOCK_SUBJECTS),
    topic: z.string().min(1).max(120),
    type: z.enum(["MCQ", "MSQ", "NAT"]),
    difficulty: z.enum(["easy", "medium", "hard"]),
    marks: z.union([z.literal(1), z.literal(2)]),
    prompt: z.string().min(1).max(1000),
    options: z.array(z.string().min(1).max(300)).length(4).optional(),
    correctOption: z.number().int().min(0).max(3).optional(),
    correctOptions: z.array(z.number().int().min(0).max(3)).min(1).max(4).optional(),
    correctNumber: z.number().finite().optional(),
    tolerance: z.number().finite().min(0).max(1).optional(),
    explanation: z.string().min(1).max(1500),
    sourceNoteIds: z.array(z.string().min(1).max(80)).min(1).max(10),
    modelId: z.string().min(1).max(80),
    status: z.enum(["ai-draft", "approved"]),
    studentAnswer: z.string().max(300).optional(),
    isCorrect: z.boolean().optional(),
    feedback: z.enum(["useful", "error"]).optional(),
  })
  .strict();
const tutorReviewRecord = z
  .object({
    status: z.enum(["draft", "reviewed"]),
    reviewer: z.string().min(1).max(80),
    reviewedAt: z.string().date(),
  })
  .strict();
const banditOutcome = z
  .object({
    id,
    interventionId: interventionIdSchema.optional(),
    attributionStatus: z.enum(["linked", "unlinked", "legacy"]).optional(),
    timestamp: z.string().datetime(),
    followUpTimestamp: z.string().datetime().optional(),
    subject: z.string().min(1).max(120),
    topic: z.string().min(1).max(120),
    sourceQuestionId: z.string().min(1).max(80),
    mistakeReason: mistakeReason.optional(),
    actionChosen: z.enum([
      "worked-example",
      "easier-drill",
      "fresh-followup",
      "delayed-retry",
    ]),
    policyMode: z.literal("baseline-rule"),
    followUpQuestionId: z.string().min(1).max(80).optional(),
    followUpCorrect: z.boolean().nullable(),
    reward: z.number().min(0).max(1).nullable(),
  })
  .strict();
const experimentOutcome = z
  .object({
    id,
    experimentId: interventionIdSchema,
    interventionId: interventionIdSchema,
    seed: z.string().min(1).max(80),
    trialIndex: z.number().int().min(0),
    subject: z.string().min(1).max(120),
    topic: z.string().min(1).max(120),
    selectedActivity: z.enum([
      "worked-example",
      "easier-drill",
      "delayed-retry",
    ]),
    policyMode: z.literal("baseline-rule"),
    assignmentMode: z.literal("balanced-seeded"),
    attributionStatus: z.enum(["linked", "unlinked"]),
    baselineRecentAccuracy: z.number().min(0).max(100).nullable(),
    baselineAttemptCount: z.number().int().min(0),
    sourceQuestionId: z.string().min(1).max(80),
    followUpQuestionId: z.string().min(1).max(80),
    timestamp: z.string().datetime(),
    isFreshFollowUp: z.boolean(),
    followUpCorrect: z.boolean().nullable(),
    followUpTimestamp: z.string().datetime().optional(),
    responseTimeSeconds: z.number().min(0).nullable(),
  })
  .strict();
const hours = z.number().int().min(30).max(960).multipleOf(30);
const goal = z.number().int().min(1).max(100);
const unique = (items: { id: string }[]) =>
  new Set(items.map((x) => x.id)).size === items.length;
const schema = z
  .object({
    format: z.literal("gate-da-planner"),
    version: z.literal(1),
    plan: z
      .object({
        name: z.string().max(26),
        focus: z.number().int().min(-1).max(7),
        activeDays: z
          .array(z.number().int().min(0).max(6))
          .min(1)
          .max(7)
          .refine((a) => a.length === new Set(a).size),
        minutes: hours,
        weekend: hours.nullable(),
        goal,
        stretch: goal,
        exam: date.refine((d) => d.startsWith("2027-")),
        start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        buffer: z.number().int().min(0).max(30),
        questionGoal: z.number().int().min(0).max(9999),
        mockGoal: z.number().int().min(0).max(100),
        done: z.record(topic, z.boolean()),
        sessions: z.record(
          date,
          z
            .array(slot)
            .max(12)
            .refine((r) => total(r) <= 1440 && unique(r)),
        ),
        mocks: z.array(entry).refine(unique),
        pyqs: z.array(pyq).refine(unique),
        mockStudioAttempts: z.array(mockStudioAttempt).refine(unique).optional(),
        generatedQuestions: z.array(generatedDraft).refine(unique).optional(),
        tutorReviews: z.record(z.string().min(1).max(80), tutorReviewRecord).optional(),
        banditLogs: z.array(banditOutcome).refine(unique).optional(),
        experimentLogs: z.array(experimentOutcome).refine(unique).optional(),
      })
      .strict()
      .refine((p) => p.goal < p.stretch),
  })
  .strict();
export function serialize(plan: Plan) {
  return JSON.stringify({ format: "gate-da-planner", version: 1, plan });
}
export function parseBackup(text: string): Plan {
  if (text.length > 4000000) throw new Error("Backup exceeds 4 MB.");
  return schema.parse(JSON.parse(text)).plan;
}

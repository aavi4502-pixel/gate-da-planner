import {
  DRILL_BANK,
  FULL_PAPERS,
  type Difficulty,
  type DrillLevel,
  type MockQuestion,
  type PaperId,
} from "./mockQuestions.ts";

export const MOCK_STUDIO_VERSION = "GATE DA Mock Studio v1.1";

export interface MockBlueprint {
  ga1Mark: number;
  ga2Mark: number;
  da1Mark: number;
  da2Mark: number;
  gaQuestions: number;
  gaMarks: number;
  daQuestions: number;
  daMarks: number;
  totalQuestions: number;
  totalMarks: number;
  durationMinutes: number;
}

export const FULL_MOCK_BLUEPRINT: MockBlueprint = {
  ga1Mark: 5,
  ga2Mark: 5,
  da1Mark: 25,
  da2Mark: 30,
  gaQuestions: 10,
  gaMarks: 15,
  daQuestions: 55,
  daMarks: 85,
  totalQuestions: 65,
  totalMarks: 100,
  durationMinutes: 180,
};

export type MockMode = "custom" | "full-blueprint" | "revision";
export type DifficultySetting = Difficulty | "adaptive";
export type StageFilter = "all" | DrillLevel;
export type MistakeReason =
  | "concept-gap"
  | "calculation-error"
  | "time-pressure"
  | "misread";

export type UserAnswer =
  | { type: "MCQ"; option: number | null }
  | { type: "MSQ"; options: number[] }
  | { type: "NAT"; value: string };

export interface TopicBreakdownItem {
  topic: string;
  subject: string;
  attempted: number;
  correct: number;
  total: number;
  accuracy: number;
  marks: number;
  maxMarks: number;
}

export interface MockAttemptRecord {
  id: string;
  date: string;
  completedAt?: string;
  title: string;
  mode: MockMode;
  paperId?: PaperId | "drill";
  paperVersion?: string;
  attemptNumber?: number;
  mistakeReasons?: Record<string, MistakeReason>;
  subjectFilter: string;
  difficulty: DifficultySetting;
  durationMinutes: number;
  timeSpentSeconds: number;
  autoSubmitted: boolean;
  completionStatus?: "completed" | "auto-submitted";
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  rawMarks: number;
  maxMarks: number;
  projectedScore: number;
  daMarks: number;
  daMaxMarks: number;
  gaMarks: number;
  gaMaxMarks: number;
  weakestTopic: string | null;
  recommendedTopic: string | null;
  topicBreakdown: TopicBreakdownItem[];
}

export interface QuestionScoreResult {
  marks: number;
  exactMarks: number;
  isCorrect: boolean;
  isAttempted: boolean;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function isAnswered(answer: UserAnswer | undefined): boolean {
  if (!answer) return false;
  if (answer.type === "MCQ") return answer.option !== null;
  if (answer.type === "MSQ") return answer.options.length > 0;
  return answer.value.trim().length > 0;
}

export function scoreQuestion(
  q: MockQuestion,
  answer: UserAnswer | undefined,
): QuestionScoreResult {
  if (!isAnswered(answer)) {
    return { marks: 0, exactMarks: 0, isCorrect: false, isAttempted: false };
  }

  if (q.type === "MCQ" && answer?.type === "MCQ") {
    if (answer.option === q.correctOption) {
      return {
        marks: q.marks,
        exactMarks: q.marks,
        isCorrect: true,
        isAttempted: true,
      };
    }
    const exact = -(q.marks / 3);
    return {
      marks: round2(exact),
      exactMarks: exact,
      isCorrect: false,
      isAttempted: true,
    };
  }

  if (q.type === "MSQ" && answer?.type === "MSQ") {
    const expected = [...(q.correctOptions ?? [])].sort((a, b) => a - b);
    const actual = [...new Set(answer.options)].sort((a, b) => a - b);
    const exact =
      expected.length === actual.length &&
      expected.every((v, i) => v === actual[i]);
    const pts = exact ? q.marks : 0;
    return {
      marks: pts,
      exactMarks: pts,
      isCorrect: exact,
      isAttempted: true,
    };
  }

  if (q.type === "NAT" && answer?.type === "NAT") {
    const parsed = Number(answer.value.trim());
    if (!Number.isFinite(parsed) || q.correctNumber === undefined) {
      return { marks: 0, exactMarks: 0, isCorrect: false, isAttempted: true };
    }
    const tol = q.tolerance ?? 0.01;
    const isCorrect = Math.abs(parsed - q.correctNumber) <= tol;
    const pts = isCorrect ? q.marks : 0;
    return {
      marks: pts,
      exactMarks: pts,
      isCorrect,
      isAttempted: true,
    };
  }

  return { marks: 0, exactMarks: 0, isCorrect: false, isAttempted: false };
}

export function evaluateMockAttempt(
  questions: MockQuestion[],
  answers: Record<string, UserAnswer>,
  meta: {
    id: string;
    date: string;
    completedAt?: string;
    title: string;
    mode: MockMode;
    paperId?: PaperId | "drill";
    paperVersion?: string;
    attemptNumber?: number;
    mistakeReasons?: Record<string, MistakeReason>;
    subjectFilter: string;
    difficulty: DifficultySetting;
    durationMinutes: number;
    timeSpentSeconds: number;
    autoSubmitted: boolean;
    completionStatus?: "completed" | "auto-submitted";
  },
): MockAttemptRecord {
  let rawMarks = 0;
  let maxMarks = 0;
  let daMarks = 0;
  let daMaxMarks = 0;
  let gaMarks = 0;
  let gaMaxMarks = 0;
  let attemptedCount = 0;
  let correctCount = 0;

  const topicMap = new Map<
    string,
    {
      topic: string;
      subject: string;
      attempted: number;
      correct: number;
      total: number;
      marks: number;
      maxMarks: number;
    }
  >();

  for (const q of questions) {
    const res = scoreQuestion(q, answers[q.id]);
    rawMarks += res.exactMarks;
    maxMarks += q.marks;
    if (res.isAttempted) attemptedCount++;
    if (res.isCorrect) correctCount++;

    if (q.subject === "General Aptitude") {
      gaMarks += res.exactMarks;
      gaMaxMarks += q.marks;
    } else {
      daMarks += res.exactMarks;
      daMaxMarks += q.marks;
    }

    const existing = topicMap.get(q.topic) ?? {
      topic: q.topic,
      subject: q.subject,
      attempted: 0,
      correct: 0,
      total: 0,
      marks: 0,
      maxMarks: 0,
    };
    existing.total += 1;
    existing.maxMarks += q.marks;
    existing.marks += res.exactMarks;
    if (res.isAttempted) existing.attempted += 1;
    if (res.isCorrect) existing.correct += 1;
    topicMap.set(q.topic, existing);
  }

  const exactRawMarks = rawMarks;
  rawMarks = round2(rawMarks);
  daMarks = round2(daMarks);
  gaMarks = round2(gaMarks);

  const projectedScore =
    maxMarks > 0 ? round2((exactRawMarks / maxMarks) * 100) : 0;

  const topicBreakdown: TopicBreakdownItem[] = Array.from(topicMap.values())
    .map((t) => ({
      ...t,
      marks: round2(t.marks),
      accuracy:
        t.attempted > 0
          ? Math.round((t.correct / t.attempted) * 100)
          : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || a.marks - b.marks);

  const weakest = topicBreakdown.length > 0 ? topicBreakdown[0].topic : null;

  return {
    ...meta,
    completedAt: meta.completedAt ?? new Date().toISOString(),
    completionStatus:
      meta.completionStatus ??
      (meta.autoSubmitted ? "auto-submitted" : "completed"),
    totalQuestions: questions.length,
    attemptedCount,
    correctCount,
    rawMarks,
    maxMarks,
    projectedScore,
    daMarks,
    daMaxMarks,
    gaMarks,
    gaMaxMarks,
    weakestTopic: weakest,
    recommendedTopic: weakest,
    topicBreakdown,
  };
}

function takeUnique(
  candidates: MockQuestion[],
  count: number,
  seen: Set<string>,
): MockQuestion[] {
  const picked: MockQuestion[] = [];
  for (const q of candidates) {
    if (picked.length >= count) break;
    if (!seen.has(q.id)) {
      seen.add(q.id);
      picked.push(q);
    }
  }
  return picked;
}

const STAGE_ORDER: Record<DrillLevel, number> = {
  beginner: 0,
  worked: 1,
  followup: 2,
};

function filterDrillPool(options: {
  subject: string;
  topic?: string;
  difficulty: DifficultySetting;
  stage?: StageFilter;
}): MockQuestion[] {
  let pool = [...DRILL_BANK];
  if (options.subject !== "Mixed") {
    pool = pool.filter((q) => q.subject === options.subject);
  }
  if (options.topic && options.topic !== "All") {
    pool = pool.filter((q) => q.topic === options.topic);
  }
  if (options.difficulty !== "adaptive") {
    pool = pool.filter((q) => q.difficulty === options.difficulty);
  }
  if (options.stage && options.stage !== "all") {
    pool = pool.filter((q) => q.drillLevel === options.stage);
  } else {
    pool.sort(
      (a, b) =>
        STAGE_ORDER[a.drillLevel ?? "followup"] -
        STAGE_ORDER[b.drillLevel ?? "followup"],
    );
  }
  return pool;
}

export function countAvailableDrillQuestions(options: {
  subject: string;
  topic?: string;
  difficulty: DifficultySetting;
  stage?: StageFilter;
}): number {
  return filterDrillPool(options).length;
}

export function selectFreshDrillQuestion(options: {
  topic?: string;
  subject?: string;
  excludeIds?: Set<string>;
}): MockQuestion | null {
  const excluded = options.excludeIds ?? new Set<string>();
  const byTopic = DRILL_BANK.find(
    (q) => q.topic === options.topic && !excluded.has(q.id),
  );
  if (byTopic) return byTopic;
  const bySubject = DRILL_BANK.find(
    (q) => q.subject === options.subject && !excluded.has(q.id),
  );
  if (bySubject) return bySubject;
  return DRILL_BANK.find((q) => !excluded.has(q.id)) ?? DRILL_BANK[0] ?? null;
}

export function selectQuestions(options: {
  subject: string;
  topic?: string;
  difficulty: DifficultySetting;
  stage?: StageFilter;
  count: number;
  mode: MockMode;
  paperId?: PaperId;
  weakestTopic?: string | null;
  blueprint?: MockBlueprint;
}): MockQuestion[] {
  const seen = new Set<string>();

  if (options.mode === "full-blueprint") {
    const bp = options.blueprint ?? FULL_MOCK_BLUEPRINT;
    const paper = FULL_PAPERS[options.paperId ?? "paper-a"];
    const source = paper.questions;
    const gaPool = source.filter((q) => q.subject === "General Aptitude");
    const daPool = source.filter((q) => q.subject !== "General Aptitude");

    const ga1 = takeUnique(
      gaPool.filter((q) => q.marks === 1),
      bp.ga1Mark,
      seen,
    );
    const ga2 = takeUnique(
      gaPool.filter((q) => q.marks === 2),
      bp.ga2Mark,
      seen,
    );
    const gaRest = takeUnique(
      gaPool,
      Math.max(0, bp.gaQuestions - ga1.length - ga2.length),
      seen,
    );

    const da1 = takeUnique(
      daPool.filter((q) => q.marks === 1),
      bp.da1Mark,
      seen,
    );
    const da2 = takeUnique(
      daPool.filter((q) => q.marks === 2),
      bp.da2Mark,
      seen,
    );
    const daRest = takeUnique(
      daPool,
      Math.max(0, bp.daQuestions - da1.length - da2.length),
      seen,
    );

    return [...ga1, ...ga2, ...gaRest, ...da1, ...da2, ...daRest];
  }

  // Ordinary practice and weak-topic revision draw strictly from DRILL_BANK
  // so unseen full-paper questions (Papers A, B, C) are preserved.
  let pool: MockQuestion[];

  if (options.mode === "revision" && options.weakestTopic) {
    pool = [...DRILL_BANK];
    const weak = pool.filter((q) => q.topic === options.weakestTopic);
    const others = pool.filter((q) => q.topic !== options.weakestTopic);
    pool = [...weak, ...others];
  } else {
    pool = filterDrillPool({
      subject: options.subject,
      topic: options.topic,
      difficulty: options.difficulty,
      stage: options.stage,
    });
  }

  return takeUnique(pool, Math.min(options.count, pool.length), seen);
}

export function tickTimer(remainingSeconds: number): {
  remainingSeconds: number;
  isLowTime: boolean;
  shouldAutoSubmit: boolean;
} {
  const next = Math.max(0, remainingSeconds - 1);
  return {
    remainingSeconds: next,
    isLowTime: next > 0 && next < 60,
    shouldAutoSubmit: next === 0,
  };
}

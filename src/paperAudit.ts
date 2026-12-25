import {
  PAPER_A_QUESTIONS,
  PAPER_B_QUESTIONS,
  PAPER_C_QUESTIONS,
} from "./mockQuestions.ts";
import { type PaperId } from "./questionTypes.ts";

export type PaperReviewStatus = "unverified-practice" | "reviewed" | "flagged";

export interface PaperQuestionAudit {
  id: string;
  paperId: PaperId;
  status: PaperReviewStatus;
  humanSignOff: boolean;
  evidence: string;
  reviewedBy: string;
  reviewedAt: string;
  issue?: string;
  proposedCorrection?: string;
}

const RESOLVED_ITEMS: Record<string, string> = {
  "pa-da-44": "Tightened NAT tolerance from 1 to 0.01 so only 11 is accepted.",
  "pb-ga-9": "Stated non-empty sets assumption explicitly in prompt and explanation.",
};

function buildPaperAudit(
  questions: typeof PAPER_A_QUESTIONS,
  paperId: PaperId,
): PaperQuestionAudit[] {
  return questions.map((q) => ({
    id: q.id,
    paperId,
    status: "unverified-practice",
    humanSignOff: false,
    evidence:
      "In-repo structural, blueprint, tolerance, and key check passed; independent external subject-matter sign-off pending.",
    reviewedBy: "Antigravity In-Repo Audit",
    reviewedAt: "2026-12-26",
    ...(RESOLVED_ITEMS[q.id] ? { proposedCorrection: RESOLVED_ITEMS[q.id] } : {}),
  }));
}

export const PAPER_AUDIT_RECORDS: PaperQuestionAudit[] = [
  ...buildPaperAudit(PAPER_A_QUESTIONS, "paper-a"),
  ...buildPaperAudit(PAPER_B_QUESTIONS, "paper-b"),
  ...buildPaperAudit(PAPER_C_QUESTIONS, "paper-c"),
];

import { type MockQuestion } from "./questionTypes.ts";
import { TUTOR_NOTES, type ReviewStatus, type TutorNote } from "./tutorNotes.ts";

export interface RetrievedNote {
  note: TutorNote;
  score: number;
}

export interface RetrievalResult {
  refused: boolean;
  reason?: string;
  notes: RetrievedNote[];
}

export function retrieveTutorNotes(
  question: MockQuestion,
  notesPool: TutorNote[] = TUTOR_NOTES,
  reviewOverrides?: Record<string, ReviewStatus>,
): RetrievalResult {
  // Strictly exclude Papers A, B, C so unseen full-paper questions stay unseen.
  if (
    question.paperId ||
    question.id.startsWith("pa-") ||
    question.id.startsWith("pb-") ||
    question.id.startsWith("pc-")
  ) {
    return {
      refused: true,
      reason:
        "Full-paper questions (Papers A/B/C) are excluded from tutor retrieval to keep future mock questions unseen.",
      notes: [],
    };
  }

  const promptWords = new Set(
    question.prompt
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );

  const scored: RetrievedNote[] = [];
  for (const note of notesPool) {
    const status = reviewOverrides?.[note.id] ?? note.reviewStatus;
    if (status === "draft") continue;
    let score = 0;
    if (note.drillQuestionId === question.id) score += 100;
    if (note.topic.toLowerCase() === question.topic.toLowerCase()) score += 20;
    if (note.subject === question.subject) score += 5;

    for (const tag of note.conceptTags) {
      const parts = tag.toLowerCase().split(/\s+/);
      if (parts.some((p) => promptWords.has(p))) {
        score += 4;
      }
    }

    if (score >= 20) {
      scored.push({ note, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    refused: false,
    notes: scored.slice(0, 3),
  };
}

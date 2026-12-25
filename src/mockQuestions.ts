export {
  MOCK_SUBJECTS,
  type Difficulty,
  type DrillLevel,
  type MockQuestion,
  type MockSubject,
  type PaperId,
  type QuestionType,
} from "./questionTypes.ts";
import { PAPER_A_QUESTIONS } from "./paperQuestionsA.ts";
import { PAPER_B_QUESTIONS } from "./paperQuestionsB.ts";
import { PAPER_C_QUESTIONS } from "./paperQuestionsC.ts";
import { DRILL_BANK } from "./drillQuestions.ts";
import { type MockQuestion, type PaperId } from "./questionTypes.ts";

export { PAPER_A_QUESTIONS, PAPER_B_QUESTIONS, PAPER_C_QUESTIONS, DRILL_BANK };

export const FULL_PAPERS: Record<
  PaperId,
  { id: PaperId; label: string; version: string; questions: MockQuestion[] }
> = {
  "paper-a": {
    id: "paper-a",
    label: "Paper A (Full 65Q)",
    version: "v1",
    questions: PAPER_A_QUESTIONS,
  },
  "paper-b": {
    id: "paper-b",
    label: "Paper B (Full 65Q)",
    version: "v1",
    questions: PAPER_B_QUESTIONS,
  },
  "paper-c": {
    id: "paper-c",
    label: "Paper C (Full 65Q)",
    version: "v1",
    questions: PAPER_C_QUESTIONS,
  },
};

export const QUESTION_BANK: MockQuestion[] = [
  ...PAPER_A_QUESTIONS,
  ...PAPER_B_QUESTIONS,
  ...PAPER_C_QUESTIONS,
];

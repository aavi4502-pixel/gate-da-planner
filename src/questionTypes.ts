export type QuestionType = "MCQ" | "MSQ" | "NAT";
export type Difficulty = "easy" | "medium";
export type PaperId = "paper-a" | "paper-b" | "paper-c";
export type DrillLevel = "beginner" | "worked" | "followup";

export const MOCK_SUBJECTS = [
  "Probability and Statistics",
  "Linear Algebra",
  "Calculus and Optimization",
  "Programming and Data Structures",
  "Algorithms",
  "Database Management and Warehousing",
  "Machine Learning",
  "Artificial Intelligence",
  "General Aptitude",
] as const;

export type MockSubject = (typeof MOCK_SUBJECTS)[number];

export interface MockQuestion {
  id: string;
  paperId?: PaperId;
  drillLevel?: DrillLevel;
  workedExample?: string;
  needsSubjectReview?: boolean;
  subject: MockSubject;
  topic: string;
  type: QuestionType;
  difficulty: Difficulty;
  marks: 1 | 2;
  prompt: string;
  options?: string[];
  correctOption?: number;
  correctOptions?: number[];
  correctNumber?: number;
  tolerance?: number;
  explanation: string;
}

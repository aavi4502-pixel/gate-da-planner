import { type MockQuestion } from "./questionTypes.ts";
import { type QuestionScoreResult, type UserAnswer } from "./mockStudio.ts";
import { type ReviewStatus, type TutorNote } from "./tutorNotes.ts";
import { retrieveTutorNotes } from "./tutorRetriever.ts";

export interface TutorExplanation {
  mode: "model" | "worked-solution" | "refused";
  label: string;
  headline: string;
  possibleMistake: string | null;
  explanation: string;
  citations: {
    id: string;
    title: string;
    sourceRef: string;
    reviewStatus: ReviewStatus;
  }[];
  modelTested: boolean;
  endpointUnavailable: boolean;
}

function formatAnswer(q: MockQuestion, ans: UserAnswer | undefined): string {
  if (!ans) return "Unanswered";
  if (ans.type === "MCQ") {
    return ans.option !== null && q.options?.[ans.option]
      ? q.options[ans.option]
      : "Unanswered";
  }
  if (ans.type === "MSQ") {
    return ans.options.length > 0
      ? ans.options.map((i) => q.options?.[i] ?? `#${i}`).join(", ")
      : "Unanswered";
  }
  return ans.value.trim() ? ans.value.trim() : "Unanswered";
}

function formatVerifiedResult(q: MockQuestion): string {
  if (q.type === "NAT" && q.correctNumber !== undefined) {
    const tol = q.tolerance ?? 0.01;
    return `${q.correctNumber} (allowed tolerance: ±${tol})`;
  }
  if (q.type === "MCQ" && q.correctOption !== undefined) {
    return q.options?.[q.correctOption] ?? `Option ${q.correctOption + 1}`;
  }
  if (q.type === "MSQ" && q.correctOptions) {
    return q.correctOptions
      .map((i) => q.options?.[i] ?? `Option ${i + 1}`)
      .join(", ");
  }
  return "See worked solution";
}

function inferPossibleMistake(
  q: MockQuestion,
  ans: UserAnswer | undefined,
): string | null {
  if (!ans) return null;
  if (ans.type === "NAT") {
    const val = Number(ans.value.trim());
    if (Number.isFinite(val)) {
      if (q.id === "drill-ps-1" && Math.abs(val - 0.6) <= 0.02) {
        return "One possible mistake is dividing red by blue (3/5 = 0.6) instead of dividing red by total marbles (3/8 = 0.375).";
      }
      if (q.id === "drill-ps-2") {
        if (Math.abs(val - 0.6) <= 0.02) {
          return "One possible mistake is using P(B|A) = 0.6 directly instead of reversing the conditional with Bayes' theorem P(A|B) = P(B|A)P(A) / P(B).";
        }
        if (Math.abs(val - 0.18) <= 0.02) {
          return "One possible mistake is stopping at the joint probability P(A ∩ B) = 0.18 without dividing by P(B) = 0.32.";
        }
      }
      if (q.id === "drill-ps-4" && Math.abs(val - 1.0) <= 0.02) {
        return "One possible mistake is taking the unweighted average (0 + 2)/2 = 1.0 instead of weighting by the PMF probabilities.";
      }
      if (q.id === "drill-ps-5" && Math.abs(val - 3.75) <= 0.02) {
        return "One possible mistake is computing the variance np(1 - p) = 3.75 instead of the mean np = 5.";
      }
      if (q.id === "drill-ps-6" && Math.abs(val - 8) <= 0.02) {
        return "One possible mistake is adding Var(X) + Var(Y) = 8 and omitting the 2·Cov(X, Y) = -2 term.";
      }
      if (q.id === "drill-la-1" && Math.abs(val - 8) <= 0.02) {
        return "One possible mistake is summing the anti-diagonal (7 + 1 = 8) instead of the main diagonal (3 + 9 = 12).";
      }
      if (q.id === "drill-la-2") {
        if (Math.abs(val - 16) <= 0.02) {
          return "One possible mistake is adding ad + bc (12 + 4 = 16) instead of subtracting ad - bc (12 - 4 = 8).";
        }
        if (Math.abs(val - -8) <= 0.02) {
          return "One possible mistake is reversing the subtraction order to bc - ad = -8 instead of ad - bc = 8.";
        }
      }
      if (q.id === "drill-la-3" && Math.abs(val - 512) <= 0.02) {
        return "One possible mistake is dropping the negative sign when cubing det(A) = -8: (-8)³ = -512, not +512.";
      }
      if (q.id === "drill-la-4" && Math.abs(val - 1) <= 0.02) {
        return "One possible mistake is subtracting nullity from rows (3 - 2 = 1) instead of columns (5 - 2 = 3).";
      }
    }
  }
  if (q.id === "drill-la-5" && ans.type === "MCQ" && ans.option === 0) {
    return "One possible mistake is projecting onto the x-axis (5, 0) instead of the y-axis (0, 2).";
  }

  return "One possible mistake is a slip in applying the steps below; compare your intermediate values with the worked steps.";
}

export async function explainMistake(options: {
  question: MockQuestion;
  userAnswer: UserAnswer | undefined;
  scoreResult: QuestionScoreResult;
  notesPool?: TutorNote[];
  reviewOverrides?: Record<string, ReviewStatus>;
  endpointUrl?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<TutorExplanation> {
  const { question, userAnswer, scoreResult, notesPool, reviewOverrides } =
    options;
  const retrieval = retrieveTutorNotes(question, notesPool);

  if (retrieval.refused) {
    return {
      mode: "refused",
      label: "Excluded (Full Paper)",
      headline: "Tutor disabled for unseen full-paper questions",
      possibleMistake: null,
      explanation: retrieval.reason ?? "Excluded from tutor retrieval.",
      citations: [],
      modelTested: false,
      endpointUnavailable: false,
    };
  }

  const notes = retrieval.notes.map((r) => ({
    ...r.note,
    reviewStatus: reviewOverrides?.[r.note.id] ?? r.note.reviewStatus,
  }));

  if (notes.length === 0) {
    return {
      mode: "worked-solution",
      label: "Worked solution",
      headline: "Insufficient source material — showing verified solution",
      possibleMistake: null,
      explanation: question.explanation,
      citations: [],
      modelTested: false,
      endpointUnavailable: false,
    };
  }

  const primary = notes[0];
  const citations = notes.map((n) => ({
    id: n.id,
    title: n.title,
    sourceRef: n.sourceRef,
    reviewStatus: n.reviewStatus,
  }));

  const endpoint = options.endpointUrl?.trim();
  if (endpoint) {
    try {
      const doFetch = options.fetchImpl ?? fetch;
      const res = await doFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: question.prompt,
          submittedAnswer: formatAnswer(question, userAnswer),
          verifiedKey:
            question.correctNumber ??
            question.correctOption ??
            question.correctOptions,
          retrievedPassages: notes.map((n) => ({
            id: n.id,
            title: n.title,
            conceptNote: n.conceptNote,
            workedSolution: n.workedSolution,
          })),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        explanation?: string;
        possibleMistake?: string | null;
      };
      if (data.explanation) {
        return {
          mode: "model",
          label: "AI Tutor",
          headline: `Explanation based on ${primary.title}`,
          possibleMistake: data.possibleMistake ?? null,
          explanation: data.explanation,
          citations,
          modelTested: true,
          endpointUnavailable: false,
        };
      }
    } catch {
      // Fall through to offline worked solution with endpointUnavailable flag
      return {
        mode: "worked-solution",
        label: "Worked solution",
        headline:
          "Tutor endpoint unavailable — showing offline worked solution",
        possibleMistake: inferPossibleMistake(question, userAnswer),
        explanation: `${primary.conceptNote} ${primary.workedSolution}`,
        citations,
        modelTested: false,
        endpointUnavailable: true,
      };
    }
  }

  if (!scoreResult.isAttempted) {
    return {
      mode: "worked-solution",
      label: "Worked solution",
      headline: "You skipped this question — here is the first step",
      possibleMistake: null,
      explanation: [
        `First step: ${primary.firstStepHint}`,
        `Concept: ${primary.conceptNote}`,
        `Reviewed source: ${primary.title} (${primary.sourceMeta.title}, ${primary.sourceMeta.section})`,
      ].join("\n\n"),
      citations,
      modelTested: false,
      endpointUnavailable: false,
    };
  }

  const inferred = !scoreResult.isCorrect
    ? inferPossibleMistake(question, userAnswer)
    : null;

  return {
    mode: "worked-solution",
    label: "Worked solution",
    headline: scoreResult.isCorrect
      ? `Correct! Method summary (${primary.title})`
      : `Step-by-step method (${primary.title})`,
    possibleMistake: inferred,
    explanation: [
      `Concept: ${primary.conceptNote}`,
      `Steps: ${primary.workedSolution}`,
      `Correct answer: ${formatVerifiedResult(question)}`,
      `Common mistakes: ${primary.commonMistakes}`,
      `Reviewed source: ${primary.title} (${primary.sourceMeta.title}, ${primary.sourceMeta.section})`,
    ].join("\n\n"),
    citations,
    modelTested: false,
    endpointUnavailable: false,
  };
}

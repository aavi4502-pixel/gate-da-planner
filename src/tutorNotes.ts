import { type MockSubject } from "./questionTypes.ts";
import { ADDITIONAL_TUTOR_NOTES } from "./tutorNotesAdditional.ts";

export type ReviewStatus = "draft" | "reviewed";

export interface TutorReviewRecord {
  status: ReviewStatus;
  reviewer: string;
  reviewedAt: string;
}

export interface TutorSourceMeta {
  title: string;
  editionOrVersion: string;
  url: string;
  section: string;
  checkedAt: string;
}

export interface TutorNote {
  id: string;
  drillQuestionId: string;
  subject: MockSubject;
  topic: string;
  conceptTags: string[];
  title: string;
  conceptNote: string;
  firstStepHint: string;
  workedSolution: string;
  commonMistakes: string;
  assumptions: string;
  sourceRef: string;
  sourceMeta: TutorSourceMeta;
  reviewStatus: ReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewReason?: string;
}

export const TUTOR_NOTES: TutorNote[] = [
  ...ADDITIONAL_TUTOR_NOTES,
  {
    id: "note-ps-1",
    drillQuestionId: "drill-ps-1",
    subject: "Probability and Statistics",
    topic: "Probability fundamentals",
    conceptTags: ["sample space", "classical probability", "equally likely"],
    title: "Classical Probability from Equally Likely Outcomes",
    conceptNote:
      "When all outcomes in a finite sample space are equally likely, the probability of event E is |E| / |S|.",
    firstStepHint:
      "Count the total number of marbles in the bag (red + blue) to find the denominator |S|.",
    workedSolution:
      "Total marbles = 3 + 5 = 8. Favorable red marbles = 3. P(Red) = 3/8 = 0.375.",
    commonMistakes:
      "Dividing red by blue (3/5 = 0.6) instead of red by total marbles (3/8 = 0.375).",
    assumptions: "Each marble has an equal chance of being drawn.",
    sourceRef: "GATE DA Syllabus: Probability & Statistics — Probability axioms",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Probability and Statistics — Probability axioms",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Math, assumptions, key, and syllabus reference verified.",
  },
  {
    id: "note-ps-2",
    drillQuestionId: "drill-ps-2",
    subject: "Probability and Statistics",
    topic: "Bayes' theorem",
    conceptTags: ["bayes", "conditional probability", "posterior", "reversed conditional"],
    title: "Bayes' Theorem & Avoiding Reversed Conditionals",
    conceptNote:
      "Bayes' theorem relates P(A|B) to P(B|A): P(A|B) = [P(B|A)P(A)] / P(B), where P(B) = P(B|A)P(A) + P(B|¬A)P(¬A). Do not confuse P(B|A) with P(A|B).",
    firstStepHint:
      "Compute the total probability P(B) = P(B|A)P(A) + P(B|¬A)P(¬A) using P(¬A) = 1 - P(A).",
    workedSolution:
      "P(¬A) = 0.7. Numerator = P(B|A)P(A) = 0.6 × 0.3 = 0.18. Denominator P(B) = 0.18 + (0.2 × 0.7) = 0.18 + 0.14 = 0.32. Thus P(A|B) = 0.18 / 0.32 = 0.5625 ≈ 0.56.",
    commonMistakes:
      "Confusing P(B|A) = 0.6 with P(A|B), or stopping at the joint probability P(A ∩ B) = 0.18 without dividing by P(B) = 0.32.",
    assumptions: "A and ¬A partition the sample space and P(B) > 0.",
    sourceRef: "OpenStax, Principles of Data Science — Ch. 3: Probability Theory (Bayes' Theorem)",
    sourceMeta: {
      title: "OpenStax Principles of Data Science",
      editionOrVersion: "1st Edition (Web)",
      url: "https://openstax.org/books/principles-of-data-science/pages/3-introduction",
      section: "Chapter 3: Probability Theory (Conditional Probability & Bayes' Theorem)",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated 0.18/0.32 = 0.5625 (0.56); verified OpenStax Ch. 3 coverage.",
  },
  {
    id: "note-ps-3",
    drillQuestionId: "drill-ps-3",
    subject: "Probability and Statistics",
    topic: "Bayes' theorem",
    conceptTags: ["bayes", "partition", "posterior", "conditional probability"],
    title: "Posterior Probability Across Factory Partitions",
    conceptNote:
      "When an outcome (defective item) can arise from multiple mutually exclusive sources (M1, M2), weight each source's conditional rate by its prior share.",
    firstStepHint:
      "Find the joint probability of each factory producing a defective item: P(M1)P(D|M1) and P(M2)P(D|M2).",
    workedSolution:
      "P(M1 ∩ D) = 0.4 × 0.02 = 0.008. P(M2 ∩ D) = 0.6 × 0.01 = 0.006. P(D) = 0.014. P(M1|D) = 0.008 / 0.014 = 4/7 ≈ 0.571.",
    commonMistakes:
      "Averaging 2% and 1% equally without weighting by each factory's production share (40% vs 60%).",
    assumptions: "Every item comes from either M1 or M2.",
    sourceRef: "GATE DA Syllabus: Probability & Statistics — Bayes' theorem",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Probability and Statistics — Bayes' theorem",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Math, assumptions, key, and syllabus reference verified.",
  },
  {
    id: "note-ps-4",
    drillQuestionId: "drill-ps-4",
    subject: "Probability and Statistics",
    topic: "Random variables & PMFs",
    conceptTags: ["expectation", "pmf", "discrete random variable"],
    title: "Expected Value of a Discrete Random Variable",
    conceptNote:
      "The expected value E[X] is the probability-weighted sum ∑ x · P(X = x) over all support values.",
    firstStepHint:
      "Multiply each value of X by its corresponding probability and prepare to sum them.",
    workedSolution: "E[X] = 0 × 0.25 + 2 × 0.75 = 1.5.",
    commonMistakes:
      "Taking the unweighted average (0 + 2)/2 = 1.0 instead of weighting each value by its probability.",
    assumptions: "PMF probabilities sum to 1.",
    sourceRef: "GATE DA Syllabus: Probability & Statistics — Random variables",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Probability and Statistics — Random variables",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Math, assumptions, key, and syllabus reference verified.",
  },
  {
    id: "note-ps-5",
    drillQuestionId: "drill-ps-5",
    subject: "Probability and Statistics",
    topic: "Discrete distributions",
    conceptTags: ["binomial", "expectation", "mean"],
    title: "Mean of a Binomial Distribution",
    conceptNote:
      "A Binomial(n, p) variable is the sum of n independent Bernoulli(p) trials, so its mean is np.",
    firstStepHint: "Identify n (number of trials) and p (success probability).",
    workedSolution: "E[X] = n × p = 20 × 0.25 = 5.",
    commonMistakes:
      "Computing variance np(1 - p) = 3.75 instead of the mean np = 5.",
    assumptions: "Trials are independent with constant success probability p.",
    sourceRef: "GATE DA Syllabus: Probability & Statistics — Discrete distributions",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Probability and Statistics — Discrete distributions",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Math, assumptions, key, and syllabus reference verified.",
  },
  {
    id: "note-ps-6",
    drillQuestionId: "drill-ps-6",
    subject: "Probability and Statistics",
    topic: "Covariance & correlation",
    conceptTags: ["variance", "covariance", "sum of random variables"],
    title: "Variance of a Sum with Covariance",
    conceptNote:
      "For any two random variables with finite variance, Var(X + Y) = Var(X) + Var(Y) + 2·Cov(X, Y). Do not drop the factor of 2 or the sign of Cov(X, Y).",
    firstStepHint:
      "Write out Var(X + Y) = Var(X) + Var(Y) + 2·Cov(X, Y) before substituting.",
    workedSolution: "Var(X + Y) = 3 + 5 + 2(-1) = 8 - 2 = 6.",
    commonMistakes:
      "Adding Var(X) + Var(Y) = 8 while ignoring 2·Cov(X, Y), or omitting the factor of 2.",
    assumptions: "X and Y have finite second moments.",
    sourceRef: "GATE DA Syllabus: Probability & Statistics — Covariance",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Probability and Statistics — Covariance",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Math, assumptions, key, and syllabus reference verified.",
  },
  {
    id: "note-la-1",
    drillQuestionId: "drill-la-1",
    subject: "Linear Algebra",
    topic: "Vectors & matrices",
    conceptTags: ["trace", "diagonal", "matrix"],
    title: "Trace of a Square Matrix",
    conceptNote:
      "The trace of a square matrix is the sum of its main diagonal entries (top-left to bottom-right).",
    firstStepHint: "Identify the main diagonal entries a₁₁ and a₂₂.",
    workedSolution: "Diagonal entries are 3 and 9. Trace = 3 + 9 = 12.",
    commonMistakes:
      "Summing the anti-diagonal (7 + 1 = 8) or all four entries (20) instead of the main diagonal.",
    assumptions: "Matrix is square (2×2).",
    sourceRef: "MIT OCW 18.06 Linear Algebra (Spring 2010) — Matrix Trace & Eigenvalues",
    sourceMeta: {
      title: "MIT OCW 18.06 Linear Algebra",
      editionOrVersion: "Spring 2010",
      url: "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/",
      section: "Unit III: Matrix Trace & Eigenvalues",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated trace 3 + 9 = 12; verified MIT OCW 18.06 source.",
  },
  {
    id: "note-la-2",
    drillQuestionId: "drill-la-2",
    subject: "Linear Algebra",
    topic: "Determinants",
    conceptTags: ["determinant", "2x2 matrix", "ad-bc"],
    title: "Determinant of a 2×2 Matrix",
    conceptNote:
      "For [[a, b], [c, d]], the determinant is ad - bc. Be careful not to add ad + bc or swap the diagonals.",
    firstStepHint:
      "Multiply the main diagonal (6 × 2) and the anti-diagonal (1 × 4).",
    workedSolution: "det = (6 × 2) - (1 × 4) = 12 - 4 = 8.",
    commonMistakes:
      "Adding ad + bc (12 + 4 = 16) instead of subtracting ad - bc, or reversing the subtraction order (-8).",
    assumptions: "Standard 2×2 real matrix determinant.",
    sourceRef: "MIT OCW 18.06 Linear Algebra (Spring 2010) — Lectures 18–19: Determinants",
    sourceMeta: {
      title: "MIT OCW 18.06 Linear Algebra",
      editionOrVersion: "Spring 2010",
      url: "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/",
      section: "Lectures 18–19: Properties of Determinants & Determinant Formulas",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated det = 6*2 - 1*4 = 8; verified MIT OCW 18.06 Lectures 18–19.",
  },
  {
    id: "note-la-3",
    drillQuestionId: "drill-la-3",
    subject: "Linear Algebra",
    topic: "Eigenvalues & eigenvectors",
    conceptTags: ["eigenvalues", "determinant", "matrix powers"],
    title: "Determinant of Matrix Powers via Eigenvalues",
    conceptNote:
      "The determinant of A equals the product of its eigenvalues, and det(Aᵏ) = (det(A))ᵏ.",
    firstStepHint:
      "First compute det(A) by multiplying the eigenvalues λ₁ × λ₂.",
    workedSolution:
      "det(A) = 4 × (-2) = -8. Therefore det(A³) = (-8)³ = -512.",
    commonMistakes:
      "Summing eigenvalues instead of multiplying them, or dropping the negative sign when cubing (-8)³.",
    assumptions: "2×2 matrix has 2 eigenvalues counted with algebraic multiplicity.",
    sourceRef: "MIT OCW 18.06 Linear Algebra (Spring 2010) — Lectures 21–22: Eigenvalues & Powers of A",
    sourceMeta: {
      title: "MIT OCW 18.06 Linear Algebra",
      editionOrVersion: "Spring 2010",
      url: "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/",
      section: "Lectures 21–22: Eigenvalues and Powers of A",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated det(A) = -8, det(A^3) = -512; verified MIT OCW 18.06 Lectures 21–22.",
  },
  {
    id: "note-la-4",
    drillQuestionId: "drill-la-4",
    subject: "Linear Algebra",
    topic: "Rank & nullspace",
    conceptTags: ["rank", "nullity", "rank-nullity theorem"],
    title: "Rank-Nullity Theorem",
    conceptNote:
      "For an m×n matrix A, rank(A) + nullity(A) = n (the number of columns, not rows).",
    firstStepHint:
      "Identify the number of columns n = 5 in the 3×5 matrix.",
    workedSolution: "rank(A) = n - nullity(A) = 5 - 2 = 3.",
    commonMistakes:
      "Using the number of rows (m = 3) instead of the number of columns (n = 5) in rank + nullity = n.",
    assumptions: "Linear map from ℝ⁵ to ℝ³.",
    sourceRef: "GATE DA Syllabus: Linear Algebra — Rank & nullspace",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Linear Algebra — Rank & nullspace",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Math, assumptions, key, and syllabus reference verified.",
  },
  {
    id: "note-la-5",
    drillQuestionId: "drill-la-5",
    subject: "Linear Algebra",
    topic: "Projections",
    conceptTags: ["orthogonal projection", "basis vector", "subspace"],
    title: "Orthogonal Projection onto a Coordinate Axis",
    conceptNote:
      "Projecting a vector v = (x, y) orthogonally onto the y-axis zeroes out the x-component and keeps the y-component.",
    firstStepHint:
      "Write the unit direction vector of the y-axis: u = (0, 1).",
    workedSolution: "proj_u(v) = (v · u)u = ((5)(0) + (2)(1))(0, 1) = (0, 2).",
    commonMistakes:
      "Projecting onto the x-axis (5, 0) instead of the y-axis (0, 2), or swapping the coordinates.",
    assumptions: "Standard Euclidean inner product in ℝ².",
    sourceRef: "MIT OCW 18.06 Linear Algebra (Spring 2010) — Lecture 15: Projections onto Subspaces",
    sourceMeta: {
      title: "MIT OCW 18.06 Linear Algebra",
      editionOrVersion: "Spring 2010",
      url: "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/",
      section: "Lecture 15: Projections onto Subspaces",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated proj_u(v) = (0, 2); verified MIT OCW 18.06 Lecture 15.",
  },
  // Calculus and Optimization (4 notes)
  {
    id: "note-co-1",
    drillQuestionId: "drill-co-1",
    subject: "Calculus and Optimization",
    topic: "Derivatives",
    conceptTags: ["derivative", "power rule", "polynomial"],
    title: "Derivative of a Polynomial via Power Rule",
    conceptNote:
      "By the power rule, the derivative of a·xⁿ is a·n·xⁿ⁻¹. Differentiate each term separately and then substitute x = 1.",
    firstStepHint:
      "Apply the power rule to 5x³ and -2x separately to write f'(x).",
    workedSolution: "f'(x) = 15x² - 2. At x = 1, f'(1) = 15(1)² - 2 = 13.",
    commonMistakes:
      "Forgetting to multiply by the exponent (getting 5x² - 2 = 3) or forgetting to subtract 1 from the exponent.",
    assumptions: "Standard real-valued polynomial differentiation.",
    sourceRef: "GATE DA Syllabus: Calculus & Optimization — Differentiation",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Calculus and Optimization — Differentiation",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated f'(1) = 15(1)^2 - 2 = 13; verified syllabus scope.",
  },
  {
    id: "note-co-2",
    drillQuestionId: "drill-co-2",
    subject: "Calculus and Optimization",
    topic: "Convexity & gradients",
    conceptTags: ["convex", "global minimum", "stationary point", "quadratic"],
    title: "Global Minimum of a Convex Quadratic",
    conceptNote:
      "For a convex quadratic f(x) = ax² + bx + c with a > 0, the unique global minimum occurs where f'(x) = 0.",
    firstStepHint: "Set the first derivative f'(x) = 4x - 12 equal to 0.",
    workedSolution:
      "f'(x) = 4x - 12 = 0 gives x = 3. Since f''(x) = 4 > 0, x = 3 is the global minimum.",
    commonMistakes:
      "Reporting the minimum function value f(3) = -11 instead of the minimizer x = 3, or making a sign error (-3).",
    assumptions: "Unconstrained optimization over ℝ.",
    sourceRef: "GATE DA Syllabus: Calculus & Optimization — Single-variable optimization",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Calculus and Optimization — Optimization involving a single variable",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated 4x - 12 = 0 -> x = 3; f''(3) = 4 > 0.",
  },
  {
    id: "note-co-3",
    drillQuestionId: "drill-co-3",
    subject: "Calculus and Optimization",
    topic: "Gradient descent",
    conceptTags: ["gradient descent", "learning rate", "step"],
    title: "Single-Step Gradient Descent Update",
    conceptNote:
      "One step of gradient descent updates x₁ = x₀ - η · f'(x₀), moving opposite to the gradient scaled by learning rate η.",
    firstStepHint:
      "Compute the derivative f'(x) = 2(x - 4) and evaluate it at x₀ = 10.",
    workedSolution:
      "f'(10) = 2(10 - 4) = 12. With η = 0.2, x₁ = 10 - 0.2(12) = 10 - 2.4 = 7.6.",
    commonMistakes:
      "Adding the gradient instead of subtracting (getting 12.4) or forgetting the factor of 2 in the derivative of (x - 4)².",
    assumptions: "Standard fixed-step gradient descent.",
    sourceRef: "GATE DA Syllabus: Calculus & Optimization — Optimization",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Calculus and Optimization — Optimization",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated 10 - 0.2*12 = 7.6.",
  },
  {
    id: "note-co-4",
    drillQuestionId: "drill-co-4",
    subject: "Calculus and Optimization",
    topic: "Lagrange multipliers",
    conceptTags: ["lagrange", "constrained optimization", "minimum"],
    title: "Constrained Minimum on a Line",
    conceptNote:
      "To minimize x² + y² subject to a linear constraint 2x + 2y = 8 (i.e. x + y = 4), Lagrange multipliers or symmetry give x = y at the optimum.",
    firstStepHint:
      "Simplify the constraint 2x + 2y = 8 to x + y = 4, or write y = 4 - x.",
    workedSolution:
      "Substituting y = 4 - x into x² + y² gives 2x² - 8x + 16, minimized at x = 2, y = 2. Minimum value = 2² + 2² = 8.",
    commonMistakes:
      "Submitting the minimizer coordinate x = 2 instead of the minimum objective value x² + y² = 8.",
    assumptions: "Real variables x, y ∈ ℝ.",
    sourceRef: "GATE DA Syllabus: Calculus & Optimization — Optimization",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Calculus and Optimization — Optimization",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated 2^2 + 2^2 = 8.",
  },
  // Programming & Data Structures (2 notes)
  {
    id: "note-pds-1",
    drillQuestionId: "drill-pds-1",
    subject: "Programming and Data Structures",
    topic: "Stacks & queues",
    conceptTags: ["stack", "pop", "lifo"],
    title: "Stack Operations (Push, Pop, Peek)",
    conceptNote:
      "A stack is a Last-In-First-Out (LIFO) structure: Push adds to the top, Peek reads the top without removing it, and Pop removes the top element.",
    firstStepHint:
      "Recall which operations belong to a stack (Push/Pop/Peek) versus a queue (Enqueue/Dequeue).",
    workedSolution: "Pop removes and returns the top element of a stack.",
    commonMistakes:
      "Choosing Peek (which inspects without removing) or Dequeue (which removes from the front of a queue).",
    assumptions: "Non-empty stack.",
    sourceRef: "GATE DA Syllabus: Programming, Data Structures & Algorithms — Stacks",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Programming, Data Structures and Algorithms — Stacks & queues",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Verified standard stack ADT definition.",
  },
  {
    id: "note-pds-2",
    drillQuestionId: "drill-pds-2",
    subject: "Programming and Data Structures",
    topic: "Hashing",
    conceptTags: ["hash table", "load factor", "alpha"],
    title: "Hash Table Load Factor",
    conceptNote:
      "The load factor α of a hash table is the ratio of stored keys n to total table slots m: α = n / m.",
    firstStepHint: "Divide the number of keys (15) by the number of slots (30).",
    workedSolution: "α = n / m = 15 / 30 = 0.5.",
    commonMistakes:
      "Inverting the ratio to m / n = 30 / 15 = 2 instead of n / m = 0.5.",
    assumptions: "n = 15 keys, m = 30 slots.",
    sourceRef: "GATE DA Syllabus: Programming, Data Structures & Algorithms — Hash tables",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Programming, Data Structures and Algorithms — Hash tables",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated 15 / 30 = 0.5.",
  },
  // Algorithms (2 notes)
  {
    id: "note-alg-1",
    drillQuestionId: "drill-alg-1",
    subject: "Algorithms",
    topic: "Asymptotic complexity",
    conceptTags: ["binary search", "time complexity", "log n"],
    title: "Binary Search Time Complexity",
    conceptNote:
      "Binary search compares the middle element and discards half of the remaining sorted array on each step, taking O(log n) comparisons.",
    firstStepHint:
      "Write the recurrence T(n) = T(n/2) + O(1) for halving the search interval.",
    workedSolution:
      "After k steps the interval size is n / 2ᵏ; reaching size 1 takes k = ⌈log₂ n⌉ steps, so worst-case complexity is O(log n).",
    commonMistakes:
      "Confusing binary search O(log n) with linear search O(n) or comparison sorting O(n log n).",
    assumptions: "Random-access sorted array of n items.",
    sourceRef: "GATE DA Syllabus: Programming, Data Structures & Algorithms — Searching",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Programming, Data Structures and Algorithms — Searching algorithms",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Verified T(n) = T(n/2) + O(1) = O(log n).",
  },
  {
    id: "note-alg-2",
    drillQuestionId: "drill-alg-2",
    subject: "Algorithms",
    topic: "Shortest paths",
    conceptTags: ["bellman-ford", "negative cycle", "shortest path"],
    title: "Negative-Weight Cycle Detection with Bellman-Ford",
    conceptNote:
      "Bellman-Ford relaxes all edges V - 1 times to find shortest paths; if any edge can still be relaxed on a V-th pass, a negative-weight cycle is reachable.",
    firstStepHint:
      "Recall which single-source shortest-path algorithm supports negative edge weights.",
    workedSolution:
      "Bellman-Ford detects negative-weight cycles reachable from the source on the V-th pass. Dijkstra requires non-negative weights.",
    commonMistakes:
      "Selecting Dijkstra's algorithm, which assumes non-negative edge weights and cannot detect negative cycles.",
    assumptions: "Directed or weighted graph with V vertices.",
    sourceRef: "GATE DA Syllabus: Programming, Data Structures & Algorithms — Shortest paths",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Programming, Data Structures and Algorithms — Graph algorithms",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Verified Bellman-Ford V-th pass negative-cycle detection.",
  },
  // Database Management and Warehousing (1 note)
  {
    id: "note-db-1",
    drillQuestionId: "drill-db-1",
    subject: "Database Management and Warehousing",
    topic: "Normalization",
    conceptTags: ["2nf", "partial dependency", "normalization"],
    title: "Second Normal Form (2NF) & Partial Dependencies",
    conceptNote:
      "A relation in 1NF is in 2NF if no non-prime attribute is partially dependent on a proper subset of any candidate key.",
    firstStepHint:
      "Match 'partial dependency on a candidate key' to the progression 1NF → 2NF → 3NF → BCNF.",
    workedSolution:
      "2NF specifically eliminates partial dependencies of non-prime attributes on a candidate key (3NF eliminates transitive dependencies).",
    commonMistakes:
      "Confusing 2NF (eliminates partial dependencies) with 3NF (eliminates transitive dependencies).",
    assumptions: "Relation is already in 1NF.",
    sourceRef: "GATE DA Syllabus: Database Management & Warehousing — Normal forms",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Database Management and Warehousing — Normal forms",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Verified 2NF definition.",
  },
  // Machine Learning (1 note)
  {
    id: "note-ml-1",
    drillQuestionId: "drill-ml-1",
    subject: "Machine Learning",
    topic: "Classification metrics",
    conceptTags: ["recall", "tp", "fn", "classification"],
    title: "Recall (Sensitivity) from Confusion Matrix",
    conceptNote:
      "Recall measures the fraction of actual positive examples correctly identified: Recall = TP / (TP + FN).",
    firstStepHint:
      "Add TP + FN to find the total number of actual positive instances.",
    workedSolution: "Recall = 20 / (20 + 5) = 20 / 25 = 0.8.",
    commonMistakes:
      "Dividing TP by FN (20 / 5 = 4) or confusing Recall with Precision TP / (TP + FP).",
    assumptions: "TP + FN > 0.",
    sourceRef: "GATE DA Syllabus: Machine Learning — Evaluation metrics",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Machine Learning — Classification evaluation",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated 20 / (20 + 5) = 0.8.",
  },
  // Artificial Intelligence (1 note)
  {
    id: "note-ai-1",
    drillQuestionId: "drill-ai-1",
    subject: "Artificial Intelligence",
    topic: "Informed search (A*)",
    conceptTags: ["a*", "heuristic", "evaluation function"],
    title: "A* Evaluation Function f(n) = g(n) + h(n)",
    conceptNote:
      "In A* search, f(n) = g(n) + h(n) estimates the total path cost through node n, combining actual cost so far g(n) and heuristic estimate h(n).",
    firstStepHint:
      "Combine the path cost from start g(n) and estimated cost to goal h(n).",
    workedSolution: "f(n) = g(n) + h(n).",
    commonMistakes:
      "Subtracting h(n) from g(n) or omitting g(n) (which gives Greedy Best-First Search).",
    assumptions: "Standard A* graph/tree search.",
    sourceRef: "GATE DA Syllabus: Artificial Intelligence — Informed search",
    sourceMeta: {
      title: "GATE 2027 DA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf",
      section: "Artificial Intelligence — Informed search",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Verified A* f(n) = g(n) + h(n).",
  },
  // General Aptitude (1 note)
  {
    id: "note-ga-1",
    drillQuestionId: "drill-ga-1",
    subject: "General Aptitude",
    topic: "Quantitative aptitude",
    conceptTags: ["pythagoras", "rectangle", "diagonal"],
    title: "Diagonal of a Rectangle via Pythagoras' Theorem",
    conceptNote:
      "A rectangle's diagonal forms the hypotenuse of a right triangle with sides length l and width w: d = √(l² + w²).",
    firstStepHint: "Square 12 and 5, then add them before taking the square root.",
    workedSolution: "d = √(12² + 5²) = √(144 + 25) = √169 = 13 cm.",
    commonMistakes:
      "Adding length + width (12 + 5 = 17) instead of using √(l² + w²).",
    assumptions: "Euclidean geometry.",
    sourceRef: "GATE 2027 GA Syllabus — Quantitative Aptitude",
    sourceMeta: {
      title: "GATE 2027 GA Syllabus",
      editionOrVersion: "2027",
      url: "https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/GA_GATE2027_Syllabus.pdf",
      section: "Quantitative Aptitude — Mensuration & Geometry",
      checkedAt: "2026-12-26",
    },
    reviewStatus: "reviewed",
    reviewedBy: "Antigravity Math & Source Audit",
    reviewedAt: "2026-12-26",
    reviewReason: "Recalculated sqrt(144 + 25) = 13.",
  },
];

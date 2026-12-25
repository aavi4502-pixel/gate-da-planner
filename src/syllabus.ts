export const official = "https://gate2027.iitm.ac.in";
export const schedule = official + "/examination_schedule";
export const pdf = (code: string) =>
  official + "/static/doc/GATE2027_Syllabus/" + code + "_GATE2027_Syllabus.pdf";
const archive = official + "/static/doc/download/";
export const papers = [
  {
    year: 2024,
    paper: archive + "2024/DA24S1.pdf",
    key: archive + "2024/DAFinalAnswerKey.pdf",
  },
  {
    year: 2025,
    paper: "https://gate2025.iitr.ac.in/doc/2025/2025_QP/DA.pdf",
    key: archive + "2025_Key/DA_Keys.pdf",
  },
  {
    year: 2026,
    paper: archive + "2026/QPs/DA.pdf",
    key: archive + "2026/Keys/DA_Keys.pdf",
  },
];
export const groups = [
  "Probability & Statistics",
  "Linear Algebra",
  "Calculus & Optimization",
  "Programming & DSA",
  "Databases & Warehousing",
  "Machine Learning",
  "Artificial Intelligence",
  "General Aptitude",
];
export const fullNames = [...groups];
fullNames[3] = "Programming, Data Structures & Algorithms";
fullNames[4] = "Database Management & Warehousing";
export const colors = [
  "#078764",
  "#4395e6",
  "#9b79e9",
  "#db9340",
  "#148e9c",
  "#d5749d",
  "#5377ca",
  "#829843",
];
// Student-facing study units map to seven official sections plus General Aptitude.
// Each unit has a suggested sequence and an exercise, independent of its exam weight.
const units = [
  [
    [
      "Probability fundamentals",
      "List a sample space, form events and use the probability axioms. Compare independent and mutually exclusive events with two dice.",
    ],
    [
      "Counting techniques",
      "Decide when order matters. Count arrangements using permutations and selections using combinations.",
    ],
    [
      "Joint & conditional probability",
      "Draw a two-way table, add margins and calculate a conditional probability from the correct row.",
    ],
    [
      "Bayes’ theorem",
      "Build a probability tree. Reverse a conditional probability using all branches in the denominator.",
    ],
    [
      "Descriptive statistics",
      "Find the mean, median, mode, variance and standard deviation of a short dataset.",
    ],
    [
      "Random variables & PMFs",
      "Map outcomes to discrete values, check a mass function and find its expectation and variance.",
    ],
    [
      "Discrete distributions",
      "Match discrete uniform, Bernoulli, binomial and Poisson models to examples and calculate probabilities.",
    ],
    [
      "Densities & distribution functions",
      "Relate continuous random variables, PDFs and CDFs. Integrate a density and construct a conditional PDF.",
    ],
    [
      "Conditional moments",
      "Compute conditional expectation and conditional variance within each group of a joint distribution.",
    ],
    [
      "Covariance & correlation",
      "Calculate both measures from paired values. Check how a change of units affects each.",
    ],
    [
      "Continuous distributions",
      "Compare uniform and exponential densities. Standardise a normal variable and use the standard normal distribution.",
    ],
    [
      "Central limit theorem",
      "Find the mean and standard error of a sample mean. Explain when its distribution is approximately normal.",
    ],
    [
      "Confidence intervals",
      "Build an interval estimate and interpret the confidence level. Compare normal and Student’s t distributions.",
    ],
    [
      "Hypothesis tests",
      "Choose between z, t and chi-squared tests. Use the chi-squared distribution and identify the rejection region.",
    ],
  ],
  [
    [
      "Vectors & matrices",
      "Multiply small matrices by hand. Identify dimensions and test whether a set of vectors is linearly dependent.",
    ],
    [
      "Vector spaces & subspaces",
      "Check closure under addition and scaling. Identify a span and a linearly independent basis.",
    ],
    [
      "Linear systems",
      "Use Gaussian elimination on an augmented matrix and classify its solutions.",
    ],
    [
      "Determinants, rank & nullity",
      "Relate pivots to rank, find the null space and use a determinant to test invertibility.",
    ],
    [
      "Eigenvalues & eigenvectors",
      "Solve a two-by-two characteristic equation and verify each eigenpair by multiplication.",
    ],
    [
      "Projections & orthogonality",
      "Project a vector onto a line. Compare projection, orthogonal and idempotent matrices using their defining properties.",
    ],
    [
      "Block matrices & quadratic forms",
      "Multiply partitioned matrices and evaluate a quadratic form for two different vectors.",
    ],
    [
      "LU decomposition",
      "Reconstruct the lower and upper triangular factors from elimination steps. Solve a system using these factors.",
    ],
    [
      "Singular value decomposition",
      "Interpret the three SVD factors. Recover singular values from the eigenvalues of the Gram matrix.",
    ],
  ],
  [
    [
      "Functions & limits",
      "Sketch a single-variable function and compare its left and right limits at a point.",
    ],
    [
      "Continuity & differentiability",
      "Check the value and slopes at a join of two pieces. Practise the product, quotient and chain rules.",
    ],
    [
      "Maxima & minima",
      "Find stationary points. Check the derivative signs and compare endpoints.",
    ],
    [
      "Single-variable optimization",
      "Build an objective in one variable, identify its feasible interval and find the best value.",
    ],
    [
      "Taylor series",
      "Approximate a function near a point with its first few derivatives and compare with the actual value.",
    ],
  ],
  [
    [
      "Python fundamentals",
      "Trace loops, functions, indexing, lists and dictionaries. Predict the output before running the code.",
    ],
    [
      "Stacks, queues & linked lists",
      "Trace push, pop, enqueue and dequeue operations. Draw the pointers after inserting a linked-list node.",
    ],
    [
      "Trees & hash tables",
      "Trace a tree traversal and place keys into a hash table. Explain what happens on a collision.",
    ],
    [
      "Linear & binary search",
      "Count comparisons by hand and identify when binary search is valid.",
    ],
    [
      "Elementary sorting",
      "Trace selection, insertion and bubble sort after each pass.",
    ],
    [
      "Divide & conquer",
      "Compare the split and combine steps of merge sort with quicksort partitioning.",
    ],
    [
      "Graph fundamentals",
      "Draw a graph, record vertex degrees and represent the edges as an adjacency list or matrix.",
    ],
    [
      "Graph traversals & shortest paths",
      "Run BFS and DFS by hand. Trace shortest distances in an unweighted graph and one with nonnegative weights.",
    ],
  ],
  [
    [
      "ER & relational models",
      "Map entity sets, relationships, keys and integrity constraints to tables.",
    ],
    [
      "Relational queries",
      "Express a filter, projection and join in relational algebra. Rewrite the query in tuple relational calculus.",
    ],
    [
      "SQL queries",
      "Write a join with aggregation. Compare WHERE and HAVING using a small table.",
    ],
    [
      "Normal forms",
      "Derive candidate keys from functional dependencies. Check normal forms and practise decomposition.",
    ],
    [
      "Files, data types & indexing",
      "Choose a column type, compare file organizations and trace an indexed lookup.",
    ],
    [
      "Data transformations",
      "Normalise a numeric column and compare discretisation, sampling and compression.",
    ],
    [
      "Warehouse schemas",
      "Construct a multidimensional model with facts and dimensions. Draw a concept hierarchy.",
    ],
    [
      "Warehouse measures",
      "Classify measures by how they aggregate across dimensions. Compute an example roll-up.",
    ],
  ],
  [
    [
      "Regression & classification",
      "Distinguish continuous and categorical targets. Fit a simple linear regression and inspect its residuals.",
    ],
    [
      "Multiple & ridge regression",
      "Predict from multiple features. Explain the effect of a larger squared-coefficient penalty.",
    ],
    [
      "Logistic regression & k-NN",
      "Convert a logit into a probability. Compare the prediction with a nearest-neighbour vote.",
    ],
    [
      "Naive Bayes & LDA",
      "Compute class posteriors under conditional independence. Review the shared covariance assumption of linear discriminant analysis.",
    ],
    [
      "Support vector machines",
      "Draw a separating hyperplane, mark support vectors and compare margins.",
    ],
    [
      "Decision trees",
      "Compute the impurity change for two different splits and select the better split.",
    ],
    [
      "Bias, variance & validation",
      "Compare overfitting with underfitting. Construct k-fold and leave-one-out cross-validation splits.",
    ],
    [
      "Neural networks",
      "Compute a forward pass through a multilayer perceptron with a hidden activation. Review feed-forward architectures.",
    ],
    [
      "Clustering",
      "Run one assignment and update step for k-means and k-medoids. Compare their centres.",
    ],
    [
      "Hierarchical clustering",
      "Compare top-down and bottom-up clustering. Construct a dendrogram using single and multiple linkage criteria.",
    ],
    [
      "PCA & dimensionality reduction",
      "Centre a small dataset, find the principal direction and project the points onto it.",
    ],
  ],
  [
    [
      "Search strategies",
      "Compare uninformed and informed search. Trace a priority queue with path costs and a heuristic.",
    ],
    [
      "Adversarial search",
      "Propagate leaf scores up a minimax game tree and identify branches that can be pruned.",
    ],
    [
      "Propositional & predicate logic",
      "Build truth tables. Translate a sentence into predicates and negate its quantifiers.",
    ],
    [
      "Conditional independence",
      "Represent uncertain dependencies in a graph and read the factorisation of the joint probability.",
    ],
    [
      "Exact inference",
      "Multiply the appropriate factors and sum out a hidden variable using variable elimination.",
    ],
    [
      "Approximate inference",
      "Estimate a probability by sampling and consider how sample size affects the estimate.",
    ],
  ],
  [
    [
      "Ratios & percentages",
      "Practise numerical estimation, successive percentage changes and ratio comparisons.",
    ],
    [
      "Charts, maps & tables",
      "Interpret bar and pie charts, tables, maps, and two- and three-dimensional plots.",
    ],
    [
      "English grammar",
      "Check verb agreement, articles, tenses, adjectives, prepositions, conjunctions and other parts of speech.",
    ],
    [
      "Vocabulary & reading",
      "Infer word, idiom and phrase meanings from context. Practise comprehension and order a short narrative.",
    ],
    [
      "Powers, logarithms & series",
      "Simplify exponent and logarithm expressions. Find missing terms and sums in series.",
    ],
    [
      "Counting & basic statistics",
      "Use permutations and combinations, elementary probability and summary statistics in word problems.",
    ],
    [
      "Geometry & mensuration",
      "Calculate lengths, areas and volumes. Estimate a result before computing it.",
    ],
    [
      "Analytical reasoning",
      "Practise deduction, induction, analogies, numerical relations and logical reasoning.",
    ],
    [
      "Spatial reasoning",
      "Move, rotate, scale and reflect shapes. Try assembly, grouping, paper folding, cutting and patterns in 2D and 3D.",
    ],
  ],
];
const high = [8, 5, 4, 4, 4, 4, 3, 4];
export const topics = units.flatMap((row, subject) =>
  row.map(([title, detail], index) => ({
    id: subject + "-" + index,
    title,
    detail,
    subject,
    index,
    priority: index < high[subject] ? "High" : "Standard",
  })),
);
export type Topic = (typeof topics)[number];
export const findTopic = (id: string) => topics.find((t) => t.id === id);

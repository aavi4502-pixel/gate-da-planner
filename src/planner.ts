import { topics, findTopic, groups } from "./syllabus.ts";

export const EXAM = "2027-02-14";
export const areas = [
  "Mathematics",
  "Core DA",
  "PYQ practice",
  "General Aptitude",
  "Revision",
  "Mock test",
];
export const shades = [
  "#118562",
  "#7485e9",
  "#f5aa43",
  "#b17ce3",
  "#47b7c6",
  "#dd738a",
];
export type Slot = {
  id: string;
  category: number;
  title: string;
  minutes: number;
  links: string[];
  checked?: boolean;
  interventionId?: string;
  experimentId?: string;
  retryTopic?: string;
  retrySubject?: string;
  sourceQuestionId?: string;
};
export type Entry = {
  id: string;
  date: string;
  completedAt?: string;
  name: string;
  score: number;
  notes: string;
  year?: number;
  subject?: string;
  attempted?: number;
  correct?: number;
  total?: number;
};
import { type MockAttemptRecord } from "./mockStudio.ts";
import { type GeneratedDraftRecord } from "./aiQuestionGenerator.ts";
import { type TutorReviewRecord } from "./tutorNotes.ts";
import { type BanditOutcomeRecord } from "./banditLogger.ts";
import { type ExperimentOutcomeRecord } from "./experimentMode.ts";
export type Plan = {
  name: string;
  weekend: number | null;
  activeDays: number[];
  focus: number;
  exam: string;
  minutes: number;
  goal: number;
  stretch: number;
  start: string;
  buffer: number;
  mockGoal: number;
  questionGoal: number;
  done: Record<string, boolean>;
  sessions: Record<string, Slot[]>;
  pyqs: Entry[];
  mocks: Entry[];
  mockStudioAttempts?: MockAttemptRecord[];
  generatedQuestions?: GeneratedDraftRecord[];
  tutorReviews?: Record<string, TutorReviewRecord>;
  banditLogs?: BanditOutcomeRecord[];
  experimentLogs?: ExperimentOutcomeRecord[];
};
export const initial: Plan = {
  name: "",
  weekend: null,
  activeDays: [1, 2, 3, 4, 5, 6, 0],
  focus: -1,
  exam: EXAM,
  minutes: 270,
  goal: 50,
  stretch: 60,
  start: "17:00",
  buffer: 7,
  mockGoal: 6,
  questionGoal: 195,
  done: {},
  sessions: {},
  pyqs: [],
  mocks: [],
  mockStudioAttempts: [],
  generatedQuestions: [],
  tutorReviews: {},
  banditLogs: [],
  experimentLogs: [],
};
export function latestMockEntry(mocks: Entry[]): Entry | undefined {
  if (mocks.length === 0) return undefined;
  let best = mocks[0];
  let bestKey = best.completedAt ?? `${best.date}T00:00:00.000Z`;
  for (let i = 1; i < mocks.length; i++) {
    const cur = mocks[i];
    const curKey = cur.completedAt ?? `${cur.date}T00:00:00.000Z`;
    if (curKey >= bestKey) {
      best = cur;
      bestKey = curKey;
    }
  }
  return best;
}
export function todayIST(now = Date.now()) {
  return new Date(now + 19800000).toISOString().slice(0, 10);
}
export function add(date: string, n: number) {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
}
export function diff(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}
export function dateLabel(
  d: string,
  format: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  },
) {
  return new Date(d).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    ...format,
  });
}
export function duration(n: number) {
  return (
    [
      Math.floor(n / 60) ? Math.floor(n / 60) + "h" : "",
      n % 60 ? (n % 60) + "m" : "",
    ]
      .filter(Boolean)
      .join(" ") || "0m"
  );
}
export const hours = (n: number) => Number((n / 60).toFixed(1));
export function clock(n: number) {
  const t = n % 1440;
  return (
    (Math.floor(t / 60) % 12 || 12) +
    ":" +
    String(t % 60).padStart(2, "0") +
    (t < 720 ? " am" : " pm") +
    (n >= 1440 ? " +1" : "")
  );
}
export function total(slots: Slot[]) {
  return slots.reduce((n, s) => n + s.minutes, 0);
}
export function isDone(p: Plan, s: Slot) {
  return s.links.length ? s.links.every((id) => p.done[id]) : !!s.checked;
}
export const countQ = (p: Plan) =>
  p.pyqs.reduce((n, s) => n + (s.attempted || 0), 0);
export const pct = (a: number, b: number) =>
  b ? Math.round((100 * a) / b) : 0;
export function qAccuracy(pyqs: Entry[]) {
  const n = pyqs.reduce((n, q) => n + (q.attempted || 0), 0);
  return n
    ? pct(
        pyqs.reduce((n, q) => n + (q.correct || 0), 0),
        n,
      ) + "%"
    : "—";
}
export function slotTitle(links: string[]) {
  return links
    .map((id) => findTopic(id)?.title)
    .filter(Boolean)
    .join(" + ");
}
export function slotInfo(s: Slot) {
  if (!s.links.length) return areas[s.category];
  return [...new Set(s.links.map((id) => groups[findTopic(id)!.subject]))].join(
    " · ",
  );
}
export function slotArea(subject: number) {
  return subject < 3 ? 0 : subject === 7 ? 3 : 1;
}
export function splitTime(minutes: number, weights: number[]) {
  if (!weights.length) return [];
  const sum = weights.reduce((a, b) => a + b, 0);
  const step = minutes >= 5 * weights.length && minutes % 5 === 0 ? 5 : 1;
  const parts = weights.map((x) =>
    Math.max(1, Math.floor(((x / sum) * minutes) / step)),
  );
  let delta = minutes / step - parts.reduce((a, b) => a + b, 0);
  while (delta !== 0) {
    let best = -Infinity,
      pos = -1;
    parts.forEach((v, i) => {
      const loss =
        (((weights[i] / sum) * minutes) / step - v) * Math.sign(delta);
      if ((delta > 0 || v > 1) && loss > best) {
        best = loss;
        pos = i;
      }
    });
    if (pos < 0) break;
    parts[pos] += Math.sign(delta);
    delta -= Math.sign(delta);
  }
  return parts.map((n) => n * step);
}
export const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const weekendDay = (d: string) =>
  [0, 6].includes(new Date(d).getUTCDay());
export function budget(p: Plan, date: string) {
  const day = new Date(date).getUTCDay();
  return !p.activeDays.includes(day)
    ? 0
    : weekendDay(date)
      ? (p.weekend ?? p.minutes)
      : p.minutes;
}
export function resize(
  p: Plan,
  minutes: number,
  today: string,
  weekend = p.weekend,
  activeDays = p.activeDays,
): Plan {
  const result = {
    ...p,
    minutes,
    weekend,
    activeDays,
    sessions: { ...p.sessions },
  };
  const was = budget(p, today),
    now = budget(result, today);
  const old = p.sessions[today];
  if (!old || was === now) return result;
  const completed = old.filter((s) => isDone(p, s));
  const pending = old.filter((s) => !isDone(p, s));
  const available = now - total(completed);
  if (!now || available < pending.length) {
    result.sessions[today] = completed;
    if (!completed.length) delete result.sessions[today];
  } else if (pending.length) {
    const scaled = splitTime(
      available,
      pending.map((s) => s.minutes),
    );
    let i = 0;
    result.sessions[today] = old.map((s) =>
      isDone(p, s) ? s : { ...s, minutes: scaled[i++] },
    );
  }
  return result;
}
export function restDay(p: Plan, date: string, slots: Slot[]): Plan {
  return {
    ...p,
    sessions: { ...p.sessions, [date]: slots.filter((s) => isDone(p, s)) },
  };
}
export function subjectStats(p: Plan) {
  return groups
    .map((name, index) => {
      const entries = p.pyqs.filter((e) => e.subject === name);
      const attempted = entries.reduce((a, e) => a + (e.attempted ?? 0), 0);
      const correct = entries.reduce((a, e) => a + (e.correct ?? 0), 0);
      return {
        name,
        index,
        attempted,
        correct,
        accuracy: pct(correct, attempted),
      };
    })
    .filter((r) => r.attempted > 0)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);
}
// A short day gets one focused lesson plus practice. Longer days cover all three areas.
function allocation(p: Plan, d: string) {
  const mins = budget(p, d);
  if (!mins) return [0, 0, 0, 0, 0];
  const focus = p.focus < 0 ? 0 : slotArea(p.focus);
  if (mins < 90) {
    const pattern = [focus, 1, 0, 3, 1, 0, focus];
    const day = Math.floor(Date.parse(d) / 86400000);
    const choice = pattern[(day + Math.floor(day / 7)) % pattern.length];
    const [lesson, practice] = splitTime(mins, [2, 1]);
    const result = [0, 0, practice, 0, 0];
    result[choice] = lesson;
    return result;
  }
  const weights =
    focus === 1
      ? [65, 105, 45, 25, 30]
      : focus === 3
        ? [65, 60, 45, 70, 30]
        : [90, 75, 45, 30, 30];
  return splitTime(mins, weights);
}
export function build(p: Plan, date: string) {
  const days = Math.max(0, diff(date, p.exam));
  const dates = Array.from({ length: days }, (_, i) => add(date, i));
  const left = topics.filter((t) => !p.done[t.id]);
  const remainingQ = Math.max(0, p.questionGoal - countQ(p));
  const remainingMocks = Math.max(0, p.mockGoal - p.mocks.length);
  const sessions: Record<string, Slot[]> = { ...p.sessions };
  for (const d of dates) if (!budget(p, d) && !sessions[d]) sessions[d] = [];
  const automatic = dates.filter((d) => !sessions[d]);
  const manual = dates
    .filter((d) => sessions[d])
    .flatMap((d) => sessions[d].filter((s) => !isDone(p, s)));
  const reserved = new Set(manual.flatMap((s) => s.links));
  const queue = left
    .filter((t) => !reserved.has(t.id))
    .sort(
      (a, b) =>
        Number(b.priority === "High") - Number(a.priority === "High") ||
        Number(b.subject === p.focus) - Number(a.subject === p.focus) ||
        a.index - b.index ||
        a.subject - b.subject,
    );
  const mockDates = new Set<string>();
  // Space 3-hour papers across the remaining window, skipping the final day.
  const eligible = automatic.filter(
    (d) => diff(d, p.exam) > 1 && budget(p, d) >= 180,
  );
  const numMocks = Math.min(
    eligible.length,
    Math.max(
      0,
      remainingMocks -
        manual.filter((s) => s.category === 5 && s.minutes >= 180).length,
    ),
  );
  // Anchor each mock to the exam, so opening the dashboard tomorrow cannot
  // keep pushing the next test forward. Catch up overdue tests on open dates.
  let previous = -1;
  for (let i = numMocks; i > 0; i--) {
    const ideal = add(p.exam, -7 * i);
    const available = eligible.findIndex((d) => d >= ideal);
    previous = Math.min(
      eligible.length - i,
      Math.max(previous + 1, available < 0 ? eligible.length - 1 : available),
    );
    mockDates.add(eligible[previous]);
  }
  const normal = automatic.filter((d) => !mockDates.has(d));
  const buffer = Math.min(p.buffer, Math.max(0, Math.floor(days / 2)));
  const learnDays = normal.filter((d) => diff(d, p.exam) > buffer);
  const learn = learnDays.length ? learnDays : normal;
  const remainingSlots = [0, 1, 3].map(
    (area) => learn.filter((d) => allocation(p, d)[area] > 0).length,
  );
  const byArea = [0, 1, 3].map((a) =>
    queue.filter((t) => slotArea(t.subject) === a),
  );
  let qLeft = remainingQ;
  const qTimes = dates.map((d) =>
    sessions[d]
      ? total(sessions[d].filter((s) => s.category === 2 && !isDone(p, s)))
      : mockDates.has(d)
        ? 0
        : allocation(p, d)[2],
  );
  let qBudget = qTimes.reduce((a, b) => a + b, 0);
  const firstPractice = qTimes.find((m) => m > 0) ?? 0;
  const todayQs = qBudget ? Math.ceil((qLeft * firstPractice) / qBudget) : 0;
  let scheduledNew = 0,
    studyTime = 0;
  for (const [index, d] of dates.entries()) {
    const qNow = qBudget ? Math.ceil((qLeft * qTimes[index]) / qBudget) : 0;
    if (!sessions[d]) {
      const row: Slot[] = [];
      const block = (
        category: number,
        title: string,
        minutes: number,
        links: string[] = [],
      ) => {
        if (minutes > 0)
          row.push({ category, title, minutes, links, id: d + "-" + category });
      };
      if (mockDates.has(d)) {
        block(5, "Full-length DA mock", 180);
        block(4, "Analyse mock test errors", budget(p, d) - 180);
      } else {
        const idx = learn.indexOf(d);
        const [math, core, pyq, ga, review] = allocation(p, d);
        const study = (
          index: number,
          area: number,
          fallback: string,
          time: number,
        ) => {
          const list = byArea[index];
          if (!time) return;
          const count =
            idx < 0
              ? 0
              : Math.min(
                  3,
                  Math.max(1, Math.floor(time / 20)),
                  Math.ceil(list.length / Math.max(1, remainingSlots[index]--)),
                );
          const ids = list.splice(0, count).map((t) => t.id);
          if (ids.length) {
            scheduledNew += ids.length;
            studyTime += time;
          }
          block(area, ids.length ? slotTitle(ids) : fallback, time, ids);
        };
        study(0, 0, "Review maths formulas", math);
        study(1, 1, "Mixed DA problems", core);
        block(
          2,
          qNow
            ? "Solve " +
                qNow +
                " previous-year question" +
                (qNow === 1 ? "" : "s")
            : "Retry missed questions",
          pyq,
        );
        study(2, 3, "Timed aptitude drill", ga);
        block(4, "Review mistakes & formulas", review);
      }
      sessions[d] = row;
    }
    qBudget -= qTimes[index];
    qLeft -= qNow;
  }
  const pending = dates.flatMap((d) =>
    sessions[d].filter((s) => !isDone(p, s)),
  );
  const minutes = total(pending);
  const week = dates
    .slice(0, 7)
    .flatMap((d) => sessions[d].filter((s) => !isDone(p, s)));
  const weekTopics = new Set(
    week.flatMap((s) => s.links).filter((id) => !p.done[id]),
  ).size;
  const unscheduled = Math.max(0, queue.length - scheduledNew);
  const shortMocks = Math.max(
    0,
    remainingMocks -
      pending.filter((s) => s.category === 5 && s.minutes >= 180).length,
  );
  const qMinutes = total(pending.filter((s) => s.category === 2));
  const perTopic = left.length
    ? Math.round(
        (studyTime + total(manual.filter((s) => s.links.length))) / left.length,
      )
    : 0;
  return {
    dates,
    sessions,
    days,
    studyDays: dates.filter((d) => sessions[d].some((s) => !isDone(p, s)))
      .length,
    minutes,
    left,
    remainingQ,
    remainingMocks,
    buffer,
    weekTopics,
    unscheduled,
    shortMocks,
    perTopic,
    todayQs,
    qMinutes,
    topicsPerDay: queue.length
      ? Math.ceil(queue.length / Math.max(1, learn.length))
      : 0,
    weekHours: hours(total(week)),
    nextMock: dates.find((d) =>
      sessions[d].some((s) => s.category === 5 && !isDone(p, s)),
    ),
  };
}
export type Schedule = ReturnType<typeof build>;
export function toggleSession(
  p: Plan,
  date: string,
  slots: Slot[],
  id: string,
): Plan {
  const s = slots.find((s) => s.id === id)!;
  const checked = !isDone(p, s);
  const done = { ...p.done };
  s.links.forEach((key) => {
    done[key] = checked;
  });
  return {
    ...p,
    done,
    sessions: {
      ...p.sessions,
      [date]: slots.map((t) => (t.id === id ? { ...t, checked } : t)),
    },
  };
}

export function recordScore(
  plan: Plan,
  f: FormData,
  mock: boolean,
  editId?: string,
): Plan | string {
  const n = (k: string) => Number(f.get(k)),
    val = (k: string) => String(f.get(k) ?? "").trim();
  const score = n("score");
  const attempted = n("attempted"),
    correct = n("correct"),
    totalMarks = n("total");
  if (!val("score") || !Number.isFinite(score) || score > 100 || score < -33.34)
    return "Enter a valid net score.";
  if (
    !mock &&
    (!Number.isInteger(attempted) ||
      attempted < 1 ||
      attempted > 65 ||
      !Number.isInteger(correct) ||
      correct < 0 ||
      !val("correct") ||
      !Number.isInteger(totalMarks) ||
      totalMarks < 1 ||
      totalMarks > 100)
  )
    return "Check the number of questions and available marks.";
  if (!mock && correct > attempted) {
    return "Correct answers cannot exceed the number attempted.";
  }
  if (!mock && (score > totalMarks || score < -totalMarks)) {
    return "Check the marks earned against the maximum marks.";
  }
  if (mock && !val("name")) {
    return "Enter a test name.";
  }
  const data: Entry = {
    id: editId || crypto.randomUUID(),
    date: val("date"),
    notes: val("notes"),
    name: mock ? val("name") : "DA " + n("year") + " · " + val("subject"),
    score,
    ...(!mock
      ? {
          year: n("year"),
          subject: val("subject"),
          attempted,
          correct,
          total: totalMarks,
        }
      : {}),
  };
  const key = mock ? "mocks" : "pyqs";
  return {
    ...plan,
    [key]: editId
      ? plan[key].map((r) => (r.id === data.id ? data : r))
      : [data, ...plan[key]],
  };
}

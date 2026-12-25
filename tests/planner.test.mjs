import { test } from "node:test";
import assert from "node:assert/strict";
import {
  build,
  EXAM,
  countQ,
  todayIST,
  total,
  add,
  initial,
  recordScore,
  resize,
  toggleSession,
  qAccuracy,
  isDone,
} from "../src/planner.ts";
import { topics } from "../src/syllabus.ts";
const day = "2026-12-25";
const start = build(initial, day);
const asForm = (obj) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) f.set(k, String(v));
  return f;
};

test("Indian calendar, exam exclusion and post-exam state", () => {
  assert.equal(todayIST(Date.parse("2026-12-24T18:30:01Z")), day);
  assert.equal(todayIST(Date.parse("2026-12-24T18:29:59Z")), "2026-12-24");
  assert.equal(start.days, 51);
  assert.equal(start.minutes, 229.5 * 60);
  assert.equal(start.dates.at(-1), "2027-02-13");
  for (const d of [EXAM, "2027-02-17"])
    assert.equal(build(initial, d).minutes, 0);
});
test("Every unit is assigned once, with review days and six stable mock dates", () => {
  const all = Object.values(start.sessions).flat();
  assert.deepEqual(
    all.flatMap((s) => s.links).sort(),
    topics.map((t) => t.id).sort(),
  );
  assert.equal(all.filter((s) => s.category === 5).length, 6);
  assert.equal(start.nextMock, "2027-01-03");
  assert.equal(
    build(initial, start.nextMock).sessions[start.nextMock][0].category,
    5,
  );
  assert.equal(
    all
      .filter((s) => s.category === 2)
      .reduce((sum, s) => sum + Number(s.title.split(" ")[1]), 0),
    195,
  );
  for (const date of start.dates.slice(-7))
    assert.equal(start.sessions[date].flatMap((s) => s.links).length, 0);
});
test("Hours recalculate the budget, per-topic time and infeasible mock warnings", () => {
  for (let m = 30; m <= 960; m += 30) {
    const p = resize(initial, m, day),
      cal = build(p, day);
    assert.equal(cal.minutes, 51 * m);
    assert.equal(cal.shortMocks, m < 180 ? 6 : 0);
    for (const sessions of Object.values(cal.sessions))
      assert.equal(total(sessions), m);
  }
  const short = build({ ...initial, minutes: 240 }, day);
  assert.ok(start.perTopic > short.perTopic);
  assert.ok(build(initial, add(EXAM, -3)).unscheduled > 0);
});
test("Study completion freezes that day, syncs linked topics and recalculates time", () => {
  const slots = start.sessions[day];
  const changed = toggleSession(initial, day, slots, slots[0].id);
  const roundTrip = JSON.parse(JSON.stringify(changed));
  assert.equal(isDone(roundTrip, slots[0]), true);
  assert.equal(build(roundTrip, day).left.length, topics.length - 1);
  assert.equal(build(roundTrip, day).minutes, start.minutes - 90);
  const rescaled = resize(roundTrip, 240, day);
  assert.equal(rescaled.sessions[day][0].minutes, 90);
  assert.equal(total(rescaled.sessions[day]), 240);
  assert.equal(build(rescaled, day).minutes, 240 * 51 - 90);
  const undone = toggleSession(changed, day, slots, slots[0].id);
  assert.equal(build(undone, day).minutes, start.minutes);
});
test("Future custom schedule survives re-planning", () => {
  const tomorrow = add(day, 1);
  const custom = {
    ...initial,
    sessions: {
      [tomorrow]: [
        { id: "r", category: 4, links: [], title: "Review", minutes: 65 },
      ],
    },
  };
  const cal = build(resize(custom, 300, day), day);
  assert.equal(cal.minutes, 300 * 50 + 65);
  assert.equal(cal.sessions[tomorrow][0].title, "Review");
});
test("In-memory PYQ entry and edit validate counts, net marks, accuracy and targets", () => {
  const data = {
    year: 2026,
    attempted: 20,
    correct: 16,
    total: 30,
    score: 22.33,
    date: day,
    subject: "Mixed",
  };
  const p = recordScore(initial, asForm(data), false);
  assert.equal(countQ(p), 20);
  assert.equal(qAccuracy(p.pyqs), "80%");
  assert.equal(build(p, day).remainingQ, 175);
  assert.equal(build(p, day).todayQs, 4);
  const edited = recordScore(
    p,
    asForm({ ...data, score: 20.25, correct: 15 }),
    false,
    p.pyqs[0].id,
  );
  assert.equal(edited.pyqs.length, 1);
  assert.equal(edited.pyqs[0].score, 20.25);
  assert.equal(qAccuracy(edited.pyqs), "75%");
  assert.equal(
    typeof recordScore(p, asForm({ ...data, correct: 21 }), false),
    "string",
  );
  assert.equal(
    typeof recordScore(p, asForm({ ...data, score: 31 }), false),
    "string",
  );
});
test("In-memory mock history keeps fractional marks, replaces edits and adapts targets", () => {
  const p = recordScore(
    initial,
    asForm({ name: "First", score: 43.67, date: day }),
    true,
  );
  const changed = recordScore(
    p,
    asForm({ name: "First", score: 53.33, date: day }),
    true,
    p.mocks[0].id,
  );
  const second = recordScore(
    changed,
    asForm({ name: "Second", score: 57, date: day }),
    true,
  );
  assert.deepEqual(
    second.mocks.map((m) => m.score),
    [57, 53.33],
  );
  assert.equal(build(second, day).remainingMocks, 4);
  assert.equal(build(second, day).nextMock, "2027-01-17");
  assert.equal(initial.mocks.length, 0);
});

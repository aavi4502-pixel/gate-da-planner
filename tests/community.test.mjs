import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  build,
  restDay,
  resize,
  recordScore,
  subjectStats,
  budget,
  total,
  toggleSession,
} from "../src/planner.ts";
import { parseBackup, serialize } from "../src/backup.ts";
import { topics } from "../src/syllabus.ts";
const day = "2026-12-25";
const entry = (subject, attempted, correct, score) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    subject,
    attempted,
    correct,
    score,
    year: 2024,
    total: attempted * 2,
    date: day,
  }))
    f.set(k, String(v));
  return f;
};
test("Weekday and weekend budgets and weekly rest days are independent", () => {
  const p = {
    ...initial,
    minutes: 120,
    weekend: 240,
    activeDays: [1, 2, 3, 4, 5, 6],
  };
  const cal = build(p, day);
  assert.equal(budget(p, day), 120);
  assert.equal(budget(p, "2026-12-26"), 240);
  assert.equal(cal.sessions["2026-12-27"].length, 0);
  assert.equal(cal.weekHours, 14);
  for (const d of cal.dates) {
    assert.equal(total(cal.sessions[d]), budget(p, d));
    if (cal.sessions[d].some((x) => x.category === 5))
      assert.equal(new Date(d).getUTCDay(), 6);
  }
  assert.equal(cal.shortMocks, 0);
});
test("Day off keeps completed work and reassigns unfinished lessons", () => {
  const base = build(initial, day),
    slots = base.sessions[day];
  const changed = toggleSession(initial, day, slots, slots[0].id);
  const off = restDay(changed, day, slots);
  const cal = build(off, day);
  assert.equal(cal.sessions[day].length, 1);
  assert.equal(cal.sessions[day][0].title, slots[0].title);
  assert.ok(
    cal.sessions["2026-12-26"].some((s) => s.links.includes(slots[1].links[0])),
  );
  assert.equal(cal.minutes, base.minutes - 270);
  assert.equal(
    Object.values(cal.sessions)
      .flat()
      .filter((s) => s.category === 5).length,
    6,
  );
});
test("Only short sessions on a 30-minute day and none on a skipped weekday", () => {
  const p = resize(initial, 30, day);
  const cal = build(p, day);
  assert.equal(cal.sessions[day].length, 2);
  assert.equal(cal.shortMocks, 6);
  assert.ok(cal.unscheduled > 0);
  assert.equal(
    cal.sessions[day].reduce((n, s) => n + s.minutes, 0),
    30,
  );
  const sat = build({ ...p, activeDays: [6] }, day);
  assert.equal(sat.sessions[day].length, 0);
  assert.equal(sat.studyDays, 8);
});
test("Select a focus without dropping coverage of other subjects", () => {
  const p = { ...initial, focus: 5 };
  const s = build(p, day);
  const row = s.sessions[day];
  assert.equal(row[1].links[0], "5-0");
  assert.ok(row[1].minutes > row[0].minutes);
  assert.equal(
    new Set(
      Object.values(s.sessions).flatMap((rows) => rows.flatMap((r) => r.links)),
    ).size,
    topics.length,
  );
});
test("Accuracy uses question counts and excludes mixed sets in subject breakdown", () => {
  let plan = recordScore(initial, entry("Mixed", 10, 1, 1), false);
  plan = recordScore(plan, entry("Machine Learning", 5, 5, 9), false);
  plan = recordScore(plan, entry("Machine Learning", 15, 5, 9), false);
  plan = recordScore(plan, entry("Linear Algebra", 5, 4, 7), false);
  const stats = subjectStats(plan);
  assert.equal(stats.length, 2);
  assert.equal(stats[0].name, "Machine Learning");
  assert.equal(stats[0].accuracy, 50);
  assert.equal(stats[1].accuracy, 80);
});
test("Backup round-trip includes custom dates, linked lessons, notes and fractional scores", () => {
  const base = build(initial, day);
  const changed = toggleSession(
    initial,
    day,
    base.sessions[day],
    base.sessions[day][0].id,
  );
  const form = entry("Linear Algebra", 12, 8, 11.67);
  form.set("notes", "Try a smaller matrix");
  const plan = recordScore(changed, form, false);
  assert.deepEqual(parseBackup(serialize(plan)), plan);
});
test("Refuse malformed, unrelated or inconsistent backups", () => {
  for (const data of [
    "bad data",
    "{}",
    serialize({ ...initial, minutes: -10 }),
    serialize({ ...initial, exam: "2027-02-31" }),
    serialize({ ...initial, activeDays: [] }),
    serialize({ ...initial, done: { "1-301": true } }),
    serialize({ ...initial, pyqs: [{ score: 73 }] }),
    serialize({ ...initial, goal: 90, stretch: 80 }),
  ]) {
    assert.throws(() => parseBackup(data));
  }
});
test("Same-day totals remain feasible after a student shortens a study day", () => {
  const row = build(initial, day).sessions[day];
  const p = toggleSession(initial, day, row, row[0].id);
  const next = resize(p, 60, day);
  assert.deepEqual(
    next.sessions[day].map((s) => s.id),
    [row[0].id],
  );
  assert.equal(build(next, day).minutes, 50 * 60);
});

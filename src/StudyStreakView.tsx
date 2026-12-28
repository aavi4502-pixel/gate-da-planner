import { CalendarCheck2, Clock3, Flame } from "lucide-react";
import { add, duration, type Plan } from "./planner";

type StudyConsistency = {
  minutesByDay: Record<string, number>;
  currentStreak: number;
  bestStreak: number;
  activeDays30: number;
  minutes7: number;
};

export function getStudyConsistency(
  plan: Plan,
  today: string,
): StudyConsistency {
  const minutesByDay: Record<string, number> = {};
  for (const [date, sessions] of Object.entries(plan.sessions)) {
    const minutes = sessions.reduce(
      (sum, session) => sum + (session.checked ? session.minutes : 0),
      0,
    );
    if (minutes > 0) minutesByDay[date] = minutes;
  }

  const isActive = (date: string) => (minutesByDay[date] ?? 0) > 0;
  const currentAnchor = isActive(today) ? today : add(today, -1);
  let currentStreak = 0;
  for (let date = currentAnchor; isActive(date); date = add(date, -1)) {
    currentStreak += 1;
  }

  const dates = Object.keys(minutesByDay).sort();
  let bestStreak = 0;
  let run = 0;
  let previous = "";
  for (const date of dates) {
    run = previous && add(previous, 1) === date ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    previous = date;
  }

  const activeDays30 = Array.from({ length: 30 }, (_, i) =>
    add(today, -i),
  ).filter(isActive).length;
  const minutes7 = Array.from({ length: 7 }, (_, i) =>
    add(today, -i),
  ).reduce((sum, date) => sum + (minutesByDay[date] ?? 0), 0);

  return { minutesByDay, currentStreak, bestStreak, activeDays30, minutes7 };
}

export function StudyStreakView({
  plan,
  today,
}: {
  plan: Plan;
  today: string;
}) {
  const stats = getStudyConsistency(plan, today);
  const days = Array.from({ length: 35 }, (_, i) => add(today, i - 34));
  const level = (minutes: number) =>
    minutes >= 120
      ? "streak-cell level-4"
      : minutes >= 90
        ? "streak-cell level-3"
        : minutes >= 45
          ? "streak-cell level-2"
          : minutes > 0
            ? "streak-cell level-1"
            : "streak-cell";

  return (
    <section className="card study-streak" aria-labelledby="study-streak-title">
      <div className="heading">
        <h2 id="study-streak-title">
          <CalendarCheck2 size={19} />
          Study consistency
        </h2>
        <span className="muted">Your checked study sessions</span>
      </div>
      <div className="streak-metrics">
        <div>
          <span><Flame size={16} /> Current streak</span>
          <strong>{stats.currentStreak} <small>{stats.currentStreak === 1 ? "day" : "days"}</small></strong>
        </div>
        <div>
          <span><CalendarCheck2 size={16} /> Active days · 30 days</span>
          <strong>{stats.activeDays30}<small> / 30</small></strong>
        </div>
        <div>
          <span><Clock3 size={16} /> Study time · 7 days</span>
          <strong>{duration(stats.minutes7)}</strong>
        </div>
      </div>
      <div className="streak-history">
        <div className="streak-history-head">
          <span>Last 35 days</span>
          <span>Best streak: {stats.bestStreak} {stats.bestStreak === 1 ? "day" : "days"}</span>
        </div>
        <div className="streak-grid" role="img" aria-label="Study activity over the last 35 days">
          {days.map((date) => {
            const minutes = stats.minutesByDay[date] ?? 0;
            return (
              <span
                key={date}
                className={level(minutes)}
                title={date + ": " + (minutes ? duration(minutes) + " studied" : "No completed sessions")}
              />
            );
          })}
        </div>
        <div className="streak-legend">
          <span>Less</span>
          {[0, 1, 45, 90, 120].map((minutes) => (
            <span key={minutes} className={level(minutes)} aria-hidden="true" />
          ))}
          <span>More</span>
        </div>
      </div>
      <p className="muted streak-note">
        A day counts when you complete at least one scheduled session. Activity is saved with your planner in this browser.
      </p>
    </section>
  );
}

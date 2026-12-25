import { useMemo, useState } from "react";
import { CalendarRange, Check } from "lucide-react";
import { type Plan } from "./planner";
import {
  applyWeeklyPlanToSchedule,
  generateWeeklyAdaptivePlan,
} from "./weeklyAdaptivePlanner";

export function WeeklyAdaptiveView({
  plan,
  today,
  save,
}: {
  plan: Plan;
  today: string;
  save: (next: Plan) => void;
}) {
  const weekly = useMemo(
    () => generateWeeklyAdaptivePlan(plan, today),
    [plan, today],
  );
  const [appliedRange, setAppliedRange] = useState<string | null>(null);
  const rangeKey = `${weekly.startDate}_${weekly.endDate}`;

  return (
    <section
      className="weekly-adaptive studio-card"
      aria-labelledby="weekly-adaptive-heading"
    >
      <header className="rec-head">
        <div>
          <h3 id="weekly-adaptive-heading">
            <CalendarRange size={18} /> 7-Day Adaptive Plan ({weekly.startDate} to{" "}
            {weekly.endDate})
          </h3>
          <p className="muted">
            {weekly.activeDaysCount} active days · {weekly.restDaysCount} rest{" "}
            {weekly.restDaysCount === 1 ? "day" : "days"} ·{" "}
            {Math.floor(weekly.totalMinutes / 60)}h {weekly.totalMinutes % 60}m
            total
            {weekly.focusAreas.length > 0
              ? ` · Focus: ${weekly.focusAreas.join(", ")}`
              : ""}
          </p>
        </div>
        {weekly.activeDaysCount > 0 && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              save(applyWeeklyPlanToSchedule(plan, weekly));
              setAppliedRange(rangeKey);
            }}
          >
            {appliedRange === rangeKey ? (
              <>
                <Check size={15} /> Applied 7-Day Plan
              </>
            ) : (
              "Apply 7-Day Plan to Schedule"
            )}
          </button>
        )}
      </header>

      <div className="weekly-grid">
        {weekly.days.map((day) => (
          <div
            key={day.date}
            className={`weekly-day ${day.isRestDay ? "rest-day" : ""}`}
          >
            <div className="weekly-day-head">
              <strong>{day.date}</strong>
              <span className="pill">
                {day.isRestDay ? "Rest day" : `${day.availableMinutes} min`}
              </span>
            </div>
            {day.isRestDay ? (
              <p className="muted">Scheduled rest day.</p>
            ) : (
              <ul className="weekly-items">
                {day.items.map((item) => (
                  <li key={item.id}>
                    <span>{item.title}</span>
                    <small>{item.minutes}m</small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

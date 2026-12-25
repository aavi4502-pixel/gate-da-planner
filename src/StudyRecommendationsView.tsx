import { useMemo, useState } from "react";
import { CalendarPlus, Check, Compass } from "lucide-react";
import { type Plan } from "./planner";
import {
  applyRecommendationsToSchedule,
  generateNextDayRecommendations,
} from "./studyRecommendations";

export function StudyRecommendations({
  plan,
  today,
  save,
}: {
  plan: Plan;
  today: string;
  save: (next: Plan) => void;
}) {
  const rec = useMemo(
    () => generateNextDayRecommendations(plan, today),
    [plan, today],
  );
  const [appliedDate, setAppliedDate] = useState<string | null>(null);

  return (
    <section
      className="study-recommendations studio-card"
      aria-labelledby="study-rec-heading"
    >
      <header className="rec-head">
        <div>
          <h3 id="study-rec-heading">
            <Compass size={18} /> Next-Day Priority Plan ({rec.targetDate})
          </h3>
          <p className="muted">{rec.headline}</p>
        </div>
        <div className="rec-meta">
          <span className="pill">{rec.daysRemaining}d to exam</span>
          <span className="pill">{rec.phase}</span>
          <span className="pill">{rec.availableMinutes} min budget</span>
        </div>
      </header>

      <div className="rec-list">
        {rec.priorities.map((item, idx) => (
          <div key={item.id} className="rec-item">
            <div className="rec-item-top">
              <strong>
                {idx + 1}. {item.title}
              </strong>
              <span className="pill">
                {item.minutes > 0 ? `${item.minutes} min` : "Optional"}
              </span>
            </div>
            <p className="muted">{item.reason}</p>
          </div>
        ))}
      </div>

      {rec.availableMinutes > 0 && rec.priorities.length > 0 && (
        <div className="studio-actions">
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              save(applyRecommendationsToSchedule(plan, rec));
              setAppliedDate(rec.targetDate);
            }}
          >
            {appliedDate === rec.targetDate ? (
              <>
                <Check size={15} /> Scheduled for {rec.targetDate}
              </>
            ) : (
              <>
                <CalendarPlus size={15} /> Apply to {rec.targetDate} Schedule
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
}

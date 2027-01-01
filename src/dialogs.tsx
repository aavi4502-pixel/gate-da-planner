"use client";
import React, { useRef, useState, useEffect } from "react";
import {
  X,
  Plus,
  Trash2,
  Check,
  ExternalLink,
  Play,
  Pause,
  RotateCcw,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { topics, groups, findTopic, pdf, official, schedule } from "./syllabus";
import { Backups } from "./Backups";
import { CloudSyncDialog } from "./CloudSyncDialog";
import { type CloudUser } from "./cloudSync";
import {
  areas,
  budget,
  dayNames,
  restDay,
  duration,
  dateLabel,
  resize,
  total,
  slotArea,
  isDone,
  toggleSession,
  recordScore,
  EXAM,
  type Plan,
  type Schedule,
  type Slot,
  type Entry,
} from "./planner";

export type Modal =
  | { kind: "exam" | "settings" | "backup" | "cloud" }
  | { kind: "log"; mock: boolean; entry?: Entry }
  | { kind: "remove"; mock: boolean; entry: Entry }
  | { kind: "schedule"; date: string; slots: Slot[] }
  | { kind: "focus"; date: string; slots: Slot[]; slot: Slot };
type Props = {
  plan: Plan;
  cal: Schedule;
  today: string;
  save: (p: Plan) => void;
  modal: Modal;
  open: (m: Modal) => void;
  close: () => void;
  onStartDelayedRetry?: (retry: {
    topic: string;
    subject?: string;
    sourceQuestionId?: string;
    interventionId?: string;
  }) => void;
  cloudUser?: CloudUser | null;
  cloudStatus?: string;
  cloudUpdatedAt?: string | null;
  onSyncNow?: () => Promise<void>;
  onRestoreFromCloud?: () => Promise<void>;
};
const uid = () => crypto.randomUUID();
export function StudyDialog(p: Props) {
  const { modal: m, close, save, plan } = p;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    d.showModal();
    return () => {
      d.close();
      document.body.style.overflow = old;
    };
  }, []);
  const title =
    m.kind === "backup"
      ? "Backup & restore"
      : m.kind === "cloud"
        ? "Cloud sync & account"
        : m.kind === "log"
        ? m.entry
          ? "Edit score"
          : "Log score"
        : m.kind === "remove"
          ? "Delete this score?"
          : m.kind === "settings"
            ? "Adjust plan"
            : m.kind === "exam"
              ? "GATE DA 2027"
              : m.kind === "schedule"
                ? "Edit schedule"
                : "Study session";
  return (
    <dialog
      ref={ref}
      aria-labelledby="modalHeading"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      className={m.kind === "schedule" ? "large" : ""}
    >
      <div className="dialogBody">
        <div className="heading">
          <h2 id="modalHeading">{title}</h2>
          <button className="iconBtn" onClick={close} aria-label="Close">
            <X size={21} />
          </button>
        </div>
        {m.kind === "backup" && <Backups {...p} />}
        {m.kind === "cloud" && (
          <CloudSyncDialog
            cloudUser={p.cloudUser ?? null}
            cloudStatus={p.cloudStatus ?? "Signed out"}
            cloudUpdatedAt={p.cloudUpdatedAt ?? null}
            onSyncNow={p.onSyncNow ?? (async () => {})}
            onRestoreFromCloud={p.onRestoreFromCloud ?? (async () => {})}
          />
        )}
        {m.kind === "settings" && <SettingsForm {...p} />}
        {m.kind === "log" && <LogForm {...p} log={m} />}
        {m.kind === "schedule" && <ScheduleForm {...p} data={m} />}
        {m.kind === "focus" && <Focus {...p} data={m} />}
        {m.kind === "remove" && (
          <>
            <p className="muted">
              Remove {m.entry.name} from {dateLabel(m.entry.date)}? This will
              update your targets and history.
            </p>
            <div className="formEnd">
              <button onClick={close} className="btn">
                Cancel
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  const key = m.mock ? "mocks" : "pyqs";
                  save({
                    ...plan,
                    [key]: plan[key].filter((e) => e.id !== m.entry.id),
                  });
                  close();
                }}
              >
                Delete score
              </button>
            </div>
          </>
        )}
        {m.kind === "exam" && (
          <div className="details">
            <span className="badge">Tentative schedule</span>
            <h3>Sunday, 14 February 2027</h3>
            <p>
              IIT Madras lists both DA sessions on the same date. Check your
              admit card for your assigned session.
            </p>
            <div className="times">
              <b>DA1</b>
              <span>9:30 am – 12:30 pm IST</span>
              <b>DA2</b>
              <span>2:30 pm – 5:30 pm IST</span>
            </div>
            <p>
              GATE 2027 exam dates are 6, 7, 13, 14, 20 and 21 February. The DA
              paper has 85 subject marks and 15 General Aptitude marks.
            </p>
            <p className="muted">
              Checked on 25 December 2026. If IIT Madras changes the date,
              update the planning date in Adjust plan.
            </p>
            {plan.exam !== EXAM && (
              <p className="warning">
                Your custom planning date is {dateLabel(plan.exam)}.
              </p>
            )}
            {[
              [schedule, "Official paper schedule"],
              [official + "/important_dates", "Important dates"],
              [pdf("DA"), "DA syllabus PDF"],
              [pdf("GA"), "General Aptitude PDF"],
            ].map(([link, label]) => (
              <a
                key={link}
                className="textlink"
                target="_blank"
                rel="noreferrer"
                href={link}
              >
                {label}
                <ExternalLink size={15} />
              </a>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}
function End({ close, label }: { close: () => void; label: string }) {
  return (
    <div className="formEnd">
      <button className="btn" type="button" onClick={close}>
        Cancel
      </button>
      <button className="btn primary" type="submit">
        {label}
      </button>
    </div>
  );
}
function SettingsForm({ plan: p, save, today, close }: Props) {
  const [goal, setGoal] = useState(p.goal);

  const [error, err] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const stretch = Number(f.get("stretch"));
        if (stretch <= goal) {
          err("Stretch marks must be greater than your target.");
          return;
        }
        const activeDays = f.getAll("weekdays").map(Number);
        if (!activeDays.length) {
          err("Choose at least one study day.");
          return;
        }
        const weekend = f.get("weekend") ? Number(f.get("weekend")) * 60 : null;
        const updated = resize(
          p,
          Number(f.get("hours")) * 60,
          today,
          weekend,
          activeDays,
        );
        save({
          ...updated,
          name: String(f.get("name")).trim(),
          focus: Number(f.get("focus")),
          goal,
          stretch,
          start: String(f.get("start")),
          exam: String(f.get("exam")),
          buffer: Number(f.get("buffer")),
          mockGoal: Number(f.get("mocks")),
          questionGoal: Number(f.get("pyqs")),
        });
        close();
      }}
    >
      <div className="fields">
        <label>
          First name (optional)
          <input
            name="name"
            maxLength={26}
            defaultValue={p.name}
            placeholder="Your name"
          />
        </label>
        <label>
          Focus subject
          <select name="focus" defaultValue={p.focus}>
            <option value={-1}>Maths foundations</option>
            {groups.map((g, i) => (
              <option value={i} key={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        <label>
          Daily hours
          <input
            type="number"
            step=".5"
            min=".5"
            max="16"
            name="hours"
            defaultValue={p.minutes / 60}
            required
          />
        </label>
        <label>
          Weekend hours
          <input
            type="number"
            name="weekend"
            step=".5"
            min=".5"
            max="16"
            placeholder="Same as daily"
            defaultValue={p.weekend ? p.weekend / 60 : ""}
          />
        </label>
        <fieldset className="across dayChoices">
          <legend>Study days</legend>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label key={d}>
              <input
                type="checkbox"
                name="weekdays"
                value={d}
                defaultChecked={p.activeDays.includes(d)}
              />
              <span>{dayNames[d]}</span>
            </label>
          ))}
        </fieldset>
        <label>
          Daily start time (IST)
          <input type="time" name="start" defaultValue={p.start} required />
        </label>
        <label>
          Target marks
          <input
            type="number"
            required
            min="1"
            max="99"
            value={goal || ""}
            onChange={(e) => setGoal(Number(e.target.value))}
          />
        </label>
        <label>
          Stretch marks
          <input
            type="number"
            name="stretch"
            min="2"
            max="100"
            required
            defaultValue={p.stretch}
          />
        </label>
        <label>
          PYQ attempt goal
          <input
            type="number"
            min="0"
            max="9999"
            required
            name="pyqs"
            defaultValue={p.questionGoal}
          />
        </label>
        <label>
          Full mock goal
          <input
            type="number"
            min="0"
            max="100"
            required
            name="mocks"
            defaultValue={p.mockGoal}
          />
        </label>
        <label>
          Planning date
          <input
            type="date"
            name="exam"
            defaultValue={p.exam}
            min="2027-01-01"
            max="2027-12-31"
            required
          />
        </label>
        <label>
          Final revision days
          <input
            type="number"
            name="buffer"
            min="0"
            max="30"
            required
            defaultValue={p.buffer}
          />
        </label>
      </div>
      <p className="note muted">
        DA is tentatively scheduled for{" "}
        <a
          className="textlink"
          href={schedule}
          target="_blank"
          rel="noreferrer"
        >
          14 Feb 2027
        </a>
        . Hours exclude breaks. Future dates you edited override the weekly
        pattern. The plan reserves up to half the remaining days for revision.
      </p>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <End close={close} label="Save plan" />
    </form>
  );
}

function LogForm({
  log,
  plan,
  today,
  save,
  close,
}: Props & { log: Extract<Modal, { kind: "log" }> }) {
  const [mock, mode] = useState(log.mock);
  const [error, err] = useState("");
  const entry = log.entry;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const result = recordScore(plan, f, mock, entry?.id);
        if (typeof result === "string") return err(result);
        save(result);
        close();
      }}
    >
      {!entry && (
        <div className="modes">
          {["PYQ practice", "Mock test"].map((name, i) => (
            <button
              key={name}
              type="button"
              className={mock === !!i ? "active" : ""}
              aria-pressed={mock === !!i}
              onClick={() => {
                mode(!!i);
                err("");
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="fields" key={String(mock)}>
        {mock ? (
          <label className="across">
            Mock name
            <input
              name="name"
              defaultValue={entry?.name || "Mock " + (plan.mocks.length + 1)}
              required
              maxLength={75}
            />
          </label>
        ) : (
          <>
            <label className="across">
              Subject
              <select name="subject" defaultValue={entry?.subject || "Mixed"}>
                {["Mixed", ...groups].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label>
              Paper year
              <select name="year" defaultValue={entry?.year || 2024}>
                {[2024, 2025, 2026].map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          Date
          <input
            type="date"
            name="date"
            required
            min="2024-01-01"
            max={today}
            defaultValue={entry?.date ?? today}
          />
        </label>
        {!mock && (
          <>
            <label>
              Attempted
              <input
                type="number"
                name="attempted"
                placeholder="10"
                min="1"
                max="65"
                required
                defaultValue={entry?.attempted}
              />
            </label>
            <label>
              Correct
              <input
                type="number"
                name="correct"
                placeholder="7"
                min="0"
                max="65"
                required
                defaultValue={entry?.correct}
              />
            </label>
          </>
        )}
        <label>
          {mock ? "Marks out of 100" : "Marks earned"}
          <input
            type="number"
            name="score"
            step="0.01"
            min="-33.34"
            max="100"
            placeholder={mock ? "55.5" : "9.67"}
            required
            defaultValue={entry?.score}
          />
        </label>
        {!mock && (
          <label>
            Maximum marks
            <input
              name="total"
              type="number"
              min="1"
              max="100"
              placeholder="15"
              required
              defaultValue={entry?.total}
            />
          </label>
        )}
        <label className="across">
          Review notes (optional)
          <textarea
            name="notes"
            defaultValue={entry?.notes}
            rows={2}
            maxLength={400}
            placeholder="Which questions should you revisit?"
          />
        </label>
      </div>
      <p className="note muted">
        Enter net marks after penalties. Check off your study session separately
        when you finish it.
      </p>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <End close={close} label={entry ? "Save changes" : "Save score"} />
    </form>
  );
}

function ScheduleForm({
  data,
  plan,
  save,
  close,
}: Props & { data: Extract<Modal, { kind: "schedule" }> }) {
  const { date, slots } = data;
  const [rows, setRows] = useState<Slot[]>(slots);
  const [confirmRest, rest] = useState(false);
  const available = budget(plan, date);
  function patch(i: number, change: Partial<Slot>) {
    setRows(rows.map((s, k) => (k === i ? { ...s, ...change } : s)));
  }
  function shift(i: number, by: number) {
    const next = rows.slice();
    next.splice(i + by, 0, ...next.splice(i, 1));
    setRows(next);
  }
  const minutes = total(rows);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!rows.length || minutes > 1440 || rows.some((r) => !r.title.trim()))
          return;
        save({ ...plan, sessions: { ...plan.sessions, [date]: rows } });
        close();
      }}
    >
      <div className="summary">
        <b>{dateLabel(date)}</b>
        <span>
          {duration(minutes)} planned · {duration(available)} available
        </span>
      </div>
      <p className="muted note">
        Adjust this day only. Linked sessions check off syllabus topics. Pick a
        custom session to write your own task.
      </p>
      {!rows.length && (
        <p className="note">
          This is a rest day. Add a session to study on this date.
        </p>
      )}
      {rows.map((r, i) => (
        <div className="editRow" key={r.id}>
          <div className="move">
            <button
              type="button"
              aria-label={"Move up " + r.title}
              className="iconBtn"
              disabled={i === 0}
              onClick={() => shift(i, -1)}
            >
              <ChevronUp size={17} />
            </button>
            <button
              type="button"
              aria-label={"Move down " + r.title}
              className="iconBtn"
              disabled={i === rows.length - 1}
              onClick={() => shift(i, 1)}
            >
              <ChevronDown size={17} />
            </button>
          </div>
          <div>
            <select
              aria-label={"Session " + (i + 1) + " topic"}
              value={
                r.links.length > 1
                  ? "bundle"
                  : (r.links[0] ?? "custom" + r.category)
              }
              onChange={(e) => {
                const value = e.target.value;
                if (value.startsWith("custom"))
                  patch(i, {
                    links: [],
                    category: Number(value.slice(6)),
                    title: r.title,
                    checked: false,
                  });
                else {
                  const t = findTopic(value);
                  if (t)
                    patch(i, {
                      links: [t.id],
                      title: t.title,
                      category: slotArea(t.subject),
                      checked: false,
                    });
                }
              }}
            >
              {r.links.length > 1 && <option value="bundle">{r.title}</option>}
              <optgroup label="Custom session">
                {areas.map((name, k) => (
                  <option key={k} value={"custom" + k}>
                    Custom · {name}
                  </option>
                ))}
              </optgroup>
              {groups.map((g, k) => (
                <optgroup key={g} label={g}>
                  {topics
                    .filter((t) => t.subject === k)
                    .map((t) => (
                      <option value={t.id} key={t.id}>
                        {t.title}
                        {plan.done[t.id] ? " ✓" : ""}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            {!r.links.length && (
              <input
                aria-label={"Task " + (i + 1)}
                value={r.title}
                maxLength={95}
                placeholder="Task name"
                required
                pattern=".*\S.*"
                onChange={(e) => patch(i, { title: e.target.value })}
              />
            )}
          </div>
          <label>
            <input
              type="number"
              aria-label={"Minutes for session " + (i + 1)}
              min={1}
              max={960}
              value={r.minutes || ""}
              required
              onChange={(e) => patch(i, { minutes: Number(e.target.value) })}
            />{" "}
            min
          </label>
          <button
            className="iconBtn delete"
            type="button"
            disabled={rows.length === 1}
            aria-label={"Remove " + r.title}
            onClick={() => setRows(rows.filter((s) => s.id !== r.id))}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <div className="rowbtns">
        <button
          type="button"
          className="textlink"
          disabled={rows.length >= 12}
          onClick={() =>
            setRows([
              ...rows,
              { id: uid(), category: 4, title: "", links: [], minutes: 30 },
            ])
          }
        >
          <Plus size={16} />
          Add session
        </button>
        {!!plan.sessions[date] && (
          <button
            type="button"
            className="textlink"
            onClick={() => {
              const sessions = { ...plan.sessions };
              delete sessions[date];
              save({ ...plan, sessions });
              close();
            }}
          >
            Restore default
          </button>
        )}
      </div>
      {minutes > available && (
        <p className="warning">
          {minutes > 1440
            ? "A day cannot exceed 24 hours."
            : "This day exceeds your daily budget by " +
              duration(minutes - available) +
              ". Saving will override the daily budget for this date."}
        </p>
      )}
      {rows.length > 0 && <End close={close} label="Save schedule" />}
      {slots.some((s) => !isDone(plan, s)) &&
        (!confirmRest ? (
          <button
            className="textlink skip"
            type="button"
            onClick={() => rest(true)}
          >
            Take this day off
          </button>
        ) : (
          <div className="warning">
            Completed sessions will stay. Unfinished syllabus topics will return
            to the queue. Other custom tasks on this date will be removed.
            <div className="formEnd">
              <button type="button" className="btn" onClick={() => rest(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  save(restDay(plan, date, slots));
                  close();
                }}
              >
                Confirm day off
              </button>
            </div>
          </div>
        ))}
    </form>
  );
}

function Focus({
  data,
  plan,
  save,
  close,
  today,
  open,
  onStartDelayedRetry,
}: Props & { data: Extract<Modal, { kind: "focus" }> }) {
  const { date, slot: s, slots } = data;
  const [end, setEnd] = useState(0),
    [sec, left] = useState(s.minutes * 60);
  const done = isDone(plan, s);
  useEffect(() => {
    if (!end) return;
    const tick = () => {
      const n = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      left(n);
      if (!n) setEnd(0);
    };
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [end]);
  const custom = [
    "Work through one concept, then solve an example without notes.",
    "Trace a worked example, then try a timed problem.",
    "Attempt a set from a previous DA paper. Check it with the official answer key and record the marks.",
    "Try a timed set and review any slow solutions.",
    "Rework questions you missed and write down the key formula or step.",
    "Take a timed test. Save your score after applying penalties.",
  ];
  return (
    <div className="details">
      <span className="badge">
        {areas[s.category]} · {duration(s.minutes)}
      </span>
      {s.links.length ? (
        s.links.map((id) => (
          <div key={id}>
            <h3>{findTopic(id)?.title}</h3>
            <p>{findTopic(id)?.detail}</p>
          </div>
        ))
      ) : (
        <>
          <h3>{s.title}</h3>
          <p>{custom[s.category]}</p>
        </>
      )}
      {[2, 5].includes(s.category) && (
        <a
          className="textlink"
          target="_blank"
          rel="noreferrer"
          href={
            official + (s.category === 2 ? "/download" : "/mock_test_links")
          }
        >
          {s.category === 2
            ? "Official question papers"
            : "Official mock tests"}
          <ExternalLink size={16} />
        </a>
      )}
      {date === today && !done && (
        <div className="timer">
          <strong>
            {Math.floor(sec / 60)
              .toString()
              .padStart(2, "0")}
            :{String(sec % 60).padStart(2, "0")}
          </strong>
          <div>
            <button
              className="btn"
              disabled={!sec}
              onClick={() => setEnd(end ? 0 : Date.now() + sec * 1000)}
            >
              {end ? <Pause /> : <Play />}
              {end
                ? "Pause"
                : !sec
                  ? "Time’s up"
                  : sec === s.minutes * 60
                    ? "Start timer"
                    : "Resume"}
            </button>
            <button
              className="iconBtn"
              aria-label="Reset timer"
              onClick={() => {
                setEnd(0);
                left(s.minutes * 60);
              }}
            >
              <RotateCcw size={17} />
            </button>
          </div>
          <small>Keep this session open while timing.</small>
        </div>
      )}
      {(s.interventionId || s.retryTopic) && onStartDelayedRetry && (
        <div className="formEnd">
          <button
            className="btn primary"
            onClick={() => {
              onStartDelayedRetry({
                topic: s.retryTopic ?? s.title.replace(/^Revise\s+/i, ""),
                subject: s.retrySubject,
                sourceQuestionId: s.sourceQuestionId,
                interventionId: s.interventionId,
              });
              close();
            }}
          >
            <Play size={16} />
            Start Scheduled Retry
          </button>
        </div>
      )}
      {date === today && (
        <div className="formEnd">
          {[2, 5].includes(s.category) && (
            <button
              className="btn"
              onClick={() => open({ kind: "log", mock: s.category === 5 })}
            >
              Log score
            </button>
          )}
          <button
            className="btn primary"
            onClick={() => {
              save(toggleSession(plan, date, slots, s.id));
              close();
            }}
          >
            <Check />
            {done ? "Mark incomplete" : "Complete session"}
          </button>
        </div>
      )}
    </div>
  );
}

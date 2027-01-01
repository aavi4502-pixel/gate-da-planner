"use client";
import React, { useState, useEffect, useMemo } from "react";
import { MockStudio } from "./MockStudioView";
import { MockAnalytics } from "./MockAnalyticsView";
import { LearningOutcomes } from "./LearningOutcomesView";
import { ExperimentMode } from "./ExperimentModeView";
import { StudyRecommendations } from "./StudyRecommendationsView";
import { WeeklyAdaptiveView } from "./WeeklyAdaptiveView";
import { WeeklyProgressReviewView } from "./WeeklyProgressReviewView";
import { MonthlyProgressView } from "./MonthlyProgressView";
import { StudyStreakView } from "./StudyStreakView";
import {
  LayoutDashboard,
  CalendarDays,
  BookOpen,
  ClipboardCheck,
  ChartNoAxesCombined,
  Settings2,
  Plus,
  Settings,
  Sun,
  Sunrise,
  Moon,
  Target,
  Clock3,
  CalendarClock,
  Info,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Check,
  Play,
  Sigma,
  CodeXml,
  NotebookPen,
  Cloud,
  Lightbulb,
  RotateCcw,
  Timer,
  Minus,
  HardDrive,
  Download,
  Coffee,
  BookOpenCheck,
  FileQuestion,
  ChartColumn,
  ExternalLink,
  Search,
  ChevronDown,
  Trash2,
  CircleCheck,
  AlarmClock,
  TriangleAlert,
} from "lucide-react";
import {
  topics,
  groups,
  colors,
  fullNames,
  pdf,
  official,
  papers,
} from "./syllabus";
import {
  areas,
  budget,
  weekendDay,
  subjectStats,
  slotInfo,
  shades,
  dateLabel,
  duration,
  hours,
  todayIST,
  latestMockEntry,
  add,
  total,
  build,
  isDone,
  resize,
  toggleSession,
  countQ,
  pct,
  qAccuracy,
  clock,
  EXAM,
  type Plan,
  type Schedule,
  type Slot,
  type Entry,
} from "./planner";
import { useProgress } from "./storage";
import { StudyDialog, type Modal } from "./dialogs";

const tabs = [
  "Overview",
  "Study plan",
  "Syllabus",
  "PYQ practice",
  "Mock tests",
];
const anchors = ["overview", "plan", "syllabus", "pyq", "mocks"];
const navIcons = [
  LayoutDashboard,
  CalendarDays,
  BookOpen,
  ClipboardCheck,
  ChartNoAxesCombined,
];
const icons = [Sigma, CodeXml, NotebookPen, Lightbulb, RotateCcw, Timer];
const dayFormat = {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
} as const;
type Common = {
  plan: Plan;
  cal: Schedule;
  today: string;
  save: (p: Plan) => void;
  open: (m: Modal) => void;
};
const newEntry = (mock: boolean): Modal => ({ kind: "log", mock });
function LinkOut({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a href={href} className="textlink" rel="noreferrer" target="_blank">
      {children}
      <ExternalLink size={15} />
    </a>
  );
}

export default function Desk() {
  const {
    plan,
    status,
    ready,
    save,
    retry,
    reload,
    cloudUser,
    cloudStatus,
    cloudUpdatedAt,
    syncNow,
    restoreFromCloud,
  } = useProgress();
  const [page, go] = useState(0);
  const [now, time] = useState(0);
  const [chosen, pick] = useState("");
  const [expanded, expand] = useState<number | null>(null);
  const [modal, open] = useState<Modal | null>(null);
  const [revisionReq, setRevisionReq] = useState<{
    topic: string;
    subject?: string;
    sourceQuestionId?: string;
    followUpQuestionId?: string;
    interventionId?: string;
    experimentId?: string;
    reliableTiming?: boolean;
    nonce: number;
  } | null>(null);
  useEffect(() => {
    const route = () => {
      go(Math.max(0, anchors.indexOf(location.hash.slice(1))));
      window.scrollTo(0, 0);
      open(null);
    };
    route();
    window.addEventListener("hashchange", route);
    time(Date.now());
    const id = window.setInterval(() => time(Date.now()), 15000);
    return () => {
      window.removeEventListener("hashchange", route);
      clearInterval(id);
    };
  }, []);
  const today = todayIST(now);
  const hour = new Date(now + 19800000).getUTCHours();
  const cal = useMemo(
    () => (now ? build(plan, today) : null),
    [plan, today, !!now],
  );
  const tab = (p: number) => {
    location.hash = anchors[p];
    go(p);
    window.scrollTo(0, 0);
  };
  const subject = (s: number | null) => {
    expand(s);
    tab(2);
  };
  if (!ready || !cal)
    return (
      <div className="loading">
        <img src="/favicon.svg" width={50} alt="GATE DA" />
        <span>Opening your study desk…</span>
      </div>
    );
  const props = { plan, cal, today, save, open };
  const date =
    page === 1 && chosen >= today && chosen < plan.exam ? chosen : today;
  const slots = cal.days ? cal.sessions[date] : [];
  const Greeting = hour < 12 ? Sunrise : hour < 18 ? Sun : Moon;
  const adjust = () => open({ kind: "settings" });
  const header = (
    <header>
      <div className="wrap topbar">
        <a className="brand" href="#overview">
          <img src="/favicon.svg" width="39" height="37" alt="" />
          GATE DA <span>2027</span>
        </a>
        <nav aria-label="Study dashboard">
          {tabs.map((name, i) => {
            const Icon = navIcons[i];
            return (
              <a
                key={name}
                href={"#" + anchors[i]}
                aria-current={page === i ? "page" : undefined}
                onClick={() => {
                  if (i === 1) pick(today);
                  if (i === 2) expand(null);
                }}
              >
                <Icon size={18} />
                <span className="wide">{name}</span>
                <span className="narrow">
                  {["Home", "Plan", "Syllabus", "PYQs", "Mocks"][i]}
                </span>
              </a>
            );
          })}
        </nav>
        <div className="account">
          <button className="iconBtn" aria-label="Settings" onClick={adjust}>
            <Settings size={21} />
          </button>
          <button
            className="iconBtn download"
            aria-label="Backup and restore"
            title="Backup and restore"
            onClick={() => open({ kind: "backup" })}
          >
            <Download size={21} />
          </button>
        </div>
      </div>
    </header>
  );
  return (
    <>
      {header}
      <main className="wrap">
        {(status === "Unsaved" || status === "Conflict") && (
          <div role="alert" className="warning error">
            <TriangleAlert />
            {status === "Conflict"
              ? "Another tab changed this plan. Export your current work before reloading."
              : "Browser storage is unavailable or unreadable. Export a backup before leaving."}
            <button className="btn" onClick={() => open({ kind: "backup" })}>
              Backup
            </button>
            <button
              className="btn"
              onClick={status === "Conflict" ? reload : retry}
            >
              {status === "Conflict" ? "Load newer plan" : "Retry save"}
            </button>
          </div>
        )}
        <div key={page} className="viewStage">
          <section className="intro">
          <div>
            <h1>
              {page === 0 ? (
                <>
                  Good{" "}
                  {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}
                  {plan.name ? ", " + plan.name : ""}{" "}
                  <Greeting className="sun" size={30} />
                </>
              ) : (
                tabs[page]
              )}
            </h1>
            <p>
              {page === 0 ? (
                <>
                  <CalendarDays size={16} />
                  {dateLabel(today, dayFormat)}
                </>
              ) : (
                [
                  "",
                  "Choose a date to review or customize your sessions.",
                  "Track the seven DA sections and General Aptitude.",
                  "Previous-year questions from GATE DA 2024–2026.",
                  "Track full-length tests against your target of " +
                    plan.goal +
                    "–" +
                    plan.stretch +
                    "+ marks.",
                ][page]
              )}
            </p>
          </div>
          <div className="actions">
            {page <= 1 && (
              <button className="btn" onClick={adjust}>
                <Settings2 />
                Adjust plan
              </button>
            )}
            {page === 1 ? (
              <button
                className="btn primary"
                onClick={() => open({ kind: "schedule", date, slots })}
                disabled={!cal.days}
              >
                <Pencil />
                Edit schedule
              </button>
            ) : page === 2 ? (
              <>
                <LinkOut href={pdf("DA")}>DA syllabus</LinkOut>
                <LinkOut href={pdf("GA")}>GA syllabus</LinkOut>
              </>
            ) : (
              <button
                className="btn primary"
                onClick={() => open(newEntry(page === 4))}
              >
                <Plus />
                {page === 0
                  ? "Log score"
                  : page === 3
                    ? "Log practice"
                    : "Log mock"}
              </button>
            )}
          </div>
        </section>
        {page === 0 && (
          <section className="banner" aria-label="Exam summary">
            <div className="facts">
              <button onClick={() => open({ kind: "exam" })} className="fact">
                <span>
                  <CalendarClock />
                  Exam countdown
                </span>
                <strong>
                  {!cal.days ? (
                    today === plan.exam ? (
                      "Today"
                    ) : (
                      "Ended"
                    )
                  ) : (
                    <>
                      {cal.days}{" "}
                      <small>{cal.days === 1 ? "day" : "days"} left</small>
                    </>
                  )}
                </strong>
                <span className="foot">
                  {dateLabel(plan.exam)}
                  {plan.exam === EXAM ? " · Tentative" : " · Custom"}
                  <Info size={14} />
                </span>
              </button>
              <button className="fact" onClick={adjust}>
                <span>
                  <Target />
                  Target score
                </span>
                <strong>
                  {plan.goal}–{plan.stretch}+
                </strong>
                <span className="foot">Out of 100 marks</span>
              </button>
              <button className="fact" onClick={() => tab(1)}>
                <span>
                  <Clock3 />
                  Study time left
                </span>
                <strong>
                  {hours(cal.minutes)} <small>hrs</small>
                </strong>
                <span className="foot">
                  {cal.studyDays} study {cal.studyDays === 1 ? "day" : "days"}{" "}
                  left
                </span>
              </button>
            </div>
          </section>
        )}
        {page === 1 && cal.days > 0 && (
          <DayPicker today={today} date={date} exam={plan.exam} pick={pick} />
        )}
        {page <= 1 && (
          <>
            {cal.days > 0 && !slots.length ? (
              <section className="card rest">
                <span className="tile c0">
                  <Coffee size={23} />
                </span>
                <div>
                  <h2>
                    Rest day ·{" "}
                    {dateLabel(date, { day: "numeric", month: "short" })}
                  </h2>
                  <p className="muted">
                    Your targets already account for this day off.
                  </p>
                </div>
                <button
                  className="btn"
                  onClick={() => open({ kind: "schedule", date, slots })}
                >
                  Edit schedule
                </button>
              </section>
            ) : cal.days > 0 ? (
              <div className="grid">
                <Day
                  {...props}
                  date={date}
                  slots={slots}
                  detailed={page === 1}
                />
                <Breakdown {...props} slots={slots} date={date} />
              </div>
            ) : (
              <section className="card end">
                <h2>
                  {today === plan.exam
                    ? "It’s exam day."
                    : "The planned study period has ended."}
                </h2>
                <p>Your practice and syllabus records are still available.</p>
                <button
                  className="textlink"
                  onClick={() => open({ kind: "exam" })}
                >
                  Exam details
                </button>
              </section>
            )}
            <div className="grid">
              {page === 0 ? (
                <SubjectChart plan={plan} subject={subject} />
              ) : (
                <Timeline {...props} date={date} pick={pick} />
              )}
              <Targets
                {...props}
                detail={page === 1}
                navigate={() => {
                  pick("");
                  tab(1);
                }}
              />
            </div>
            {page === 0 && (
              <div className="grid">
                <section className="card">
                  <div className="heading">
                    <h2>Mock scores</h2>
                    <button className="textlink" onClick={() => tab(4)}>
                      All mocks
                    </button>
                  </div>
                  <Trend plan={plan} start={() => open(newEntry(true))} />
                </section>
                <section className="card">
                  <div className="heading">
                    <h2>PYQ practice</h2>
                    <button className="textlink" onClick={() => tab(3)}>
                      View practice
                    </button>
                  </div>
                  <div className="largeNum">
                    {countQ(plan)}{" "}
                    <small>/ {plan.questionGoal} questions</small>
                  </div>
                  <Bar value={pct(countQ(plan), plan.questionGoal)} />
                  <p className="muted spaced">
                    {plan.pyqs.length
                      ? qAccuracy(plan.pyqs) +
                        " accuracy across " +
                        plan.pyqs.length +
                        " logs"
                      : "Log a set to track your accuracy."}
                  </p>
                  <button className="btn" onClick={() => open(newEntry(false))}>
                    <Plus />
                    Log practice
                  </button>
                </section>
              </div>
            )}
            <StudyRecommendations plan={plan} today={today} save={save} />
            {page === 0 && <StudyStreakView plan={plan} today={today} />}
            {page === 0 && <MonthlyProgressView plan={plan} today={today} />}
            {page === 1 && (
              <>
                <WeeklyAdaptiveView plan={plan} today={today} save={save} />
                <WeeklyProgressReviewView
                  plan={plan}
                  today={today}
                  save={save}
                  onStartRevision={(topic) => {
                    if (topic) {
                      setRevisionReq({ topic, nonce: Date.now() });
                    }
                    location.hash = "#mocks";
                    go(4);
                  }}
                />
              </>
            )}
          </>
        )}
        {page === 2 && (
          <Syllabus {...props} expanded={expanded} expand={expand} />
        )}
        {page === 4 && (
          <>
            <MockStudio
              plan={plan}
              today={today}
              save={save}
              externalRevision={revisionReq}
              onPrefillMock={(attempt) =>
                open({
                  kind: "log",
                  mock: true,
                  entry: {
                    id: attempt.id,
                    date: attempt.date,
                    name: attempt.title.slice(0, 100),
                    score: attempt.projectedScore,
                    notes: `Projected ${attempt.projectedScore}/100 | Raw ${attempt.rawMarks}/${attempt.maxMarks}`,
                  },
                })
              }
            />
            <MockAnalytics
              plan={plan}
              today={today}
              onGenerateRevision={(topic) =>
                setRevisionReq({ topic, nonce: Date.now() })
              }
            />
            <ExperimentMode
              plan={plan}
              today={today}
              save={save}
              onLaunchFollowUp={(req) =>
                setRevisionReq({ ...req, nonce: Date.now() })
              }
            />
            <LearningOutcomes plan={plan} today={today} save={save} />
          </>
        )}
        {page > 2 && <Scores {...props} mock={page === 4} />}
        </div>
        <footer>
          <span aria-live="polite">
            <HardDrive size={16} />
            {status === "Saved"
              ? "Saved in this browser"
              : status === "Ready"
                ? "Stored in this browser"
                : status}
          </span>
          <button className="textlink" onClick={() => open({ kind: "backup" })}>
            Backup & restore
          </button>
          <button className="textlink" onClick={() => open({ kind: "cloud" })}>
            <Cloud size={15} />
            {cloudUser ? `Cloud (${cloudStatus})` : "Cloud sync"}
          </button>
          <button className="textlink" onClick={() => open({ kind: "exam" })}>
            Exam details & official links
            <Info size={15} />
          </button>
        </footer>
      </main>
      {modal && (
        <StudyDialog
          {...props}
          modal={modal}
          close={() => open(null)}
          cloudUser={cloudUser}
          cloudStatus={cloudStatus}
          cloudUpdatedAt={cloudUpdatedAt}
          onSyncNow={syncNow}
          onRestoreFromCloud={restoreFromCloud}
          onStartDelayedRetry={(retry) => {
            setRevisionReq({ ...retry, nonce: Date.now() });
            location.hash = "#mocks";
            go(4);
          }}
          key={modal.kind}
        />
      )}
    </>
  );
}

function DayPicker({
  today,
  date,
  exam,
  pick,
}: {
  today: string;
  date: string;
  exam: string;
  pick: (d: string) => void;
}) {
  const num = Math.round((+new Date(date) - +new Date(today)) / 86400000);
  const start = add(today, Math.floor(num / 7) * 7);
  return (
    <div className="week card">
      <button
        aria-label="Previous week"
        className="iconBtn"
        disabled={start === today}
        onClick={() => pick(add(start, -7))}
      >
        <ChevronLeft />
      </button>
      <div className="weekDates">
        {Array.from({ length: 7 }, (_, i) => {
          const d = add(start, i);
          return (
            <button
              key={d}
              className={d === date ? "selected" : ""}
              disabled={d >= exam}
              aria-label={dateLabel(d)}
              onClick={() => pick(d)}
            >
              <small>
                {d === today ? "Today" : dateLabel(d, { weekday: "short" })}
              </small>
              <b>{dateLabel(d, { day: "numeric" })}</b>
            </button>
          );
        })}
      </div>
      <button
        aria-label="Next week"
        className="iconBtn"
        disabled={add(start, 7) >= exam}
        onClick={() => pick(add(start, 7))}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
function Day({
  date,
  slots,
  plan,
  save,
  open,
  today,
  detailed,
}: Common & { date: string; slots: Slot[]; detailed: boolean }) {
  const completed = slots.filter((s) => isDone(plan, s));
  const [h, m] = plan.start.split(":").map(Number);
  let t = h * 60 + m;
  return (
    <section className="card agenda">
      <div className="heading">
        <h2>
          {detailed
            ? dateLabel(date, {
                weekday: "short",
                day: "numeric",
                month: "long",
              })
            : "Today’s plan"}
        </h2>
        {detailed ? (
          <button
            className="textlink"
            onClick={() => open({ kind: "settings" })}
          >
            <AlarmClock size={16} />
            Starts {clock(t)}
          </button>
        ) : (
          <button
            className="textlink"
            onClick={() => open({ kind: "schedule", date, slots })}
          >
            <Pencil size={15} />
            Edit schedule
          </button>
        )}
      </div>
      <div className="summary">
        <span>
          {completed.length} of {slots.length} sessions complete
        </span>
        <span>
          {duration(total(completed))} / {duration(total(slots))}
        </span>
      </div>
      <Bar value={pct(total(completed), total(slots))} />
      {slots.map((s) => {
        const done = isDone(plan, s),
          Icon = icons[s.category];
        const start = t;
        t += s.minutes + 10;
        const focus = () => open({ kind: "focus", slot: s, slots, date });
        return (
          <div key={s.id} className={"slot " + (done ? "done" : "")}>
            <label className="check">
              <input
                type="checkbox"
                checked={done}
                disabled={date > today}
                aria-label={"Complete " + s.title}
                onChange={() => save(toggleSession(plan, date, slots, s.id))}
              />
              <span>
                <Check size={15} strokeWidth={3} />
              </span>
            </label>
            <button className="slotMain" onClick={focus}>
              <span className={"tile c" + s.category}>
                <Icon size={22} />
              </span>
              <span>
                <b>{s.title}</b>
                <small>
                  {detailed ? clock(start) + " · " : ""}
                  {slotInfo(s)}
                </small>
              </span>
            </button>
            <span className="duration">{duration(s.minutes)}</span>
            <button
              className="play"
              aria-label={"Open " + s.title}
              onClick={focus}
            >
              {date > today ? (
                <Info size={16} />
              ) : done ? (
                <CircleCheck size={19} />
              ) : (
                <Play fill="currentColor" strokeWidth={1} size={15} />
              )}
            </button>
          </div>
        );
      })}
      {detailed && (
        <p className="muted note">
          {date > today
            ? "Preview only. You can mark sessions on the study day. "
            : ""}
          Includes 10-minute breaks between sessions. Checking a linked session
          completes its syllabus topics.
        </p>
      )}
    </section>
  );
}
function Breakdown({
  plan,
  slots,
  date,
  today,
  save,
  open,
}: Common & { slots: Slot[]; date: string }) {
  const mins = total(slots);
  const data = areas
    .map((label, i) => ({
      label,
      i,
      m: total(slots.filter((s) => s.category === i)),
    }))
    .filter((row) => row.m);
  let offset = 0;
  const weekend = weekendDay(date) && plan.weekend !== null;
  const amount = weekend ? plan.weekend! : plan.minutes;
  const change = (delta: number) =>
    save(
      weekend
        ? resize(plan, plan.minutes, today, amount + delta)
        : resize(plan, amount + delta, today),
    );
  return (
    <section className="card split">
      <div className="heading">
        <h2>Daily time split</h2>
        <button
          className="info iconBtn"
          aria-label="About study time"
          onClick={() => open({ kind: "settings" })}
        >
          <Info size={18} />
        </button>
      </div>
      <div className="allocation">
        <div className="donut">
          <svg
            viewBox="0 0 120 120"
            role="img"
            aria-label={"Planned time " + duration(mins)}
          >
            {data.map(({ i, m }) => {
              const start = offset;
              offset += (m / mins) * 100;
              const width = Math.max(
                0.1,
                offset - start - (data.length === 1 ? 0 : 0.85),
              );
              return (
                <circle
                  key={i}
                  cx={60}
                  cy={60}
                  r={51}
                  fill="none"
                  pathLength={100}
                  stroke={shades[i]}
                  strokeWidth={16}
                  strokeDasharray={width + " " + (100 - width)}
                  strokeDashoffset={-start}
                  transform="rotate(-90 60 60)"
                >
                  <title>
                    {areas[i]} · {duration(m)}
                  </title>
                </circle>
              );
            })}
          </svg>
          <div>
            <strong>{duration(mins)}</strong>
            <small>{date === today ? "Today" : "Planned"}</small>
          </div>
        </div>
        <div className="legend">
          {data.map(({ label, i, m }) => (
            <div key={i}>
              <i style={{ background: shades[i] }} />
              <span>{label}</span>
              <b>{duration(m)}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="daily">
        <span>{weekend ? "Weekend hours" : "Daily study hours"}</span>
        <div className="stepper">
          <button
            aria-label="Decrease daily study hours"
            disabled={amount <= 30}
            onClick={() => change(-30)}
          >
            <Minus size={17} />
          </button>
          <output>{hours(amount)} h</output>
          <button
            aria-label="Increase daily study hours"
            disabled={amount >= 960}
            onClick={() => change(30)}
          >
            <Plus size={17} />
          </button>
        </div>
      </div>
      <div className="hint">
        <Lightbulb size={19} />
        <span>
          {mins !== budget(plan, date) ? (
            "This date has a custom schedule. Your hours apply to automatic days."
          ) : data.some((x) => x.i === 5) ? (
            "Use the exam time limit, then review errors."
          ) : plan.focus >= 0 ? (
            "Current focus · " + groups[plan.focus]
          ) : data[0]?.i === 0 ? (
            <>
              <b>{pct(data[0].m, mins)}% of your time</b> goes to maths
              fundamentals.
            </>
          ) : (
            "A short day combines one focused lesson with practice."
          )}
        </span>
      </div>
    </section>
  );
}

function Bar({ value, color }: { value: number; color?: string }) {
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label="Progress"
      aria-valuenow={Math.min(100, value)}
      aria-valuemax={100}
    >
      <i
        style={{ width: Math.min(100, value) + "%", backgroundColor: color }}
      />
    </div>
  );
}
function SubjectChart({
  plan,
  subject,
}: {
  plan: Plan;
  subject: (i: number | null) => void;
}) {
  const n = topics.filter((t) => plan.done[t.id]).length;
  return (
    <section className="card subjects">
      <div className="heading">
        <h2>Subject progress</h2>
        <button className="textlink" onClick={() => subject(null)}>
          View syllabus
        </button>
      </div>
      <p className="muted">
        {n} of {topics.length} topics complete · {pct(n, topics.length)}%
        overall
      </p>
      {groups.map((g, i) => {
        const ts = topics.filter((t) => t.subject === i),
          num = ts.filter((t) => plan.done[t.id]).length;
        const value = pct(num, ts.length);
        return (
          <button key={g} className="subject" onClick={() => subject(i)}>
            <span>
              <i style={{ backgroundColor: colors[i] }} />
              {g}
            </span>
            <Bar value={value} color={colors[i]} />
            <b>{value}%</b>
          </button>
        );
      })}
    </section>
  );
}
function Timeline({
  cal,
  date,
  pick,
}: Common & { date: string; pick: (s: string) => void }) {
  const index = cal.dates.indexOf(date);
  const dates = cal.dates.slice(Math.max(0, index), Math.max(0, index) + 7);
  return (
    <section className="card timeline">
      <div className="heading">
        <h2>Upcoming sessions</h2>
      </div>
      {!dates.length && <p className="muted">No further study days planned.</p>}
      {dates.map((d) => (
        <button
          key={d}
          onClick={() => {
            pick(d);
            window.scrollTo(0, 0);
          }}
        >
          <b>{dateLabel(d, { day: "numeric", month: "short" })}</b>
          <span>
            {cal.sessions[d]
              .slice(0, 2)
              .map((s) => s.title)
              .join(" · ") || "Rest day"}
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
    </section>
  );
}
function Targets({
  plan,
  cal,
  detail,
  open,
  navigate,
}: Common & { detail: boolean; navigate: () => void }) {
  const rows = [
    [
      BookOpenCheck,
      "Topics this week",
      cal.weekTopics,
      "in " + cal.weekHours + " study hours",
    ],
    [
      FileQuestion,
      "Next PYQ set",
      cal.todayQs,
      cal.remainingQ + " attempts left",
    ],
    [
      Timer,
      "Full mocks left",
      cal.remainingMocks,
      cal.nextMock
        ? "Next on " +
          dateLabel(cal.nextMock, { day: "numeric", month: "short" })
        : cal.remainingMocks
          ? "No available slot"
          : "Goal reached",
    ],
    [
      Clock3,
      "Time per new topic",
      cal.perTopic + "m",
      cal.left.length + " topics left",
    ],
  ] as const;
  return (
    <section className="card targets">
      <div className="heading">
        <h2>Study targets</h2>
        <button
          className="textlink"
          onClick={detail ? () => open({ kind: "settings" }) : navigate}
        >
          {detail ? "Adjust" : "View plan"}
        </button>
      </div>
      <p className="muted">Updated with your time and progress</p>
      {rows.map(([Icon, label, value, desc]) => (
        <div className="targetRow" key={label}>
          <span className="tile c0">
            <Icon size={21} />
          </span>
          <div>
            <b>{label}</b>
            <small>{desc}</small>
          </div>
          <strong>{value}</strong>
        </div>
      ))}
      {!!cal.days &&
        !!(
          cal.unscheduled ||
          cal.shortMocks ||
          cal.remainingQ * 3 > cal.qMinutes ||
          (cal.left.length && cal.perTopic < 30)
        ) && (
          <div className="warning">
            {cal.unscheduled > 0 && (
              <p>
                {cal.unscheduled} topics won’t fit at the current pace. Reduce
                revision days or prioritize high-priority topics.
              </p>
            )}
            {cal.shortMocks > 0 && (
              <p>
                {cal.shortMocks} mocks need a free 3-hour block. Increase daily
                hours or reduce your mock goal.
              </p>
            )}
            {cal.qMinutes < cal.remainingQ * 3 && (
              <p>
                Fewer than 3 minutes per question. Allow more practice time or
                lower your goal.
              </p>
            )}
            {cal.left.length > 0 && cal.perTopic < 30 && (
              <p>Less than 30 minutes per topic. Consider adding study time.</p>
            )}
          </div>
        )}
      {detail && (
        <p className="note muted">
          Targets use uncompleted sessions from today until the day before the
          exam. Up to {cal.buffer} final days go to revision and mocks. Weekly
          targets cover the next seven days. Topic times are averages over the
          remaining study blocks.
        </p>
      )}
    </section>
  );
}

function Syllabus({
  plan,
  save,
  expanded,
  expand,
  cal,
}: Common & { expanded: number | null; expand: (n: number | null) => void }) {
  const [filter, setFilter] = useState("All topics");
  const [query, search] = useState("");
  const count = topics.length - cal.left.length;
  const view = topics.filter(
    (t) =>
      (fullNames[t.subject] + " " + t.title + " " + t.detail)
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (filter === "All topics" ||
        (filter === "High priority"
          ? t.priority === "High"
          : filter === "Completed"
            ? plan.done[t.id]
            : !plan.done[t.id])),
  );
  return (
    <section className="card syllabus">
      <div className="courseIntro">
        <div>
          <h2>
            {count} of {topics.length} topics complete
          </h2>
          <p className="muted">
            DA carries 85 marks and General Aptitude carries 15. Priority is a
            study suggestion. IIT Madras does not assign these labels.
          </p>
        </div>
        <div className="filters">
          <label>
            <Search size={18} />
            <input
              value={query}
              placeholder="Search topics"
              type="search"
              aria-label="Search topics"
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter topics"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {["All topics", "High priority", "Remaining", "Completed"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
        </div>
      </div>
      <Bar value={pct(count, topics.length)} />
      {!view.length && <p className="empty">No topics match this filter.</p>}
      {groups.map((g, i) => {
        const all = topics.filter((t) => t.subject === i),
          list = view.filter((t) => t.subject === i),
          done = all.filter((t) => plan.done[t.id]).length;
        if (!list.length) return null;
        const shown = expanded === i || !!query.trim();
        return (
          <section key={g} className="course">
            <button
              className="courseTitle"
              aria-expanded={shown}
              onClick={() => {
                if (query.trim()) search("");
                expand(shown ? null : i);
              }}
            >
              <i style={{ background: colors[i] }} />
              <b>{fullNames[i]}</b>
              <Bar value={pct(done, all.length)} color={colors[i]} />
              <span>
                {done}/{all.length}
              </span>
              <ChevronDown className={shown ? "rotated" : ""} size={19} />
            </button>
            {shown &&
              list.map((t) => (
                <label className="topic" key={t.id}>
                  <span className="check">
                    <input
                      type="checkbox"
                      checked={!!plan.done[t.id]}
                      onChange={() =>
                        save({
                          ...plan,
                          done: { ...plan.done, [t.id]: !plan.done[t.id] },
                        })
                      }
                    />
                    <span>
                      <Check size={15} strokeWidth={3} />
                    </span>
                  </span>
                  <span>
                    <b>{t.title}</b>
                    <small>{t.detail}</small>
                  </span>
                  <em
                    className={t.priority === "High" ? "badge" : "badge light"}
                  >
                    {t.priority}
                  </em>
                </label>
              ))}
          </section>
        );
      })}
    </section>
  );
}
function Trend({ plan, start }: { plan: Plan; start: () => void }) {
  const list = [...plan.mocks]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10)
    .reverse();
  const low = Math.min(0, ...list.map((r) => Math.floor(r.score / 10) * 10));
  const y = (score: number) => 188 - (166 * (score - low)) / (100 - low);
  const x = (i: number) =>
    list.length === 1 ? 293 : 48 + (i * 480) / (list.length - 1);
  if (!list.length)
    return (
      <div className="empty">
        <ChartColumn size={34} />
        <h3>No mock scores yet</h3>
        <p>Log your first test to see your trend.</p>
        <button className="btn" onClick={start}>
          <Plus />
          Log mock
        </button>
      </div>
    );
  return (
    <div className="trend">
      <svg
        viewBox="0 0 560 222"
        role="img"
        aria-label={
          "Recent mock marks in order: " + list.map((m) => m.score).join(", ")
        }
      >
        {[100, 75, 50, 25, 0, ...(low < 0 ? [low] : [])].map((n) => (
          <g key={n}>
            <text x={0} y={y(n) + 5}>
              {n}
            </text>
            <line x1="37" x2="545" y1={y(n)} y2={y(n)} stroke="#dae5e0" />
          </g>
        ))}
        <rect
          x="37"
          width="508"
          y={y(plan.stretch)}
          height={y(plan.goal) - y(plan.stretch)}
          fill="#d7efdf"
        />
        <polyline
          stroke="#09825f"
          strokeWidth="3"
          fill="none"
          points={list.map((m, i) => x(i) + "," + y(m.score)).join(" ")}
        />
        {list.map((m, i) => (
          <g key={m.id}>
            <circle cx={x(i)} cy={y(m.score)} r={5} fill="#087751">
              <title>
                {m.name} · {m.score}/100
              </title>
            </circle>
            <text textAnchor="middle" x={x(i)} y={y(m.score) - 10}>
              {m.score}
            </text>
            <text textAnchor="middle" x={x(i)} y="215">
              {dateLabel(m.date, { month: "numeric", day: "numeric" })}
            </text>
          </g>
        ))}
      </svg>
      <p className="muted">
        Latest {list.length} {list.length === 1 ? "mock" : "mocks"} · Target
        band {plan.goal}–{plan.stretch} marks
      </p>
    </div>
  );
}
function Scores({ mock, plan, open, save }: Common & { mock: boolean }) {
  const stats = subjectStats(plan);
  const weak = stats.find((s) => s.attempted >= 5 && s.accuracy < 75);
  const [filter, choose] = useState("All subjects");
  const rows = (
    mock
      ? plan.mocks
      : plan.pyqs.filter(
          (m) => filter === "All subjects" || m.subject === filter,
        )
  )
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));
  const avg = rows.length
    ? (rows.reduce((n, m) => n + m.score, 0) / rows.length).toFixed(1)
    : "—";
  const metrics = mock
    ? [
        ["Tests logged", rows.length],
        ["Latest score", latestMockEntry(plan.mocks)?.score ?? "—"],
        ["Average marks", avg],
        [
          "Best score",
          rows.length ? Math.max(...rows.map((m) => m.score)) : "—",
        ],
      ]
    : [
        ["Sets logged", rows.length],
        ["Attempted", rows.reduce((n, e) => n + e.attempted!, 0)],
        ["Correct", rows.reduce((n, e) => n + e.correct!, 0)],
        ["Accuracy", qAccuracy(rows)],
      ];
  return (
    <>
      <section className="card metrics">
        {metrics.map(([title, count]) => (
          <div key={title}>
            <span>{title}</span>
            <strong>{count}</strong>
          </div>
        ))}
      </section>
      <div className="grid scores">
        <section className="card">
          <div className="heading">
            <h2>{mock ? "Score trend" : "Practice history"}</h2>
            {!mock && (
              <select
                value={filter}
                aria-label="Filter by subject"
                onChange={(e) => choose(e.target.value)}
              >
                {["All subjects", "Mixed", ...groups].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
          </div>
          {mock && (
            <>
              <Trend plan={plan} start={() => open(newEntry(true))} />
              {!!rows.length && <h3 className="spaced">Mock history</h3>}
            </>
          )}
          {!rows.length && !mock && (
            <div className="empty">
              <NotebookPen size={34} />
              <h3>
                {filter === "All subjects"
                  ? "No practice logged yet"
                  : "No matching sets"}
              </h3>
              <p>Try a past paper, then record your result.</p>
              <button className="btn" onClick={() => open(newEntry(false))}>
                <Plus />
                Log practice
              </button>
            </div>
          )}
          {rows.map((r) => (
            <article key={r.id} className="entry">
              <div>
                <b>{r.name}</b>
                <small>
                  {dateLabel(r.date)}
                  {!mock
                    ? " · " +
                      r.correct +
                      "/" +
                      r.attempted +
                      " correct · " +
                      pct(r.correct!, r.attempted!) +
                      "%"
                    : ""}
                </small>
                {r.notes && <p>{r.notes}</p>}
              </div>
              <strong>
                {r.score}
                <small>/{mock ? 100 : r.total}</small>
              </strong>
              <button
                className="iconBtn"
                onClick={() => open({ kind: "log", entry: r, mock })}
                aria-label={"Edit " + r.name}
              >
                <Pencil size={17} />
              </button>
              <button
                className="iconBtn delete"
                onClick={() => open({ kind: "remove", entry: r, mock })}
                aria-label={"Delete " + r.name}
              >
                <Trash2 size={17} />
              </button>
            </article>
          ))}
        </section>
        <section className="card sources">
          <div className="heading">
            <h2>{mock ? "Full-length practice" : "Official past papers"}</h2>
          </div>
          {mock ? (
            <>
              <p className="muted">
                Set aside 180 minutes. Use the final marks out of 100 after
                penalties, then record what cost you marks.
              </p>
              <LinkOut href={official + "/mock_test_links"}>
                IIT Madras mock test links
              </LinkOut>
              <div className="hint">
                <Target size={20} />{" "}
                {rows.length
                  ? rows[0].score >= plan.stretch
                    ? "Stretch target reached."
                    : rows[0].score >= plan.goal
                      ? "Within your target band."
                      : Number((plan.goal - rows[0].score).toFixed(2)) +
                        " marks to reach " +
                        plan.goal +
                        "."
                  : "Aim for " +
                    plan.goal +
                    " marks first, then " +
                    plan.stretch +
                    "+."}
              </div>
            </>
          ) : (
            <>
              <p className="muted">
                Use the answer key to check each set. Repeated attempts count
                toward your question goal.
              </p>
              {papers.map((p) => (
                <div key={p.year} className="paper">
                  <b>DA {p.year}</b>
                  <LinkOut href={p.paper}>Paper</LinkOut>
                  <LinkOut href={p.key}>Answer key</LinkOut>
                </div>
              ))}
              <LinkOut href={official + "/download"}>
                IIT Madras archive
              </LinkOut>
              <hr />
              <h3>Accuracy by subject</h3>
              {!stats.length && (
                <p className="muted">
                  Choose a subject when logging practice to see your weak areas.
                  Mixed sets count only towards overall accuracy.
                </p>
              )}
              {stats.map((r) => (
                <div className="accuracy" key={r.index}>
                  <div className="summary">
                    <span>{r.name}</span>
                    <b>
                      {r.correct}/{r.attempted} · {r.accuracy}%
                    </b>
                  </div>
                  <Bar value={r.accuracy} color={colors[r.index]} />
                </div>
              ))}
              {weak && (
                <div className="hint weak">
                  <b>Revisit {weak.name}</b>
                  <span>
                    Lowest accuracy below 75% among subjects with at least five
                    attempts. This is a practice suggestion.
                  </span>
                  {plan.focus === weak.index ? (
                    <span>Already your focus subject</span>
                  ) : (
                    <button
                      className="btn"
                      onClick={() => save({ ...plan, focus: weak.index })}
                    >
                      Set as focus
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

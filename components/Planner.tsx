"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { config } from "../lib/gift";
import { localDate, addDays, daysBetween, formatLong } from "../lib/dates.mjs";
import {
  emptyPlan, sanitizePlan, isBlank, planFromExample, weeksFor, currentWeek, habitStartOf, rekeyCheckins, spanWeeks, CHECKIN_WEEKS, summary, nudges, mentionsHealth, suggestMilestoneDates,
  planToText, exportJson, exportFileName, parseImport, dateIssue, SMART_FIELDS, STATUSES, LIMITS, HEALTH_NOTE,
} from "../lib/plan.mjs";
import { EXAMPLES } from "../lib/examples.mjs";
import { loadPlan, savePlan, clearPlan, getStorage } from "../lib/store.mjs";
import PrintSheet from "./PrintSheet";
import StatusDot from "./StatusDot";

type Plan = ReturnType<typeof emptyPlan>;
type Textual = "resolution" | "specific" | "measurable" | "achievable" | "relevant";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const chars = (s: string) => Array.from(s).length;

export default function Planner() {
  const [plan, setPlan] = useState<Plan>(() => emptyPlan(""));
  const [today, setToday] = useState("");
  const [ready, setReady] = useState(false);
  const [canSave, setCanSave] = useState(true);
  const [restored, setRestored] = useState(false);
  const [sel, setSel] = useState(0);
  const [status, setStatus] = useState("");
  const [dataStatus, setDataStatus] = useState("");
  const [fallback, setFallback] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: "example"; id: string } | { kind: "reset" } | { kind: "import"; plan: Plan }>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const fallbackRef = useRef<HTMLTextAreaElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = localDate();
    setToday(t);
    const storage = getStorage();
    setCanSave(storage !== null);
    const saved = loadPlan(storage);
    const p = saved ?? emptyPlan(t);
    if (saved) { setRestored(true); if (!p.start && !p.end) { const d = emptyPlan(t); p.start = d.start; p.end = d.end; p.habitStart = d.habitStart; } } // a saved plan with no dates gets the default dates
    setPlan(p);
    const cw = currentWeek(p, t);
    setSel(cw.index);
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    setCanSave(savePlan(getStorage(), plan));
  }, [plan, ready]);
  useEffect(() => { if (confirm) confirmRef.current?.focus(); }, [confirm]);

  const weeks = useMemo(() => weeksFor(plan), [plan]);
  const sum = useMemo(() => summary(plan, today), [plan, today]);
  const tips = useMemo(() => nudges(plan), [plan]);
  const health = useMemo(() => mentionsHealth(plan), [plan]);
  const cw = useMemo(() => currentWeek(plan, today), [plan, today]);
  const selIndex = Math.min(sel, Math.max(0, weeks.length - 1));
  const week = weeks[selIndex];
  const checkin = week ? plan.checkins[week.start] ?? { status: "", note: "" } : { status: "", note: "" };

  const clearStatus = () => { setStatus(""); setDataStatus(""); setFallback(false); };
  const update = (patch: Partial<Plan>) => {
    const next = { ...plan, ...patch };
    if ("start" in patch && !("habitStart" in patch) && (!plan.habitStart || plan.habitStart === plan.start)) next.habitStart = next.start; // habits follow the start date until set on their own
    if (habitStartOf(next) !== habitStartOf(plan) && !("checkins" in patch)) next.checkins = rekeyCheckins(plan, next.habitStart); // a week keeps its mark when the date moves
    setPlan(next);
    if ("start" in patch || "habitStart" in patch) setSel(currentWeek(next, today).index); // new dates, so show this week of the new plan
    clearStatus();
  };
  const setText = (k: Textual) => (v: string) => update({ [k]: v } as Partial<Plan>);
  const setMilestone = (i: number, patch: Partial<Plan["milestones"][number]>) =>
    update({ milestones: plan.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const setCheckin = (patch: Partial<{ status: string; note: string }>) => {
    if (!week) return;
    const next = { ...checkin, ...patch };
    const checkins = { ...plan.checkins };
    if (!next.status && !next.note.trim()) delete checkins[week.start]; else checkins[week.start] = next;
    update({ checkins });
  };

  function setEnd(weeksN: number) {
    if (!plan.start) return;
    update({ end: addDays(plan.start, weeksN * 7 - 1) });
  }

  function loadExample(id: string) {
    const p = planFromExample(id, plan.start || today);
    setPlan(p); setConfirm(null); clearStatus();
    setSel(currentWeek(p, today).index);
    setStatus("Example loaded. Change any box to make it yours.");
  }
  function askExample(id: string) { if (isBlank(plan)) loadExample(id); else setConfirm({ kind: "example", id }); }

  function spaceDates() {
    update({ milestones: plan.milestones.map((m, i) => ({ ...m, due: suggestMilestoneDates(plan.start, plan.end)[i] })) });
    setStatus(dateIssue(plan) ? "Set valid start and end dates first." : "Milestone dates spaced evenly between your start and end dates.");
  }

  function startOver() {
    clearPlan(getStorage());
    const p = emptyPlan(today);
    setPlan(p); setSel(0); setConfirm(null); setRestored(false); clearStatus();
    setStatus("Plan cleared. You can start again.");
  }

  async function copyPlan() {
    const t = planToText(plan, today);
    try {
      await navigator.clipboard.writeText(t);
      setStatus("Plan copied as text. Paste it into a note or a message."); setFallback(false);
    } catch {
      setFallback(true);
      setStatus("Your browser blocked copying. The plan is selected below; copy it by hand.");
      setTimeout(() => { fallbackRef.current?.focus(); fallbackRef.current?.select(); }, 0);
    }
  }

  function exportFile() {
    const blob = new Blob([exportJson(plan)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = exportFileName(today); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setDataStatus("Plan exported as a JSON file. Keep it somewhere safe; import it to restore the plan.");
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    if (file.size > LIMITS.importBytes) { setDataStatus("That file is too large to be a plan export."); return; }
    let t = "";
    try { t = await file.text(); } catch { setDataStatus("That file could not be read."); return; }
    const r = parseImport(t);
    if (!r.ok) { setDataStatus(r.reason === "not-json" ? "That file is not valid JSON." : r.reason === "too-large" ? "That file is too large to be a plan export." : "That file is not a Fresh Start Planner export."); return; }
    if (isBlank(plan)) applyImport(r.plan); else setConfirm({ kind: "import", plan: r.plan });
  }
  function applyImport(p: Plan) {
    setPlan(p); setConfirm(null); setSel(currentWeek(p, today).index); clearStatus();
    setDataStatus("Plan imported from the file.");
  }

  const siblingUrl = config.gifts.find((g) => g.n === 12)?.appUrl || config.hubUrl;
  const dIssue = dateIssue(plan);
  const planState = cw.state;

  return (
    <>
      <div className="screen-only planner">
        <section className="card" aria-labelledby="examples-title">
          <h2 id="examples-title">Start from an example</h2>
          <p className="help">Not sure where to begin? Pick one to fill in every box, then change what you like. Or skip this and write your own below.</p>
          <div className="chip-row">
            {EXAMPLES.map((e) => <button key={e.id} type="button" className="chipbtn" onClick={() => askExample(e.id)}>{e.label}</button>)}
          </div>
        </section>

        {confirm && (
          <div className="card confirm" role="alertdialog" aria-labelledby="confirm-text" tabIndex={-1} ref={confirmRef}>
            <p id="confirm-text"><strong>{confirm.kind === "example" ? "Replace your plan with this example?" : confirm.kind === "import" ? "Replace your plan with the one in the file?" : "Clear this plan from this device?"}</strong> Your current plan will be lost{confirm.kind === "reset" ? ". Export it first if you want a copy" : " unless you export it first"}.</p>
            <div className="actions">
              <button type="button" className="btn" onClick={() => (confirm.kind === "example" ? loadExample(confirm.id) : confirm.kind === "import" ? applyImport(confirm.plan) : startOver())}>{confirm.kind === "reset" ? "Clear my plan" : "Replace my plan"}</button>
              <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>Keep my plan</button>
            </div>
          </div>
        )}

        <form className="card form" onSubmit={(e) => e.preventDefault()} aria-labelledby="smart-title">
          <h2 id="smart-title"><span className="step">1</span> Write your resolution</h2>
          <div className="field">
            <label htmlFor="resolution">My resolution, in one sentence</label>
            <input id="resolution" type="text" autoComplete="off" maxLength={LIMITS.resolution} placeholder="Read one book a month" value={plan.resolution} onChange={(e) => setText("resolution")(e.target.value)} />
          </div>
          <p className="help">Now make it SMART: Specific, Measurable, Achievable, Relevant and Time-bound. Each box is a short prompt, and rough is fine.</p>
          {SMART_FIELDS.map((f) => (
            <div className="field" key={f.id}>
              <label htmlFor={f.id}><span className="letter">{f.letter}</span> {f.name}</label>
              <p className="help" id={`${f.id}-help`}>{f.prompt}</p>
              <textarea id={f.id} rows={2} maxLength={LIMITS.field} aria-describedby={`${f.id}-help`} placeholder={f.placeholder} value={plan[f.id as Textual]} onChange={(e) => setText(f.id as Textual)(e.target.value)} />
            </div>
          ))}
          <fieldset className="field dates">
            <legend><span className="letter">T</span> Time-bound</legend>
            <p className="help">Pick a start and an end date. Weeks run Monday to Sunday.</p>
            <div className="pair">
              <div><label htmlFor="start">Start date</label><input id="start" type="date" value={plan.start} onChange={(e) => update({ start: e.target.value })} /></div>
              <div><label htmlFor="end">End date</label><input id="end" type="date" value={plan.end} min={plan.start || undefined} aria-describedby="date-issue" onChange={(e) => update({ end: e.target.value })} /></div>
            </div>
            <div className="chip-row" role="group" aria-label="Set the length">
              {[8, 12, 16].map((n) => <button key={n} type="button" className="chipbtn" onClick={() => setEnd(n)} disabled={!plan.start}>{n} weeks</button>)}
            </div>
            <p id="date-issue" className="issue" role="status">{dIssue ?? `${plural(spanWeeks(plan), "week", "weeks")}, ${formatLong(plan.start)} to ${formatLong(plan.end)}.`}</p>
          </fieldset>
        </form>

        <section className="card" aria-labelledby="miles-title">
          <h2 id="miles-title"><span className="step">2</span> Set three milestones</h2>
          <p className="help">A milestone is a point on the way you can answer yes or no to, such as a number reached or a thing finished. Tick one when it is done.</p>
          <ol className="miles">
            {plan.milestones.map((m, i) => (
              <li key={i} className="mile">
                <label className="tap-row done-row"><input type="checkbox" checked={m.done} onChange={(e) => setMilestone(i, { done: e.target.checked })} /><span className="visually-hidden">Milestone {i + 1} done</span></label>
                <div className="mile-body">
                  <label htmlFor={`m-title-${i}`}>Milestone {i + 1}</label>
                  <input id={`m-title-${i}`} type="text" autoComplete="off" maxLength={LIMITS.milestone} placeholder={["Finish book one", "Halfway there", "Done"][i]} value={m.title} onChange={(e) => setMilestone(i, { title: e.target.value })} />
                  <label htmlFor={`m-due-${i}`} className="opt-label">Due date <span className="opt">(optional)</span></label>
                  <input id={`m-due-${i}`} type="date" value={m.due} onChange={(e) => setMilestone(i, { due: e.target.value })} />
                </div>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn--ghost" onClick={spaceDates}>Space the dates evenly</button>
        </section>

        <section className="card" aria-labelledby="week-title">
          <h2 id="week-title"><span className="step">3</span> Check in each week</h2>
          <div className="field">
            <label htmlFor="habit-start">Habits start on</label>
            <input id="habit-start" type="date" value={plan.habitStart} onChange={(e) => update({ habitStart: e.target.value })} aria-describedby="habit-start-help" />
            <p id="habit-start-help" className="help">The day your habits kick in. Week 1 begins on this date, and the {CHECKIN_WEEKS} check-in weeks below run from there.</p>
          </div>
          {!week ? <p className="help">Pick a date for Habits start on, or a start date above, and the {CHECKIN_WEEKS} weeks appear here.</p> : (
            <>
              <p className="help">
                {planState === "before" ? `Your habits start ${formatLong(habitStartOf(plan))}. You can fill in weeks as they come. ` : planState === "after" ? `Your ${CHECKIN_WEEKS} weeks have ended. Look back over them, then write the next plan. ` : ""}
                Once a week, pick how it went and write one line. Weeks with a mark are checked in.
              </p>
              <div className="strip" role="group" aria-label="Weeks of the plan">
                {weeks.map((w, i) => {
                  const c = plan.checkins[w.start];
                  const label = STATUSES.find((s) => s.id === c?.status)?.label ?? "not checked in";
                  return (
                    <button key={w.start} type="button" className="wk" aria-pressed={i === selIndex} aria-label={`${w.label}, ${w.range}, ${label}${planState === "during" && i === cw.index ? ", this week" : ""}`} onClick={() => { setSel(i); clearStatus(); }}>
                      <span className="wk-n">{w.n}</span><StatusDot status={c?.status ?? ""} />
                      {planState === "during" && i === cw.index && <span className="wk-now" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              <div className="week-panel" role="group" aria-labelledby="wk-head">
                <div className="wk-head">
                  <h3 id="wk-head">{week.label} <span className="meta">{week.range}</span>{planState === "during" && selIndex === cw.index && <span className="badge badge--now">This week</span>}</h3>
                </div>
                <fieldset className="field chips">
                  <legend>How did this week go?</legend>
                  <div className="chip-row">
                    {STATUSES.map((s) => (
                      <label key={s.id} className="chip">
                        <input type="radio" className="visually-hidden" name="wk-status" value={s.id} checked={checkin.status === s.id} onChange={() => setCheckin({ status: s.id })} />
                        <span><StatusDot status={s.id} /> {s.label}</span>
                      </label>
                    ))}
                    {checkin.status && <button type="button" className="chipbtn" onClick={() => setCheckin({ status: "" })}>Clear</button>}
                  </div>
                </fieldset>
                <div className="field">
                  <label htmlFor="wk-note">One line about the week <span className="opt">(optional)</span></label>
                  <textarea id="wk-note" rows={3} maxLength={LIMITS.note} placeholder="What went well, what got in the way, and the one step for next week." value={checkin.note} onChange={(e) => setCheckin({ note: e.target.value })} />
                  <p className="help">{chars(checkin.note)} of {LIMITS.note} characters.</p>
                </div>
                <div className="pager">
                  <button type="button" className="btn btn--ghost" onClick={() => setSel(Math.max(0, selIndex - 1))} disabled={selIndex === 0}>Previous week</button>
                  <button type="button" className="btn btn--ghost" onClick={() => setSel(Math.min(weeks.length - 1, selIndex + 1))} disabled={selIndex >= weeks.length - 1}>Next week</button>
                  {cw.state === "during" && selIndex !== cw.index && <button type="button" className="btn btn--ghost" onClick={() => setSel(cw.index)}>Go to this week</button>}
                </div>
              </div>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="sum-title">
          <h2 id="sum-title">Where you are</h2>
          <dl className="stats">
            <div><dt>Weeks checked in</dt><dd>{sum.weeksChecked} of {sum.weeksTotal}</dd></div>
            <div><dt>On track</dt><dd>{sum.counts.on}</dd></div>
            <div><dt>Milestones done</dt><dd>{sum.milestonesDone} of {sum.milestonesTotal}</dd></div>
            <div><dt>{sum.daysLeft !== null && sum.daysLeft < 0 ? "Ended" : "Days left"}</dt><dd>{sum.daysLeft === null ? "-" : sum.daysLeft < 0 ? `${plural(-sum.daysLeft, "day", "days")} ago` : sum.daysLeft}</dd></div>
          </dl>
          {sum.weeksChecked === 0 && <p className="help">Check in on a week and the counts fill in.</p>}
        </section>

        <section className="card" aria-labelledby="out-title">
          <h2 id="out-title">Print, copy or save</h2>
          <div className="actions">
            <button type="button" className="btn" onClick={() => window.print()}>Print the plan</button>
            <button type="button" className="btn btn--ghost" onClick={copyPlan}>Copy as text</button>
          </div>
          <p className="help">Printing shows a clean one-page plan with a weekly table, on A4 or Letter. With nothing written, it prints as a blank worksheet to fill in by hand.</p>
          <p className="status" role="status" aria-live="polite">{status}</p>
          {fallback && <textarea ref={fallbackRef} className="fallback" readOnly rows={8} aria-label="Plan text to copy" value={planToText(plan, today)} />}
          <h3 className="sub">Back up or move your plan</h3>
          <div className="actions">
            <button type="button" className="btn btn--ghost" onClick={exportFile}>Export JSON</button>
            <button type="button" className="btn btn--ghost" onClick={() => fileInput.current?.click()}>Import JSON</button>
            <input ref={fileInput} type="file" accept="application/json,.json" className="visually-hidden" tabIndex={-1} aria-label="Choose a plan JSON file" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          <p className="status" role="status" aria-live="polite">{dataStatus}</p>
          <p className="help">
            {canSave ? <>Your plan stays on this device, in this browser, and is never sent anywhere. {restored && "Restored from your last visit. "}Clearing your browser data removes it, so export a copy you want to keep.</> : <>Saving is turned off in this browser (private mode, for example), so your plan will be gone when you close the page. Export it to keep a copy. It is never sent anywhere.</>}
          </p>
          <button type="button" className="btn btn--ghost" onClick={() => setConfirm({ kind: "reset" })}>Clear this plan</button>
        </section>

        <section className="tips-plain" aria-labelledby="tips-title">
          <h2 id="tips-title">A few things to look at</h2>
          {tips.length === 0 ? <p className="help">Nothing to flag. These checks are simple rules, so they can miss things. You know your plan best.</p> : (
            <ul className="tip-list">{tips.map((t) => <li key={t.id}>{t.text}</li>)}</ul>
          )}
          {health && <p className="notice" id="health-note">{HEALTH_NOTE}</p>}
          <p className="help">These are suggestions to adapt, a starting point and not a verdict.</p>
        </section>

        <aside className="card sibling" aria-label="More from the series">
          <p className="help">Building a small daily routine around AI tools? <a className="tap-link" href={siblingUrl} target="_blank" rel="noopener">12 Days of AI Habits</a> is another free gift in the series. It works on its own and does not need this one.</p>
        </aside>
      </div>
      <PrintSheet plan={plan} />
    </>
  );
}

// The Fresh Start Planner engine. Pure and DOM-free: one plan (a resolution written as five SMART fields, three
// milestones and weekly check-ins), the checks that nudge the wording, and JSON export and import.
// Nothing here is advice. The nudges are a starting point to adapt, not a verdict.
import { isIsoDate, addDays, daysBetween, mondayOf, formatShort, formatLong } from "./dates.mjs";
import { EXAMPLES } from "./examples.mjs";

/** @typedef {{title:string,due:string,done:boolean}} Milestone */
/** @typedef {{status:string,note:string}} Checkin */
/** @typedef {{resolution:string,specific:string,measurable:string,achievable:string,relevant:string,start:string,end:string,habitStart:string,milestones:Milestone[],checkins:Record<string,Checkin>}} Plan */
/** @typedef {{n:number,start:string,end:string,label:string,range:string}} Week */

export const APP_ID = "fresh-start-planner";
export const PLAN_VERSION = 1;
export const LIMITS = { resolution: 120, field: 280, milestone: 90, note: 280, maxDays: 371, maxCheckins: 60, importBytes: 65536 };
export const STATUSES = [
  { id: "on", label: "On track" },
  { id: "partly", label: "Partly" },
  { id: "off", label: "Off track" },
];
export const DEFAULT_WEEKS = 12;
export const CHECKIN_WEEKS = 52;
/** Where the habits start unless the person picks another day (the 2027 fresh start). */
export const DEFAULT_HABIT_START = "2027-01-01";

/** The five SMART fields, in order, with a plain-words prompt for each. No outcome claims. */
export const SMART_FIELDS = [
  { id: "specific", letter: "S", name: "Specific", prompt: "What exactly will you do, and when or where?", placeholder: "Read for 20 minutes after dinner on weekdays." },
  { id: "measurable", letter: "M", name: "Measurable", prompt: "How will you count it? Try a number: how many, how often, how much.", placeholder: "One finished book per month." },
  { id: "achievable", letter: "A", name: "Achievable", prompt: "What makes this realistic for you right now?", placeholder: "20 minutes fits my evenings, and I can swap a book that is not working." },
  { id: "relevant", letter: "R", name: "Relevant", prompt: "Why does it matter to you?", placeholder: "I want to read for pleasure again." },
];

/** Sample text a new plan starts with, so a person can edit it in place. It counts as blank until it is changed. */
export const DEFAULT_TEXT = {
  resolution: "Read one book a month",
  specific: SMART_FIELDS[0].placeholder, measurable: SMART_FIELDS[1].placeholder,
  achievable: SMART_FIELDS[2].placeholder, relevant: SMART_FIELDS[3].placeholder,
  milestones: ["Finish book one", "Halfway there", "Done"],
};

const HEALTH_RE = /\b(health\w*|medical|medic(?:ine|ation)s?|doctor|therap\w+|diet\w*|calor\w+|weight|fitness|exercis\w+|work ?outs?|gym|symptoms?|pain|disease|illness|depress\w+|anxi\w+|sleep\w*|smok\w+|vap(?:e|ing)|alcohol|sober\w*|drink less|lose \w+ (?:pounds|kilos|lbs))\b/i;

// ---------- sanitizing ----------

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
const text = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === "string" ? Array.from(v.replace(CONTROL, " ")).slice(0, max).join("") : "");
const date = (/** @type {unknown} */ v) => (isIsoDate(v) ? v : "");

/**
 * A blank plan. The start is today, the end is the last day of week 12 (83 days later), and habits start on Jan 1, 2027.
 * @returns {Plan}
 */
export function emptyPlan(/** @type {string} */ today) {
  const start = isIsoDate(today) ? today : "";
  return {
    resolution: DEFAULT_TEXT.resolution, specific: DEFAULT_TEXT.specific, measurable: DEFAULT_TEXT.measurable,
    achievable: DEFAULT_TEXT.achievable, relevant: DEFAULT_TEXT.relevant,
    start, end: start ? addDays(start, DEFAULT_WEEKS * 7 - 1) : "", habitStart: DEFAULT_HABIT_START,
    milestones: DEFAULT_TEXT.milestones.map((title) => ({ title, due: "", done: false })),
    checkins: {},
  };
}

/** The plan with any untouched sample text removed, for printing a worksheet to fill in by hand. */
export function withoutSamples(/** @type {unknown} */ plan) {
  const p = sanitizePlan(plan);
  /** @type {any} */
  const out = { ...p };
  for (const k of ["resolution", "specific", "measurable", "achievable", "relevant"]) if (p[k].trim() === DEFAULT_TEXT[k]) out[k] = "";
  out.milestones = p.milestones.map((m, i) => (m.title.trim() === DEFAULT_TEXT.milestones[i] ? { ...m, title: "" } : m));
  return /** @type {Plan} */ (out);
}

/**
 * Turns anything into a complete, valid plan. Damaged or unknown values fall back to blanks.
 * Check-ins are kept only when keyed by a real date (the first day of a week), with a known status or a note.
 * @returns {Plan}
 */
export function sanitizePlan(/** @type {any} */ raw) {
  /** @type {any} */
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const ms = Array.isArray(o.milestones) ? o.milestones : [];
  const milestones = [0, 1, 2].map((i) => {
    const m = ms[i] && typeof ms[i] === "object" ? ms[i] : {};
    return { title: text(m.title, LIMITS.milestone), due: date(m.due), done: m.done === true };
  });
  /** @type {Record<string, Checkin>} */
  const checkins = {};
  const src = o.checkins && typeof o.checkins === "object" && !Array.isArray(o.checkins) ? o.checkins : {};
  for (const key of Object.keys(src).sort().slice(0, LIMITS.maxCheckins)) {
    if (!isIsoDate(key)) continue;
    const c = src[key] && typeof src[key] === "object" ? src[key] : {};
    const status = STATUSES.some((s) => s.id === c.status) ? c.status : "";
    const note = text(c.note, LIMITS.note);
    if (status || note.trim()) checkins[key] = { status, note };
  }
  return {
    resolution: text(o.resolution, LIMITS.resolution),
    specific: text(o.specific, LIMITS.field), measurable: text(o.measurable, LIMITS.field),
    achievable: text(o.achievable, LIMITS.field), relevant: text(o.relevant, LIMITS.field),
    start: date(o.start), end: date(o.end), habitStart: date(o.habitStart), milestones, checkins,
  };
}

/** True when nothing the person wrote is in the plan (dates and untouched sample text do not count). */
export function isBlank(/** @type {unknown} */ plan) {
  const p = withoutSamples(plan);
  return !(p.resolution.trim() || p.specific.trim() || p.measurable.trim() || p.achievable.trim() || p.relevant.trim()
    || p.milestones.some((m) => m.title.trim() || m.due || m.done) || Object.keys(p.checkins).length);
}

/**
 * A plan from an example. Dates start at `start` and run the example's number of weeks.
 * @returns {Plan}
 */
export function planFromExample(/** @type {string} */ id, /** @type {string} */ start) {
  const ex = EXAMPLES.find((e) => e.id === id);
  if (!ex) return emptyPlan(start);
  const base = emptyPlan(start);
  const end = start ? addDays(start, ex.weeks * 7 - 1) : "";
  const due = start ? suggestMilestoneDates(start, end) : ["", "", ""];
  return sanitizePlan({
    ...base, resolution: ex.resolution, specific: ex.specific, measurable: ex.measurable, achievable: ex.achievable, relevant: ex.relevant,
    end, milestones: ex.milestones.map((title, i) => ({ title, due: due[i], done: false })),
  });
}

// ---------- dates and weeks ----------

/** Problem with the start and end dates, or null. */
export function dateIssue(/** @type {Plan} */ plan) {
  if (!plan.start || !plan.end) return "Pick a start date and an end date.";
  const days = daysBetween(plan.start, plan.end);
  if (days < 1) return "The end date needs to be after the start date.";
  if (days > LIMITS.maxDays) return "Plans run up to a year. Pick an end date within 12 months of the start.";
  return null;
}

/** Three dates, evenly spaced, the last on the end date. Days are rounded to whole days. */
export function suggestMilestoneDates(/** @type {string} */ start, /** @type {string} */ end) {
  if (!isIsoDate(start) || !isIsoDate(end)) return ["", "", ""];
  const total = daysBetween(start, end);
  if (total < 1) return ["", "", ""];
  return [1, 2, 3].map((k) => addDays(start, Math.round((total * k) / 3)));
}

/** Weeks (Monday to Sunday) that the plan's start and end dates touch. 0 when the dates are not valid. */
export function spanWeeks(/** @type {Plan} */ plan) {
  if (dateIssue(plan)) return 0;
  return Math.floor(daysBetween(mondayOf(plan.start), plan.end) / 7) + 1;
}

/** The day the habits kick in: the habit start date, or the plan start when none is set. "" when neither is a date. */
export function habitStartOf(/** @type {Plan} */ plan) {
  return isIsoDate(plan.habitStart) ? plan.habitStart : isIsoDate(plan.start) ? plan.start : "";
}

/**
 * The 52 check-in weeks, each 7 days, the first beginning on the habit start date. [] when there is no start date.
 * @returns {Week[]}
 */
export function weeksFor(/** @type {Plan} */ plan) {
  const from = habitStartOf(plan);
  if (!from) return [];
  /** @type {Week[]} */
  const weeks = [];
  const first = from;
  for (let i = 0; i < CHECKIN_WEEKS; i++) {
    const s = addDays(first, i * 7);
    weeks.push({ n: i + 1, start: s, end: addDays(s, 6), label: `Week ${i + 1}`, range: `${formatShort(s)} to ${formatShort(addDays(s, 6))}` });
  }
  return weeks;
}

/**
 * Moves saved check-ins to the same week numbers under a new habit start, so a week keeps its mark when the date moves.
 * @returns {Record<string, Checkin>}
 */
export function rekeyCheckins(/** @type {Plan} */ plan, /** @type {string} */ habitStart) {
  const from = weeksFor(plan);
  const to = weeksFor({ ...plan, habitStart });
  /** @type {Record<string, Checkin>} */
  const out = {};
  if (!from.length || !to.length) return { ...plan.checkins };
  from.forEach((w, i) => { const c = plan.checkins[w.start]; if (c) out[to[i].start] = c; });
  return out;
}

/** Where today falls: before the habits start, in a week (index into weeksFor), or after the 52 weeks. */
export function currentWeek(/** @type {Plan} */ plan, /** @type {string} */ today) {
  const weeks = weeksFor(plan);
  if (!weeks.length || !isIsoDate(today)) return { state: "none", index: 0 };
  if (daysBetween(today, habitStartOf(plan)) > 0) return { state: "before", index: 0 };
  if (daysBetween(weeks[weeks.length - 1].end, today) > 0) return { state: "after", index: weeks.length - 1 };
  const index = weeks.findIndex((w) => daysBetween(w.start, today) >= 0 && daysBetween(today, w.end) >= 0);
  return { state: "during", index: Math.max(0, index) };
}

// ---------- summary and nudges ----------

export function summary(/** @type {Plan} */ plan, /** @type {string} */ today) {
  const weeks = weeksFor(plan);
  /** @type {Record<string, number>} */
  const counts = { on: 0, partly: 0, off: 0 };
  let checked = 0;
  for (const w of weeks) {
    const c = plan.checkins[w.start];
    if (c && c.status) { counts[c.status] += 1; checked += 1; }
  }
  const titled = plan.milestones.filter((m) => m.title.trim());
  const daysLeft = plan.end && isIsoDate(today) ? daysBetween(today, plan.end) : null;
  return {
    weeksTotal: weeks.length, weeksChecked: checked, counts,
    milestonesTotal: titled.length, milestonesDone: titled.filter((m) => m.done).length,
    daysLeft,
  };
}

const VAGUE = /\b(more|less|better|try|trying|improve|improving|get better|be better|stop|start)\b/i;
const wordCount = (/** @type {string} */ s) => s.trim().split(/\s+/).filter(Boolean).length;

/** True when any of the plan's own text mentions a health topic. Used for a neutral note, never to block anything. */
export function mentionsHealth(/** @type {Plan} */ plan) {
  return [plan.resolution, plan.specific, plan.measurable, plan.achievable, plan.relevant, ...plan.milestones.map((m) => m.title)].some((t) => HEALTH_RE.test(t));
}

/**
 * Gentle nudges on the wording. Heuristics only, so they can be wrong. Each is {id, text}.
 * Empty fields get no nudge (the form shows them as optional work to do), except a missing resolution.
 */
export function nudges(/** @type {Plan} */ plan) {
  /** @type {{id:string,text:string}[]} */
  const out = [];
  const add = (/** @type {string} */ id, /** @type {string} */ t) => out.push({ id, text: t });
  if (!plan.resolution.trim()) add("resolution", "Start with one sentence for the resolution. It can be rough.");
  else if (VAGUE.test(plan.resolution) && !/\d/.test(plan.resolution)) add("vague", "Words like more, less or better are hard to count. The Specific and Measurable boxes are where to say what and how much.");
  if (plan.specific.trim() && wordCount(plan.specific) < 4) add("specific", "Specific works best as a sentence about what you will do and when or where.");
  if (plan.measurable.trim() && !/\d/.test(plan.measurable)) add("measurable", "Measurable usually has a number in it: how many, how often or how much.");
  if (plan.achievable.trim() && wordCount(plan.achievable) < 4) add("achievable", "A few more words on why this is realistic (time, money, support) can make it easier to stick with.");
  const issue = dateIssue(plan);
  if (issue) add("dates", issue);
  else if (daysBetween(plan.start, plan.end) > 180) add("long", "A long stretch is harder to check in on. A first stretch of 8 to 12 weeks, then a new plan, is one way to split it.");
  const titled = plan.milestones.filter((m) => m.title.trim()).length;
  if (plan.resolution.trim() && titled < 3) add("milestones", "Name all three milestones. Each one should be a point you can say yes or no to, such as a number reached or a thing finished.");
  const dues = plan.milestones.map((m) => m.due);
  if (dues.every(Boolean)) {
    if (!(dues[0] <= dues[1] && dues[1] <= dues[2])) add("order", "The milestone dates are out of order. Milestone 1 should come first.");
    else if (!issue && dues.some((d) => d < plan.start || d > plan.end)) add("range", "A milestone date falls outside the start and end dates.");
  }
  return out;
}

export const HEALTH_NOTE = "This planner gives no health, medical or weight advice. For a goal like that, talk to a qualified professional.";

// ---------- plain text for copying ----------

export function planToText(/** @type {Plan} */ plan, /** @type {string} */ today) {
  const p = sanitizePlan(plan);
  const s = summary(p, today);
  const L = [];
  L.push(`Fresh Start Plan: ${p.resolution.trim() || "(no resolution yet)"}`);
  if (p.start && p.end) L.push(`${formatLong(p.start)} to ${formatLong(p.end)}`);
  L.push("");
  for (const f of [{ name: "Specific", id: "specific" }, { name: "Measurable", id: "measurable" }, { name: "Achievable", id: "achievable" }, { name: "Relevant", id: "relevant" }]) {
    L.push(`${f.name}: ${p[f.id].trim() || "-"}`);
  }
  L.push(`Time-bound: ${p.start && p.end ? `${formatLong(p.start)} to ${formatLong(p.end)}` : "-"}`);
  if (habitStartOf(p)) L.push(`Habits start: ${formatLong(habitStartOf(p))}`);
  L.push("", "Milestones");
  p.milestones.forEach((m, i) => L.push(`${m.done ? "[x]" : "[ ]"} ${i + 1}. ${m.title.trim() || "-"}${m.due ? ` (by ${formatLong(m.due)})` : ""}`));
  const weeks = weeksFor(p);
  if (weeks.length) {
    L.push("", `Weekly check-ins (${s.weeksChecked} of ${s.weeksTotal})`);
    for (const w of weeks) {
      const c = p.checkins[w.start];
      const label = c && c.status ? STATUSES.find((x) => x.id === c.status).label : "not yet";
      L.push(`${w.label} (${w.range}): ${label}${c && c.note.trim() ? `. ${c.note.trim()}` : ""}`);
    }
  }
  return L.join("\n");
}

// ---------- JSON export and import ----------

export function exportJson(/** @type {unknown} */ plan, now = new Date()) {
  return JSON.stringify({ app: APP_ID, v: PLAN_VERSION, exportedAt: now.toISOString(), plan: sanitizePlan(plan) }, null, 2);
}

export function exportFileName(/** @type {string} */ today) { return `fresh-start-plan-${isIsoDate(today) ? today : "export"}.json`; }

/**
 * Reads an export file. Never throws. Returns {ok:true, plan} or {ok:false, reason}.
 * @returns {{ok:true,plan:Plan}|{ok:false,reason:string}}
 */
export function parseImport(/** @type {unknown} */ textIn) {
  if (typeof textIn !== "string") return { ok: false, reason: "not-json" };
  if (textIn.length > LIMITS.importBytes) return { ok: false, reason: "too-large" };
  let data;
  try { data = JSON.parse(textIn); } catch { return { ok: false, reason: "not-json" }; }
  if (!data || typeof data !== "object" || data.app !== APP_ID || data.v !== PLAN_VERSION || !data.plan || typeof data.plan !== "object") return { ok: false, reason: "not-plan" };
  return { ok: true, plan: sanitizePlan(data.plan) };
}

/** True when the text mentions a health topic (exported so tests can scan the app's own copy). */
export function hasHealthWord(/** @type {unknown} */ t) { return HEALTH_RE.test(String(t)); }

import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyPlan, sanitizePlan, isBlank, planFromExample, dateIssue, suggestMilestoneDates, weeksFor, currentWeek, rekeyCheckins, DEFAULT_TEXT, withoutSamples, spanWeeks, habitStartOf,
  summary, nudges, mentionsHealth, planToText, exportJson, exportFileName, parseImport, LIMITS, STATUSES,
} from "../lib/plan.mjs";
import { EXAMPLES } from "../lib/examples.mjs";

const BLANK = { resolution: "", specific: "", measurable: "", achievable: "", relevant: "", milestones: [0, 1, 2].map(() => ({ title: "", due: "", done: false })) };
const plan = (over = {}) => sanitizePlan({ ...emptyPlan("2027-01-04"), ...BLANK, habitStart: "2027-01-04", ...over });

test("emptyPlan starts on the given day and ends on the last day of week 12", () => {
  const p = emptyPlan("2027-01-04");
  assert.equal(p.start, "2027-01-04");
  assert.equal(p.end, "2027-03-28"); // 83 days later, a Sunday
  assert.equal(p.milestones.length, 3);
  assert.equal(spanWeeks(p), 12);
  assert.equal(p.habitStart, "2027-01-01"); // habits start Jan 1, 2027 unless changed
  assert.equal(weeksFor(p).length, 52);
  assert.equal(weeksFor(p)[0].start, "2027-01-01"); // week 1 begins on the habit start date
  assert.equal(weeksFor(p)[0].range, "Jan 1 to Jan 7");
  assert.equal(emptyPlan("not a date").habitStart, "2027-01-01");
  assert.equal(emptyPlan("not a date").start, "");
});

test("milestone dates, hand-verified", () => {
  // 83 days: 27.67 -> 28, 55.33 -> 55, 83
  assert.deepEqual(suggestMilestoneDates("2027-01-04", "2027-03-28"), ["2027-02-01", "2027-02-28", "2027-03-28"]);
  // 84 days: 28, 56, 84
  assert.deepEqual(suggestMilestoneDates("2027-01-04", "2027-03-29"), ["2027-02-01", "2027-03-01", "2027-03-29"]);
  // 30 days: 10, 20, 30
  assert.deepEqual(suggestMilestoneDates("2027-01-01", "2027-01-31"), ["2027-01-11", "2027-01-21", "2027-01-31"]);
  // 100 days: 33.33 -> 33, 66.67 -> 67, 100
  assert.deepEqual(suggestMilestoneDates("2027-01-01", "2027-04-11"), ["2027-02-03", "2027-03-09", "2027-04-11"]);
  assert.deepEqual(suggestMilestoneDates("2027-01-01", "2027-01-01"), ["", "", ""]);
  assert.deepEqual(suggestMilestoneDates("", "2027-01-01"), ["", "", ""]);
});

test("weeksFor: Monday starts, labels, across the March daylight-saving change", () => {
  const w = weeksFor(plan());
  assert.equal(w.length, 52);
  assert.equal(w[0].start, "2027-01-04");
  assert.equal(w[0].range, "Jan 4 to Jan 10");
  assert.equal(w[10].start, "2027-03-15"); // the week after the 2027-03-14 change
  assert.equal(w[11].end, "2027-03-28");
  assert.equal(w[51].start, "2027-12-27");
  assert.equal(w[51].end, "2028-01-02");
  assert.ok(w.every((x) => new Date(x.start + "T00:00:00Z").getUTCDay() === 1));
});

test("weeksFor: 52 weeks of 7 days, the first beginning on the habit start date", () => {
  const p = plan({ habitStart: "2027-01-06" }); // a Wednesday
  const w = weeksFor(p);
  assert.equal(w[0].start, "2027-01-06");
  assert.equal(w[0].range, "Jan 6 to Jan 12");
  assert.equal(w.length, 52);
  assert.equal(w[51].start, "2027-12-29");
  assert.ok(w.every((x, i) => i === 0 || new Date(x.start + "T00:00:00Z") - new Date(w[i - 1].start + "T00:00:00Z") === 7 * 86400000));
});

test("weeksFor: the habit start sets the schedule, not the plan dates", () => {
  const p = plan({ habitStart: "2027-02-10" });
  assert.equal(weeksFor(p)[0].start, "2027-02-10");
  assert.equal(habitStartOf(p), "2027-02-10");
});

test("rekeyCheckins keeps each week's mark when the habit start moves", () => {
  const p = plan({ habitStart: "2027-01-04", checkins: { "2027-01-04": { status: "on", note: "a" }, "2027-02-08": { status: "off", note: "b" } } });
  const moved = rekeyCheckins(p, "2027-01-01");
  assert.deepEqual(Object.keys(moved).sort(), ["2027-01-01", "2027-02-05"]);
  assert.equal(moved["2027-02-05"].note, "b");
  assert.deepEqual(rekeyCheckins({ ...p, checkins: moved, habitStart: "2027-01-01" }, "2027-01-04"), p.checkins);
});

test("weeksFor: falls back to the plan start, and is empty with no date at all", () => {
  assert.equal(habitStartOf(plan({ habitStart: "" })), "2027-01-04");
  assert.equal(weeksFor(plan({ habitStart: "" })).length, 52);
  assert.deepEqual(weeksFor(plan({ start: "", habitStart: "" })), []);
  assert.equal(weeksFor(plan({ end: "2027-01-01" })).length, 52); // a bad end date does not hide the check-ins
});

test("spanWeeks counts the weeks the plan dates touch", () => {
  assert.equal(spanWeeks(plan()), 12);
  assert.equal(spanWeeks(plan({ start: "2027-01-06", end: "2027-03-30" })), 13);
  assert.equal(spanWeeks(plan({ start: "2027-01-04", end: "2027-01-05" })), 1);
  assert.equal(spanWeeks(plan({ end: "2027-01-01" })), 0);
});

test("dateIssue", () => {
  assert.equal(dateIssue(plan()), null);
  assert.match(dateIssue(plan({ start: "" })), /Pick a start date/);
  assert.match(dateIssue(plan({ end: "2027-01-04" })), /after the start/);
  assert.match(dateIssue(plan({ end: "2027-01-03" })), /after the start/);
  assert.equal(dateIssue(plan({ end: "2028-01-09" })), null); // 370 days
  assert.match(dateIssue(plan({ end: "2028-01-12" })), /up to a year/); // 373 days
});

test("currentWeek", () => {
  const p = plan();
  assert.deepEqual(currentWeek(p, "2027-01-03"), { state: "before", index: 0 });
  assert.deepEqual(currentWeek(p, "2027-01-04"), { state: "during", index: 0 });
  assert.deepEqual(currentWeek(p, "2027-02-10"), { state: "during", index: 5 }); // Wed, week of Feb 8
  assert.deepEqual(currentWeek(p, "2027-03-29"), { state: "during", index: 12 }); // past the plan end, still inside the 52 weeks
  assert.deepEqual(currentWeek(p, "2028-01-02"), { state: "during", index: 51 });
  assert.deepEqual(currentWeek(p, "2028-01-03"), { state: "after", index: 51 });
  assert.deepEqual(currentWeek(plan({ start: "" , habitStart: "" }), "2027-02-10"), { state: "none", index: 0 });
  // habits start mid-week: today before that day is "before"
  assert.deepEqual(currentWeek(plan({ habitStart: "2027-01-06" }), "2027-01-04"), { state: "before", index: 0 });
  assert.deepEqual(currentWeek(plan({ habitStart: "2027-06-01" }), "2027-02-10"), { state: "before", index: 0 });
});

test("summary counts check-ins, milestones and days left", () => {
  const p = plan({
    milestones: [{ title: "A", due: "", done: true }, { title: "B", due: "", done: false }, { title: "", due: "", done: true }],
    checkins: { "2027-01-04": { status: "on", note: "" }, "2027-01-11": { status: "partly", note: "x" }, "2027-01-18": { status: "off", note: "" }, "2027-01-25": { status: "", note: "just a note" } },
  });
  const s = summary(p, "2027-03-18");
  assert.deepEqual(s.counts, { on: 1, partly: 1, off: 1 });
  assert.equal(s.weeksChecked, 3);
  assert.equal(s.weeksTotal, 52);
  assert.equal(s.milestonesTotal, 2); // untitled milestones are not counted
  assert.equal(s.milestonesDone, 1);
  assert.equal(s.daysLeft, 10);
  assert.equal(summary(plan({ end: "" }), "2027-03-18").daysLeft, null);
});

test("sanitizePlan clamps lengths, removes control characters and keeps only check-ins keyed by real dates", () => {
  const p = sanitizePlan({
    resolution: "a".repeat(500), specific: "x\u0000y\u202ez", start: "2027-02-30", end: "2027-03-28",
    milestones: [{ title: "T".repeat(300), due: "2027-01-01", done: "yes" }],
    checkins: {
      "2027-01-04": { status: "on", note: "ok" }, "2027-01-05": { status: "on", note: "any real date is kept" },
      "2027-01-11": { status: "bogus", note: "" }, "2027-01-18": { status: "off", note: "n".repeat(900) },
      "__proto__": { status: "on" }, "nope": { status: "on" }, "2027-01-25": "string",
    },
  });
  assert.equal(p.resolution.length, LIMITS.resolution);
  assert.equal(p.specific, "x y z");
  assert.equal(p.start, "");
  assert.equal(p.milestones.length, 3);
  assert.equal(p.milestones[0].title.length, LIMITS.milestone);
  assert.equal(p.milestones[0].done, false); // only true counts
  assert.deepEqual(Object.keys(p.checkins).sort(), ["2027-01-04", "2027-01-05", "2027-01-18"]);
  assert.equal(p.checkins["2027-01-18"].note.length, LIMITS.note);
  assert.equal({}.polluted, undefined);
});

test("sanitizePlan survives junk", () => {
  for (const junk of [null, undefined, 5, "text", [], [1, 2], { milestones: "x", checkins: [] }]) {
    const p = sanitizePlan(junk);
    assert.equal(p.milestones.length, 3);
    assert.deepEqual(p.checkins, {});
    assert.equal(typeof p.resolution, "string");
  }
});

test("sanitizePlan counts characters, not UTF-16 units (emoji safe)", () => {
  const p = sanitizePlan({ resolution: "\u{1F331}".repeat(200) });
  assert.equal(Array.from(p.resolution).length, LIMITS.resolution);
});

test("isBlank ignores dates but not writing", () => {
  assert.equal(isBlank(emptyPlan("2027-01-04")), true);
  assert.equal(isBlank(plan({ resolution: "x" })), false);
  assert.equal(isBlank(plan({ milestones: [{ title: "", due: "", done: true }] })), false);
  assert.equal(isBlank(plan({ checkins: { "2027-01-04": { status: "on", note: "" } } })), false);
  assert.equal(isBlank(null), true);
});

test("every example is complete, ordered, in range and passes its own nudges", () => {
  assert.ok(EXAMPLES.length >= 6);
  for (const ex of EXAMPLES) {
    const p = planFromExample(ex.id, "2027-01-04");
    assert.ok(p.resolution && p.specific && p.measurable && p.achievable && p.relevant, ex.id);
    assert.ok(/\d/.test(p.measurable), `${ex.id} measurable has a number`);
    assert.equal(p.milestones.filter((m) => m.title).length, 3, ex.id);
    assert.equal(dateIssue(p), null, ex.id);
    assert.deepEqual(nudges(p), [], `${ex.id}: ${JSON.stringify(nudges(p))}`);
    assert.equal(mentionsHealth(p), ex.id === "gym", ex.id); // the gym example shows the neutral note
    assert.equal(p.milestones[2].due, p.end, ex.id);
  }
  assert.equal(planFromExample("nope", "2027-01-04").resolution, DEFAULT_TEXT.resolution); // unknown id gives the starting plan
});

test("nudges: each rule fires on its own case", () => {
  const ids = (p) => nudges(p).map((n) => n.id);
  assert.deepEqual(ids(plan()), ["resolution"]);
  assert.ok(ids(plan({ resolution: "Be better with money" })).includes("vague"));
  assert.ok(!ids(plan({ resolution: "Save $50 more each week" })).includes("vague")); // has a number
  assert.ok(ids(plan({ resolution: "Read", specific: "Read books" })).includes("specific"));
  assert.ok(ids(plan({ resolution: "Read", measurable: "Finish lots of books" })).includes("measurable"));
  assert.ok(!ids(plan({ resolution: "Read", measurable: "12 books" })).includes("measurable"));
  assert.ok(ids(plan({ resolution: "Read", achievable: "Easy" })).includes("achievable"));
  assert.ok(ids(plan({ resolution: "Read", end: "2027-01-02" })).includes("dates"));
  assert.ok(ids(plan({ resolution: "Read", end: "2027-09-01" })).includes("long"));
  assert.ok(ids(plan({ resolution: "Read" })).includes("milestones"));
  const ms = (a, b, c) => [{ title: "a", due: a, done: false }, { title: "b", due: b, done: false }, { title: "c", due: c, done: false }];
  assert.ok(ids(plan({ resolution: "Read", milestones: ms("2027-02-01", "2027-01-20", "2027-03-01") })).includes("order"));
  assert.ok(ids(plan({ resolution: "Read", milestones: ms("2027-02-01", "2027-03-01", "2027-05-01") })).includes("range"));
  assert.ok(!ids(plan({ resolution: "Read", milestones: ms("2027-02-01", "2027-03-01", "2027-03-28") })).includes("range"));
});

test("health note flags the person's own health words but never blocks", () => {
  assert.equal(mentionsHealth(plan({ resolution: "Exercise more" })), true);
  assert.equal(mentionsHealth(plan({ specific: "Go to the gym three times a week" })), true);
  assert.equal(mentionsHealth(plan({ measurable: "Lose 10 pounds" })), true);
  assert.equal(mentionsHealth(plan({ relevant: "Better sleep" })), true);
  assert.equal(mentionsHealth(plan({ resolution: "Read one book a month" })), false);
  assert.equal(mentionsHealth(plan({ resolution: "Save for a weekend trip" })), false);
});

test("planToText is hand-checked", () => {
  const p = plan({
    resolution: "Read one book a month", specific: "20 minutes after dinner", measurable: "12 books",
    milestones: [{ title: "Book one", due: "2027-02-01", done: true }, { title: "Book two", due: "", done: false }, { title: "", due: "", done: false }],
    checkins: { "2027-01-04": { status: "on", note: "Started" } },
  });
  const t = planToText(p, "2027-01-10").split("\n");
  assert.equal(t[0], "Fresh Start Plan: Read one book a month");
  assert.equal(t[1], "Jan 4, 2027 to Mar 28, 2027");
  assert.ok(t.includes("Specific: 20 minutes after dinner"));
  assert.ok(t.includes("Achievable: -"));
  assert.ok(t.includes("Time-bound: Jan 4, 2027 to Mar 28, 2027"));
  assert.ok(t.includes("[x] 1. Book one (by Feb 1, 2027)"));
  assert.ok(t.includes("[ ] 2. Book two"));
  assert.ok(t.includes("[ ] 3. -"));
  assert.ok(t.includes("Habits start: Jan 4, 2027"));
  assert.ok(t.includes("Weekly check-ins (1 of 52)"));
  assert.ok(t.includes("Week 52 (Dec 27 to Jan 2): not yet"));
  assert.ok(t.includes("Week 1 (Jan 4 to Jan 10): On track. Started"));
  assert.ok(t.includes("Week 2 (Jan 11 to Jan 17): not yet"));
});

test("export then import round trips; bad files are rejected", () => {
  const p = planFromExample("read", "2027-01-04");
  p.checkins = { "2027-01-04": { status: "partly", note: "<img src=x onerror=alert(1)>" } };
  const json = exportJson(p, new Date("2027-01-10T12:00:00Z"));
  const data = JSON.parse(json);
  assert.equal(data.app, "fresh-start-planner");
  assert.equal(data.exportedAt, "2027-01-10T12:00:00.000Z");
  const back = parseImport(json);
  assert.equal(back.ok, true);
  assert.deepEqual(back.plan, sanitizePlan(p));
  assert.equal(back.plan.checkins["2027-01-04"].note, "<img src=x onerror=alert(1)>"); // kept as plain text; the UI never renders it as HTML
  assert.deepEqual(parseImport("not json"), { ok: false, reason: "not-json" });
  assert.deepEqual(parseImport("x".repeat(LIMITS.importBytes + 1)), { ok: false, reason: "too-large" });
  assert.deepEqual(parseImport(JSON.stringify({ app: "other", v: 1, plan: {} })), { ok: false, reason: "not-plan" });
  assert.deepEqual(parseImport(JSON.stringify({ app: "fresh-start-planner", v: 2, plan: {} })), { ok: false, reason: "not-plan" });
  assert.deepEqual(parseImport(JSON.stringify({ app: "fresh-start-planner", v: 1 })), { ok: false, reason: "not-plan" });
  assert.deepEqual(parseImport("null"), { ok: false, reason: "not-plan" });
  assert.deepEqual(parseImport(42), { ok: false, reason: "not-json" });
});

test("export file name", () => {
  assert.equal(exportFileName("2027-01-10"), "fresh-start-plan-2027-01-10.json");
  assert.equal(exportFileName("junk"), "fresh-start-plan-export.json");
});

test("statuses are the three used in the UI", () => {
  assert.deepEqual(STATUSES.map((s) => s.label), ["On track", "Partly", "Off track"]);
});

test("a new plan starts with editable sample text that counts as blank until changed", () => {
  const p = emptyPlan("2027-01-04");
  assert.equal(p.resolution, "Read one book a month");
  assert.equal(p.specific, DEFAULT_TEXT.specific);
  assert.deepEqual(p.milestones.map((m) => m.title), ["Finish book one", "Halfway there", "Done"]);
  assert.equal(isBlank(p), true);
  assert.equal(isBlank({ ...p, resolution: "Learn to knit" }), false);
  assert.equal(isBlank({ ...p, milestones: p.milestones.map((m, i) => (i === 1 ? { ...m, done: true } : m)) }), false);
  const w = withoutSamples({ ...p, measurable: "20 books" });
  assert.equal(w.resolution, "");
  assert.equal(w.specific, "");
  assert.equal(w.measurable, "20 books");
  assert.deepEqual(w.milestones.map((m) => m.title), ["", "", ""]);
});

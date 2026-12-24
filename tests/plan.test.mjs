import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyPlan, sanitizePlan, isBlank, planFromExample, dateIssue, suggestMilestoneDates, weeksFor, currentWeek,
  summary, nudges, mentionsHealth, planToText, exportJson, exportFileName, parseImport, LIMITS, STATUSES,
} from "../lib/plan.mjs";
import { EXAMPLES } from "../lib/examples.mjs";

const plan = (over = {}) => sanitizePlan({ ...emptyPlan("2027-01-04"), ...over });

test("emptyPlan starts on the given day and ends on the last day of week 12", () => {
  const p = emptyPlan("2027-01-04");
  assert.equal(p.start, "2027-01-04");
  assert.equal(p.end, "2027-03-28"); // 83 days later, a Sunday
  assert.equal(p.milestones.length, 3);
  assert.equal(weeksFor(p).length, 12);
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
  assert.equal(w.length, 12);
  assert.equal(w[0].start, "2027-01-04");
  assert.equal(w[0].range, "Jan 4 to Jan 10");
  assert.equal(w[10].start, "2027-03-15"); // the week after the 2027-03-14 change
  assert.equal(w[11].end, "2027-03-28");
  assert.ok(w.every((x) => new Date(x.start + "T00:00:00Z").getUTCDay() === 1));
});

test("weeksFor: a Wednesday start gets a Monday-based first week and 13 weeks", () => {
  const p = plan({ start: "2027-01-06", end: "2027-03-30" });
  const w = weeksFor(p);
  assert.equal(w[0].start, "2027-01-04");
  assert.equal(w.length, 13);
  assert.equal(w[12].start, "2027-03-29");
});

test("weeksFor: one-day plan and invalid dates", () => {
  assert.equal(weeksFor(plan({ start: "2027-01-04", end: "2027-01-05" })).length, 1);
  assert.deepEqual(weeksFor(plan({ end: "2027-01-01" })), []);
  assert.deepEqual(weeksFor(plan({ start: "" })), []);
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
  assert.deepEqual(currentWeek(p, "2027-03-28"), { state: "during", index: 11 });
  assert.deepEqual(currentWeek(p, "2027-03-29"), { state: "after", index: 11 });
  assert.deepEqual(currentWeek(plan({ start: "" }), "2027-02-10"), { state: "none", index: 0 });
  // plan starting mid-week: today in the first partial week
  assert.deepEqual(currentWeek(plan({ start: "2027-01-06", end: "2027-03-30" }), "2027-01-04"), { state: "before", index: 0 });
});

test("summary counts check-ins, milestones and days left", () => {
  const p = plan({
    milestones: [{ title: "A", due: "", done: true }, { title: "B", due: "", done: false }, { title: "", due: "", done: true }],
    checkins: { "2027-01-04": { status: "on", note: "" }, "2027-01-11": { status: "partly", note: "x" }, "2027-01-18": { status: "off", note: "" }, "2027-01-25": { status: "", note: "just a note" } },
  });
  const s = summary(p, "2027-03-18");
  assert.deepEqual(s.counts, { on: 1, partly: 1, off: 1 });
  assert.equal(s.weeksChecked, 3);
  assert.equal(s.weeksTotal, 12);
  assert.equal(s.milestonesTotal, 2); // untitled milestones are not counted
  assert.equal(s.milestonesDone, 1);
  assert.equal(s.daysLeft, 10);
  assert.equal(summary(plan({ end: "" }), "2027-03-18").daysLeft, null);
});

test("sanitizePlan clamps lengths, removes control characters and keeps only real Monday check-ins", () => {
  const p = sanitizePlan({
    resolution: "a".repeat(500), specific: "x\u0000y\u202ez", start: "2027-02-30", end: "2027-03-28",
    milestones: [{ title: "T".repeat(300), due: "2027-01-01", done: "yes" }],
    checkins: {
      "2027-01-04": { status: "on", note: "ok" }, "2027-01-05": { status: "on", note: "a Tuesday" },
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
  assert.deepEqual(Object.keys(p.checkins).sort(), ["2027-01-04", "2027-01-18"]);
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
    assert.equal(mentionsHealth(p), false, ex.id);
    assert.equal(p.milestones[2].due, p.end, ex.id);
  }
  assert.equal(planFromExample("nope", "2027-01-04").resolution, "");
});

test("nudges: each rule fires on its own case", () => {
  const ids = (p) => nudges(p).map((n) => n.id);
  assert.deepEqual(ids(emptyPlan("2027-01-04")), ["resolution"]);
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
  assert.ok(t.includes("Weekly check-ins (1 of 12)"));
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

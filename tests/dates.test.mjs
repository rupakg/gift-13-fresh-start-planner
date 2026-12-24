// Hand-checked calendar cases. Weekdays: 2027-01-01 is a Friday, so 2027-01-04 is a Monday.
import test from "node:test";
import assert from "node:assert/strict";
import { isIsoDate, addDays, daysBetween, weekday, mondayOf, formatShort, formatLong, localDate } from "../lib/dates.mjs";

test("isIsoDate accepts real dates and rejects the rest", () => {
  assert.ok(isIsoDate("2027-01-04"));
  assert.ok(isIsoDate("2028-02-29"));
  for (const bad of ["2027-02-30", "2027-13-01", "2027-1-4", "", null, undefined, 20270104, "2027-02-29"]) assert.equal(isIsoDate(bad), false, String(bad));
});

test("addDays crosses month, year and leap day", () => {
  assert.equal(addDays("2027-01-31", 1), "2027-02-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("daylight saving never moves a date (US changes 2027-03-14 and 2027-11-07)", () => {
  assert.equal(addDays("2027-03-13", 1), "2027-03-14");
  assert.equal(addDays("2027-03-14", 1), "2027-03-15");
  assert.equal(addDays("2027-11-06", 1), "2027-11-07");
  assert.equal(daysBetween("2027-03-13", "2027-03-15"), 2);
  assert.equal(daysBetween("2027-11-06", "2027-11-08"), 2);
  assert.equal(daysBetween("2027-01-01", "2028-01-01"), 365);
  assert.equal(daysBetween("2027-01-10", "2027-01-04"), -6);
});

test("weekday and mondayOf (weeks run Monday to Sunday)", () => {
  assert.equal(weekday("2027-01-04"), 1); // Monday
  assert.equal(weekday("2027-01-01"), 5); // Friday
  assert.equal(weekday("2027-01-03"), 0); // Sunday
  assert.equal(mondayOf("2027-01-04"), "2027-01-04");
  assert.equal(mondayOf("2027-01-01"), "2026-12-28");
  assert.equal(mondayOf("2027-01-03"), "2026-12-28");
  assert.equal(mondayOf("2027-03-14"), "2027-03-08");
});

test("formatting is fixed English and not locale dependent", () => {
  assert.equal(formatShort("2027-01-04"), "Jan 4");
  assert.equal(formatShort("2027-12-31"), "Dec 31");
  assert.equal(formatLong("2027-03-09"), "Mar 9, 2027");
});

test("localDate uses the local calendar date", () => {
  assert.equal(localDate(new Date(2027, 0, 4, 23, 59)), "2027-01-04");
  assert.equal(localDate(new Date(2027, 0, 4, 0, 1)), "2027-01-04");
  assert.equal(localDate(new Date(2027, 11, 31)), "2027-12-31");
});

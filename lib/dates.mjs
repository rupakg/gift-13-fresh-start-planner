// Calendar-date helpers on "YYYY-MM-DD" strings. All math runs on UTC midnight, so daylight-saving changes never move a date.
// Pure and DOM-free.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86400000;

const toUtc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = (ms) => { const t = new Date(ms); return `${String(t.getUTCFullYear()).padStart(4, "0")}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`; };

/** True for a real calendar date written as YYYY-MM-DD (rejects 2027-02-30). */
export function isIsoDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return fromUtc(toUtc(s)) === s;
}

/** Today's date on this device (local calendar date, not UTC). */
export function localDate(d = new Date()) {
  return `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDays(iso, n) { return fromUtc(toUtc(iso) + Math.round(n) * DAY_MS); }

/** Whole days from a to b (negative when b is earlier). */
export function daysBetween(a, b) { return Math.round((toUtc(b) - toUtc(a)) / DAY_MS); }

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(iso) { return new Date(toUtc(iso)).getUTCDay(); }

/** The Monday on or before the date. Weeks in this app run Monday to Sunday. */
export function mondayOf(iso) { return addDays(iso, -((weekday(iso) + 6) % 7)); }

/** "Jan 4" */
export function formatShort(iso) { const [, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}`; }

/** "Jan 4, 2027" */
export function formatLong(iso) { return `${formatShort(iso)}, ${iso.slice(0, 4)}`; }

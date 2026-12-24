// Saving the plan on this device (localStorage). Pure helpers: pass in a storage-like object.
// Safe when storage is missing, full, blocked (private mode) or holds damaged data.
import { sanitizePlan, isBlank } from "./plan.mjs";

export const STORAGE_KEY = "fresh-start-planner.plan.v1";

/** @returns the saved plan, or null when nothing usable is saved. */
export function loadPlan(storage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 1) return null;
    return sanitizePlan(data.plan);
  } catch {
    return null;
  }
}

/** @returns true when written. A blank plan removes the entry instead. */
export function savePlan(storage, plan) {
  try {
    if (!storage) return false;
    if (isBlank(plan)) { storage.removeItem(STORAGE_KEY); return true; }
    storage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, plan: sanitizePlan(plan) }));
    return true;
  } catch {
    return false;
  }
}

export function clearPlan(storage) {
  try { storage?.removeItem(STORAGE_KEY); return true; } catch { return false; }
}

/** The storage object, or null when the browser blocks it. */
export function getStorage() {
  try {
    const s = window.localStorage;
    const k = "__fsp_probe__";
    s.setItem(k, "1"); s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}

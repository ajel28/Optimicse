/**
 * Wellness check-in module (Part B, B1).
 *
 * A fast daily pre-session check-in — sleep, energy, readiness and a
 * soccer-focussed soreness map — written to the per-user state and
 * read by the tracker calendar, insights readiness and the prep card.
 *
 * One record per local calendar date; re-submitting the same day
 * upserts (never duplicates).
 */

import { getState, setState } from "./state.js";

export const SORENESS_REGIONS = [
  { id: "hamstring", label: "Hamstring" },
  { id: "groin", label: "Groin" },
  { id: "quadriceps", label: "Quadriceps" },
  { id: "knee", label: "Knee" },
  { id: "ankle", label: "Ankle/Foot" },
  { id: "lowerback", label: "Lower back" },
];

export function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

export function getWellness() {
  return getState().wellness || [];
}

export function findToday() {
  return findForDate(todayStr());
}

export function findForDate(date) {
  return getWellness().find((w) => w.date === date) || null;
}

export function saveToday({ sleep, energy, readiness, soreness }) {
  const state = getState();
  const today = todayStr();
  const wellness = getWellness();
  const idx = wellness.findIndex((w) => w.date === today);
  const record = {
    date: today,
    sleep: Math.max(1, Math.min(5, Number(sleep) || 1)),
    energy: Math.max(1, Math.min(10, Number(energy) || 1)),
    readiness: Math.max(1, Math.min(10, Number(readiness) || 1)),
    soreness: {},
  };
  for (const region of SORENESS_REGIONS) {
    const v = soreness && soreness[region.id];
    record.soreness[region.id] = Math.max(0, Math.min(3, Number(v) || 0));
  }

  const next = idx >= 0 ? wellness.slice() : [...wellness];
  if (idx >= 0) next[idx] = record;
  else next.push(record);

  setState({ ...state, wellness: next });
  return record;
}

export function sorenessAverage(record) {
  const vals = Object.values(record?.soreness || {});
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function soreRegions(record) {
  if (!record?.soreness) return [];
  return SORENESS_REGIONS.filter((r) => (record.soreness[r.id] || 0) >= 2).map((r) => r.label);
}

/**
 * Flat summary for the last `days` check-ins (or all if fewer exist).
 */
export function recentWellness(days = 7) {
  return getWellness()
    .slice(-days)
    .reverse();
}
/**
 * Performance-analysis helpers (Part B, B7 + plan-vs-actual + B2).
 *
 *   loadAlert()      — acute:chronic workload warning (informational)
 *   planVsActual()   — coach plan days vs. logged sessions this week
 *   personalBests()  — auto-detected personal records from history
 *
 * All date handling uses local `YYYY-MM-DD` strings (see utils.js).
 */

import { parseDateLocal } from "./utils.js";
import { computeLoad, loadTier } from "./load.js";

// ── Tier ranking for plan-vs-actual comparison ───────────────────
const TIER_RANK = { Light: 1, Easy: 2, Moderate: 3, Hard: 4, "Very hard": 5, Extreme: 6 };

function sessionDate(s) {
  return String(s.date || "").slice(0, 10);
}

function avg(nums) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

function daysAgo(dateStr, now) {
  return Math.floor((now - parseDateLocal(dateStr)) / (1000 * 60 * 60 * 24));
}

/**
 * Acute:Chronic workload warning. Returns null when there's nothing
 * to worry about, otherwise an informational notice (never alarming).
 *
 * @param {Array} sessions  sessions (optionally already sport-filtered)
 * @param {Date} now
 */
export function loadAlert(sessions, now = new Date()) {
  const withLoad = sessions.map((s) => ({ ...s, _load: s.load || computeLoad(s) }));

  const acute = withLoad.filter((s) => daysAgo(s.date, now) <= 7);
  const chronic = withLoad.filter((s) => daysAgo(s.date, now) <= 28);

  const acuteAvg = avg(acute.map((s) => s._load));
  const chronicAvg = avg(chronic.map((s) => s._load));
  if (!acuteAvg || !chronicAvg) return null;

  const ratio = acuteAvg / chronicAvg;

  if (ratio >= 1.5) {
    return {
      level: "notice",
      ratio,
      acuteAvg,
      chronicAvg,
      sessions7: acute.length,
      message:
        acute.length >= 3
          ? `Your last 7 days are loading at ${ratio.toFixed(1)}× your 4-week baseline. Keep your next 2–3 sessions lighter to protect recovery.`
          : `Your recent sessions are loading at ${ratio.toFixed(1)}× your 4-week baseline. Watch the next few days.`,
    };
  }
  if (ratio >= 1.25) {
    return {
      level: "info",
      ratio,
      acuteAvg,
      chronicAvg,
      sessions7: acute.length,
      message: `Load is creeping up (${ratio.toFixed(1)}× your baseline). A light day now keeps you in the safe zone.`,
    };
  }
  return null;
}

/**
 * Compare a coach's block plan against logged sessions for the current
 * Monday-aligned week (past days retro-active, future days labelled
 * "upcoming").
 *
 * @param {object} plan      the block plan (planner.js planForWeek shape)
 * @param {Array}  sessions  logged sessions (sport-filtered)
 * @param {Date}   now
 * @returns {object} { days[], summary{} }
 */
export function planVsActual(plan, sessions = [], now = new Date()) {
  const DAY_INDEX = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };
  const days = [];

  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  const mondayOffset = (end.getDay() + 6) % 7;
  end.setDate(end.getDate() - mondayOffset);

  const planned = plan?.sessions?.[plan.activeWeek || 1] || [];
  for (const item of planned) {
    const day = typeof item === "string" ? item : item.day;
    const intensity = typeof item === "string" ? "moderate" : item.intensity || "moderate";
    const idx = DAY_INDEX[day];
    if (idx === undefined) continue;

    const date = new Date(end);
    date.setDate(date.getDate() + idx);
    const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const isFuture = date.getTime() > now.getTime();

    const logged = sessions.filter((s) => sessionDate(s) === dateStr);
    const actualRow = logged.length
      ? {
          load: Math.round(logged.reduce((sum, s) => sum + (s.load || computeLoad(s)), 0)),
          tier: loadTier(Math.round(logged.reduce((sum, s) => sum + (s.load || computeLoad(s)), 0))),
          sessions: logged.length,
        }
      : null;

    const EXPECTED = { light: 2, moderate: 3, hard: 4 };
    let verdict = isFuture ? "upcoming" : "missed";
    if (actualRow) {
      const diff = TIER_RANK[actualRow.tier] - EXPECTED[intensity];
      if (diff >= 1) verdict = "over";
      else if (diff <= -1) verdict = "under";
      else verdict = "on-target";
    }

    days.push({ day, intensity, date: dateStr, actual: actualRow, verdict });
  }

  const summary = {
    planned: days.length,
    logged: days.filter((d) => d.actual).length,
    onTarget: days.filter((d) => d.verdict === "on-target").length,
    over: days.filter((d) => d.verdict === "over").length,
    under: days.filter((d) => d.verdict === "under").length,
    missed: days.filter((d) => d.verdict === "missed").length,
    upcoming: days.filter((d) => d.verdict === "upcoming").length,
  };
  return { days, summary };
}

/**
 * Auto-adjustment note: when any planned day in the last 7 days ran
 * hotter than intended, the next recommendations are trimmed.
 */
export function planPressure(plan, sessions, now = new Date()) {
  const { summary } = planVsActual(plan, sessions, now);
  const recentOver = summary.over + summary.missed > 0;
  if (!recentOver) return null;
  if (summary.over)
    return "One planned day ran hotter than intended last week — today's recommendation is deliberately lighter.";
  return "You missed planned days last week — easing back in starts light.";
}

/**
 * Auto-detect personal records from a session list, one value per metric.
 */
export function personalBests(sessions) {
  const best = { topSpeed: null, distance: null, sprints: null, load: null };
  for (const s of sessions) {
    const load = Number(s.load) || computeLoad(s);
    if (Number(s.speed) > 0 && (!best.topSpeed || Number(s.speed) > best.topSpeed.value)) {
      best.topSpeed = { value: Number(s.speed), date: s.date };
    }
    if (Number(s.distance) > 0 && (!best.distance || Number(s.distance) > best.distance.value)) {
      best.distance = { value: Number(s.distance), date: s.date };
    }
    if (Number(s.sprints) > 0 && (!best.sprints || Number(s.sprints) > best.sprints.value)) {
      best.sprints = { value: Number(s.sprints), date: s.date };
    }
    if (load > 0 && (!best.load || load > best.load.value)) {
      best.load = { value: load, date: s.date };
    }
  }
  return best;
}

/**
 * Which records a newly-logged session just broke (excluding itself).
 */
export function newPBs(session, previousSessions) {
  const before = personalBests(previousSessions);
  const broke = [];
  const load = Number(session.load) || computeLoad(session);
  if (Number(session.speed) > (before.topSpeed?.value || 0)) broke.push({ metric: "topSpeed", label: "Top speed", value: session.speed, unit: "km/h" });
  if (Number(session.distance) > (before.distance?.value || 0)) broke.push({ metric: "distance", label: "Distance", value: session.distance, unit: "km" });
  if (Number(session.sprints) > (before.sprints?.value || 0)) broke.push({ metric: "sprints", label: "Sprints", value: session.sprints, unit: "reps" });
  if (load > (before.load?.value || 0)) broke.push({ metric: "load", label: "Session load", value: load, unit: "" });
  return broke;
}
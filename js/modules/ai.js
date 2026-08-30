/**
 * OPTIMICSE AI Training Insight
 *
 * One function, two backends:
 *
 *   getTrainingInsight({ sessions, sport, now })
 *
 * 1. Live model (swap point): point `callLiveModel` at your LLM endpoint
 *    and flip `USE_LIVE_MODEL` to true. The rest of the app never changes.
 * 2. Local engine (default, offline): analyses the athlete's own history
 *    and writes data-derived coaching observations. No API key, no cost,
 *    deterministic — and a faithful stand-in for the real thing.
 */

import { computeLoad, loadTier } from "./load.js";
import { SOCCER_FILTERS } from "./state.js";
import { parseDateLocal } from "./utils.js";

const USE_LIVE_MODEL = false;

const SPRINT_AREAS = ["Speed & agility"];
const RECOVERY_AREAS = ["Recovery", "Mobility"];
const SKILL_BOOST = ["Shooting", "Passing", "Dribbling", "First touch"];

// ── Swap point ───────────────────────────────────────────────────
async function callLiveModel({ sessions, sport, now }) {
  // Example: POST to your endpoint
  // const res = await fetch(import.meta.env.VITE_AI_URL + "/insight", {
  //   method: "POST",
  //   headers: { "Content-Type": "application/json" },
  //   body: JSON.stringify({ sessions, sport, now }),
  // });
  // return res.json();
  throw new Error("Live model not configured");
}

// ── Helpers ──────────────────────────────────────────────────────
function dayLabel(iso) {
  return parseDateLocal(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function sessionLoad(s) {
  return s.load ? Number(s.load) : computeLoad(s);
}

function daysSince(iso, now) {
  const ms = parseDateLocal(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((now.getTime() - ms) / 86400000));
}

function avg(xs) {
  if (!xs.length) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

// ── Local engine ─────────────────────────────────────────────────
function analyze({ sessions, sport, now = new Date() }) {
  if (!sessions || sessions.length === 0) {
    return {
      source: "local",
      generatedAt: now.toISOString(),
      headline: `Log a ${sport || ""} session to unlock your training insight.`,
      findings: [
        {
          icon: "&#127919;",
          heading: "Start with a baseline",
          body: `Record your first ${sport || "session"} and the insight engine will spot your load patterns, recovery rhythm, and the fastest win to train smarter.`,
        },
      ],
    };
  }

  const ranked = sessions
    .map((s) => ({ ...s, _load: sessionLoad(s) }))
    .slice()
    .sort((a, b) => parseDateLocal(a.date) - parseDateLocal(b.date));

  const n = ranked.length;
  const latest = ranked[n - 1];
  const recency = daysSince(latest.date, now) ?? 0;

  const loads = ranked.map((s) => s._load);
  const avgLoad = Math.round(avg(loads));
  const avgDuration = Math.round(avg(ranked.map((s) => Number(s.duration) || 0)));
  const avgSprints = Math.round(avg(ranked.map((s) => Number(s.sprints) || 0)));

  const best = ranked.reduce((a, b) => (b._load > a._load ? b : a));

  // Trend: last 3 sessions vs the three before them
  const recent = loads.slice(-3);
  const prior = loads.slice(-6, -3);
  const recentAvg = avg(recent);
  const priorAvg = avg(prior);
  const delta = prior.length ? recentAvg - priorAvg : null;
  const trend =
    delta === null
      ? "building your baseline"
      : delta > 300
        ? "rising steadily"
        : delta < -300
          ? "easing off"
          : "staying consistent";

  const d7 = (s) => (daysSince(s.date, now) ?? Infinity) <= 7;
  const d14 = (s) => (daysSince(s.date, now) ?? Infinity) <= 14;
  const last7 = ranked.filter(d7).length;
  const last14 = ranked.filter(d14).length;
  const sessionsPerWeek = (last14 / 2).toFixed(1).replace(/\.0$/, "");

  const tier = loadTier(avgLoad);

  const findings = [];
  const intro =
    delta === null
      ? "Keep logging and the trend line will firm up after a couple more sessions."
      : delta > 300
        ? `Your last three sessions averaged ${Math.round(recentAvg).toLocaleString()} load — ${Math.round(delta).toLocaleString()} above the three before them. That build is on purpose: bank a lighter recovery session before the next hard block.`
        : delta < -300
          ? `The last three sessions averaged ${Math.round(recentAvg).toLocaleString()} load, down ${Math.round(-delta).toLocaleString()} from the previous block. Decide whether that is taper or drift.`
          : `Your load is holding steady around ${Math.round(recentAvg).toLocaleString()} per session — a sustainable rhythm.`;

  findings.push({
    icon: "&#9889;",
    heading: "Load trend",
    body: intro,
  });

  findings.push({
    icon: "&#127937;",
    heading: "Best session",
    body: `${dayLabel(best.date)} tops your log at ${best._load.toLocaleString()} load (${loadTier(best._load)}), driven by ${Number(best.distance || 0).toFixed(1)}km, ${Number(best.sprints || 0)} sprints across ${Number(best.duration || 0)} minutes.`,
  });

  findings.push({
    icon: "&#128161;",
    heading: "Volume profile",
    body: `${n} session${n === 1 ? "" : "s"} in ${sport || "your sport"}: an average of ${avgLoad.toLocaleString()} load (${tier.toLowerCase()}) over ${avgDuration} minutes with ${avgSprints} sprints each.`,
  });

  if (n >= 3) {
    findings.push({
      icon: "&#128197;",
      heading: "Cadence",
      body: `Roughly ${sessionsPerWeek} session${Number(sessionsPerWeek) === 1 ? "" : "s"} per week over the last fortnight (${last14} total). ${last7 === 0 ? "This week is a blank page — a session between now and the weekend would keep momentum." : ""}`,
    });
  }

  // Next-step guidance keyed to freshness + load
  if (recency >= 3) {
    findings.push({
      icon: "&#128141;",
      heading: "Fresh legs",
      body: `You are ${recency} day${recency === 1 ? "" : "s"} since your last session. Perfect window for a harder training block today — the fatigue buffer is already cleared.`,
    });
  } else if (latest._load > avgLoad * 1.2) {
    findings.push({
      icon: "&#128732;",
      heading: "Big day, light next",
      body: `Your most recent session ran well above your average load. Keep the next one light or recovery so the body can absorb the work.`,
    });
  } else {
    findings.push({
      icon: "&#128640;",
      heading: "In rhythm",
      body: `Last session ${recency === 0 ? "was today" : `was ${recency} day${recency === 1 ? "" : "s"} ago`} at a load consistent with your baseline — the natural next step is to keep the same tempo and push one variable (distance, sprints, or speed) a touch further.`,
    });
  }

  let headline = `Your ${sport || "training"} is ${trend}.`;
  if (avgLoad > 5500) headline = `${trend[0].toUpperCase()}${trend.slice(1)} — and at ${avgLoad.toLocaleString()} average load you are training hard. Protect recovery.`;
  else if (avgLoad < 2500) headline = `Your ${sport || "training"} is ${trend}, with room to push intensity.`;

  return {
    source: "local",
    generatedAt: now.toISOString(),
    headline,
    findings,
  };
}

/**
 * Training insight for a sport's session history.
 * @returns {Promise<{source:string, generatedAt:string, headline:string, findings:Array<{icon:string,heading:string,body:string}>}>}
 */
export async function getTrainingInsight({ sessions = [], sport = "", now }) {
  if (USE_LIVE_MODEL) {
    try {
      return await callLiveModel({ sessions, sport, now });
    } catch (err) {
      console.warn("Live model failed, falling back to local engine", err);
    }
  }
  return analyze({ sessions, sport, now });
}

// ── Video coach ─────────────────────────────────────────────────
// Suggests a couple of development videos from the drill library,
// scored against the athlete's selected focus areas plus their own
// training history (volume, sprint work, load). Deterministic local
// engine with the same swap point as the training insight.

function normalizeArea(a) {
  return String(a).trim().toLowerCase();
}

function seededRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWith(rand, xs) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

function trainingSignals(sessions, now) {
  const d7 = (s) => (daysSince(s.date, now) ?? Infinity) <= 7;
  const last7 = (sessions || []).filter(d7);
  if (!last7.length) return {};
  const avgLoad = avg(last7.map(sessionLoad));
  const totalSprints = last7.reduce((n, s) => n + (Number(s.sprints) || 0), 0);
  return { totalSprints, avgLoad };
}

function scoreDrill(drill, selectedAreas, areaToGroup, groupAreas, signals) {
  const drillAreas = new Set(drill.areas.map(normalizeArea));
  const exact = selectedAreas.filter((sel) => drillAreas.has(normalizeArea(sel)));
  const siblings = selectedAreas.filter((sel) => {
    const norm = normalizeArea(sel);
    return !drillAreas.has(norm) && [...groupAreas.get(areaToGroup.get(norm))].some((a) => drillAreas.has(a));
  });

  let score = 0;
  let contextReason = "";
  if (exact.length) score += 3 * exact.length;
  if (siblings.length) score += 1 * siblings.length;

  if (signals && signals.totalSprints !== undefined && signals.totalSprints < 15) {
    const touchesSprint = drill.areas.some((a) => SPRINT_AREAS.includes(a));
    if (touchesSprint) {
      score += 2;
      contextReason = `Only ${Math.round(signals.totalSprints)} sprints this week — low sprint volume, so this pays off fastest.`;
    }
  }
  if (signals && signals.avgLoad !== undefined && signals.avgLoad > 5000) {
    const touchesRecovery = drill.areas.some((a) => RECOVERY_AREAS.includes(a));
    if (touchesRecovery) {
      score += 2;
      contextReason = "Heavy training week — pair it with useful recovery work.";
    }
  } else if (signals && signals.avgLoad !== undefined && signals.avgLoad > 0 && signals.avgLoad < 2000) {
    const touchesSkill = drill.areas.some((a) =>
      SKILL_BOOST.includes(a)
    );
    if (touchesSkill) {
      score += 1;
      contextReason = "Light week — keep the technical reps sharp.";
    }
  }

  return { score, exact, siblings, contextReason };
}

function drillReason({ exact, siblings, contextReason, drill, sport }) {
  if (exact.length) return `Matched to your ${exact[0]} focus.`;
  if (siblings.length) return `Works the ${siblings[0]} side of your focus.`;
  if (contextReason) return contextReason;
  return `A versatile base for ${sport || "your training"}.`;
}

function pickDrills({ drills, selectedAreas, sport, sessions, completed, goalCount, seed }) {
  const areaToGroup = new Map();
  const groupAreas = new Map();
  for (const [group, areas] of Object.entries(SOCCER_FILTERS)) {
    const norm = areas.map(normalizeArea);
    groupAreas.set(normalizeArea(group), norm);
    for (const a of norm) areaToGroup.set(a, normalizeArea(group));
  }
  const normSelected = Array.from(
    new Set(selectedAreas.map(normalizeArea).filter(Boolean))
  );
  const signals = trainingSignals(sessions, new Date());
  const done = new Set((completed || []).map(String));

  const scored = drills.map((drill) => {
    const { score, exact, siblings, contextReason } = scoreDrill(
      drill,
      normSelected,
      areaToGroup,
      groupAreas,
      signals
    );
    return { drill, score, exact, siblings, contextReason };
  });

  const eligible = scored.filter((s) => !done.has(String(s.drill.id)));
  const pool = eligible.length ? eligible : scored;

  // Seeded shuffle breaks score ties deterministically (so "Suggest another
  // pick" can cycle), then a stable score sort keeps quality dominant.
  const rand = seededRandom(seed || 0);
  const order = shuffleWith(rand, pool.map((_, i) => i));
  const shuffled = order.map((i) => pool[i]);
  shuffled.sort((a, b) => b.score - a.score);

  return shuffled.slice(0, Math.max(1, goalCount)).map((s) => ({
    drill: s.drill,
    reason: drillReason({
      exact: s.exact,
      siblings: s.siblings,
      contextReason: s.contextReason,
      drill: s.drill,
      sport,
    }),
  }));
}

/**
 * Straight-line picker (used by the Development tab renderer).
 * @returns {{source:string, generatedAt:string, suggested:Array<{drill:object, reason:string}>}}
 */
export function suggestDrillsSync({ drills = [], selectedAreas = [], sport = "", sessions = [], completed = [], goalCount = 3, seed = 0 }) {
  const now = new Date();
  return {
    source: "local",
    generatedAt: now.toISOString(),
    suggested: pickDrills({ drills, selectedAreas, sport, sessions, completed, goalCount, seed }),
  };
}

/**
 * Async proxy for the picker with the same live-model swap point.
 * @returns {Promise<{source:string, generatedAt:string, suggested:Array<{drill:object, reason:string}>}>}
 */
export async function suggestDrills(options) {
  if (USE_LIVE_MODEL) {
    try {
      return await callLiveModel({ type: "suggestDrills", ...options });
    } catch (err) {
      console.warn("Live model failed, falling back to local engine", err);
    }
  }
  return suggestDrillsSync(options);
}
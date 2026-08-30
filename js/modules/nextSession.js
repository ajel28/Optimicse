/**
 * Next-Session Planner (Beta)
 *
 * Analyses recent session load patterns and recommends what
 * the athlete should do next. Looks at:
 *
 *   - Acute load (last 7 days) vs Chronic load (last 28 days)
 *   - Training monotony (day-to-day variance)
 *   - Recovery gap (days since last session)
 *   - Missing stimulus (what hasn't been trained recently)
 *
 * Returns a recommendation object:
 *   { type, title, reason, targetLoad, targetMetrics, drills, confidence }
 */

import { computeLoad, loadTier } from "./load.js";
import { parseDateLocal } from "./utils.js";

const DRILL_SUGGESTIONS = {
  recovery: [
    { id: "mobility", title: "Reset mobility flow", reason: "Downshift and restore range of motion" },
  ],
  easy: [
    { id: "endurance", title: "Repeat-effort engine", reason: "Build aerobic base without heavy load" },
    { id: "mobility", title: "Reset mobility flow", reason: "Maintain mobility between hard days" },
  ],
  moderate: [
    { id: "acceleration", title: "First-step acceleration", reason: "Sharpen speed mechanics at controlled intensity" },
    { id: "cod", title: "Change of direction", reason: "Own the plant and redirect with intent" },
  ],
  hard: [
    { id: "power", title: "Explosive power series", reason: "Build stronger, more confident take-offs" },
    { id: "shooting", title: "Technical repetition set", reason: "Turn technique into reliable action under pressure" },
  ],
};

/**
 * Average of an array of numbers.
 */
function avg(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * Standard deviation.
 */
function stddev(arr) {
  if (arr.length < 2) return 0;
  const mean = avg(arr);
  return Math.sqrt(arr.reduce((sum, v) => sum + (v - mean) ** 2, 0) / arr.length);
}

/**
 * Analyse sessions and return a next-session recommendation.
 *
 * @param {Array} sessions – all sessions (sorted by date)
 * @returns {object} recommendation
 */
export function recommendNextSession(sessions) {
  if (!sessions.length) {
    return {
      type: "moderate",
      title: "Start your journey",
      reason: "No sessions recorded yet. Begin with a moderate training session to establish your baseline.",
      targetLoad: "3000 – 4500",
      targetMetrics: { distance: "7 – 9 km", duration: "60 – 75 min", sprints: "15 – 20" },
      drills: DRILL_SUGGESTIONS.moderate,
      confidence: "baseline",
      acwr: null,
      daysSinceLast: null,
      weeklyLoad: [],
    };
  }

  const sorted = [...sessions].sort((a, b) => parseDateLocal(b.date) - parseDateLocal(a.date));
  const now = new Date();

  // Days since last session
  const lastDate = parseDateLocal(sorted[0].date);
  const daysSinceLast = Math.floor((now - lastDate) / (1000 * 60 * 60 * 24));

  // Acute load (last 7 days)
  const acuteCutoff = new Date(now);
  acuteCutoff.setDate(acuteCutoff.getDate() - 7);
  const acuteSessions = sorted.filter((s) => parseDateLocal(s.date) >= acuteCutoff);
  const acuteLoad = avg(acuteSessions.map((s) => s.load));

  // Chronic load (last 28 days)
  const chronicCutoff = new Date(now);
  chronicCutoff.setDate(chronicCutoff.getDate() - 28);
  const chronicSessions = sorted.filter((s) => parseDateLocal(s.date) >= chronicCutoff);
  const chronicLoad = avg(chronicSessions.map((s) => s.load));

  // ACWR (Acute:Chronic Workload Ratio)
  const acwr = chronicLoad > 0 ? acuteLoad / chronicLoad : 1;

  // Training monotony (std dev of daily loads over last 7 days)
  const dailyLoads = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(now);
    day.setDate(day.getDate() - i);
    const dayStr = day.toLocaleDateString("en-CA");
    const daySessions = acuteSessions.filter(
      (s) => parseDateLocal(s.date).toLocaleDateString("en-CA") === dayStr
    );
    dailyLoads.push(daySessions.reduce((sum, s) => sum + s.load, 0));
  }
  const monotony = stddev(dailyLoads);

  // Average load intensity of recent sessions
  const recentLoads = acuteSessions.map((s) => s.load);
  const avgRecentLoad = avg(recentLoads);
  const lastLoad = sorted[0].load;

  // Weekly load trend (last 4 weeks)
  const weeklyLoad = [];
  for (let w = 0; w < 4; w++) {
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - (w + 1) * 7);
    const weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() - w * 7);
    const weekSessions = sessions.filter((s) => {
      const d = parseDateLocal(s.date);
      return d >= weekStart && d < weekEnd;
    });
    weeklyLoad.unshift({
      week: `Week ${4 - w}`,
      load: Math.round(weekSessions.reduce((sum, s) => sum + s.load, 0)),
      sessions: weekSessions.length,
    });
  }

  // Missing stimulus detection
  const last7 = sorted.filter((s) => {
    const d = parseDateLocal(s.date);
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 14);
    return d >= cutoff;
  });

  const avgSpeed = avg(last7.map((s) => s.speed));
  const avgSprints = avg(last7.map((s) => s.sprints));
  const avgHighSpeed = avg(last7.map((s) => s.highSpeed));
  const avgAccel = avg(last7.map((s) => s.accelerations));

  // ── Decision logic ────────────────────────────────────────
  let type, title, reason, targetLoad, targetMetrics;

  if (daysSinceLast >= 3) {
    // Long gap — ease back in
    type = "easy";
    title = "Re-entry session";
    reason = `It's been ${daysSinceLast} days since your last session. Start easy to avoid injury and rebuild momentum.`;
    targetLoad = "2000 – 3000";
    targetMetrics = { distance: "5 – 7 km", duration: "40 – 55 min", sprints: "8 – 12" };
  } else if (lastLoad > 7000) {
    // Last session was very hard — need recovery
    type = "recovery";
    title = "Recovery day";
    reason = `Your last session scored ${lastLoad} (${loadTier(lastLoad)}). Your body needs time to adapt. Go light today.`;
    targetLoad = "1000 – 2000";
    targetMetrics = { distance: "3 – 5 km", duration: "30 – 45 min", sprints: "4 – 8" };
  } else if (acwr > 1.5) {
    // Acute load too high relative to chronic — back off
    type = "easy";
    title = "Load management";
    reason = `Your acute load is ${Math.round(acwr * 100)}% of your chronic average. Reduce intensity to avoid overtraining.`;
    targetLoad = "2500 – 3500";
    targetMetrics = { distance: "6 – 8 km", duration: "50 – 65 min", sprints: "10 – 15" };
  } else if (acwr < 0.6 && chronicLoad > 0) {
    // Underloading — can push harder
    type = "hard";
    title = "Push session";
    reason = `Your acute load is only ${Math.round(acwr * 100)}% of your chronic average. You have capacity to push.`;
    targetLoad = "6000 – 8000";
    targetMetrics = { distance: "10 – 12 km", duration: "80 – 95 min", sprints: "24 – 30" };
  } else if (monotony > 1500) {
    // Very repetitive loading — add variety
    type = "moderate";
    title = "Variety session";
    reason = "Your recent load has been very consistent. Add a different stimulus to keep progressing.";
    targetLoad = "4000 – 5500";
    targetMetrics = { distance: "8 – 10 km", duration: "65 – 80 min", sprints: "18 – 22" };
  } else if (avgSpeed < 25) {
    // Speed has been low — work on speed
    type = "moderate";
    title = "Speed focus";
    reason = "Your recent top speeds have been below 25 km/h. Inject some speed work.";
    targetLoad = "4500 – 6000";
    targetMetrics = { distance: "8 – 10 km", duration: "65 – 80 min", sprints: "20 – 26" };
  } else if (avgAccel < 20) {
    // Low neuromuscular output
    type = "moderate";
    title = "Power & acceleration";
    reason = "Your acceleration counts have been low. Focus on explosive first steps.";
    targetLoad = "4500 – 6000";
    targetMetrics = { distance: "8 – 10 km", duration: "65 – 80 min", sprints: "20 – 26" };
  } else {
    // Default — maintain with moderate
    type = "moderate";
    title = "Maintain session";
    reason = "Your load is well-balanced. Keep the rhythm with a solid moderate session.";
    targetLoad = "4000 – 5500";
    targetMetrics = { distance: "8 – 10 km", duration: "65 – 80 min", sprints: "18 – 24" };
  }

  // Pick drills based on type
  const drills = DRILL_SUGGESTIONS[type] || DRILL_SUGGESTIONS.moderate;

  // Confidence rating
  let confidence = "good";
  if (sessions.length < 5) confidence = "low";
  else if (sessions.length < 10) confidence = "medium";

  return {
    type,
    title,
    reason,
    targetLoad,
    targetMetrics,
    drills,
    confidence,
    acwr: Math.round(acwr * 100) / 100,
    daysSinceLast,
    weeklyLoad,
    stats: {
      acuteLoad: Math.round(acuteLoad),
      chronicLoad: Math.round(chronicLoad),
      lastLoad,
      lastTier: loadTier(lastLoad),
      avgRecentLoad: Math.round(avgRecentLoad),
      sessionCount: sessions.length,
    },
  };
}

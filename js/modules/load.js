/**
 * OPTIMICSE Load Score
 *
 * Computes a 0–10 000 training-load score from raw session metrics.
 *
 * ── Equation overview ──────────────────────────────────────────────
 *
 * Each metric is normalised to 0–1 with a square-root curve:
 *
 *     n = √( actual / ceiling )
 *
 * The √ shape gives diminishing returns: going from 0 → 50 % of the
 * ceiling adds more load than going from 50 → 100 %, which mirrors
 * how physiological cost actually scales.
 *
 * Normalised metrics are grouped into four weighted pillars:
 *
 *   Pillar               Weight   Metrics (sub-weights)
 *   ──────────────────── ──────── ──────────────────────────────
 *   Volume                40 %    Distance (0.60), Duration (0.40)
 *   Intensity             30 %    Speed (0.35), Sprints (0.30),
 *                                 High-speed dist (0.35)
 *   Physiological         20 %    HR avg (0.50), HR max (0.50)
 *   Neuromuscular         10 %    Accelerations (0.50),
 *                                 Decelerations (0.50)
 *
 * Final score:
 *
 *   load = 10 000 × ( 0.40 × Volume
 *                    + 0.30 × Intensity
 *                    + 0.20 × Physiological
 *                    + 0.10 × Neuromuscular )
 *
 * ── Score distribution (soccer) ──────────────────────────────────
 *
 *   Light recovery jog        ~  900 – 1 500
 *   Easy training session     ~ 2 500 – 4 000
 *   Typical match / hard      ~ 5 000 – 7 000
 *   Elite peak session        ~ 8 000 – 9 000
 *   Theoretical max           = 10 000
 *
 * ── Ceilings (per metric) ────────────────────────────────────────
 *
 *   distance        16 km          speed          38 km/h
 *   duration       120 min         sprints         40 reps
 *   highSpeed     1200 m           heartAvg       195 bpm
 *   heartMax      210 bpm          accelerations   50 reps
 *   decelerations  50 reps
 */

const CEILINGS = {
  distance: 16,
  duration: 120,
  speed: 38,
  sprints: 40,
  highSpeed: 1200,
  heartAvg: 195,
  heartMax: 210,
  accelerations: 50,
  decelerations: 50,
};

// Clamp a value between 0 and1
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

// Square-root normalise: √(actual / ceiling), clamped to 0–1
function norm(actual, ceiling) {
  return clamp01(Math.sqrt((Number(actual) || 0) / ceiling));
}

/**
 * Compute the OPTIMICSE load score for a single session.
 *
 * @param {object} s – session object with numeric metric fields
 * @returns {number} load score 0–10 000 (integer)
 */
export function computeLoad(s) {
  // ── Pillar 1: Volume (40 %) ────────────────────────────────
  const distanceN = norm(s.distance, CEILINGS.distance);
  const durationN = norm(s.duration, CEILINGS.duration);
  const volume = 0.6 * distanceN + 0.4 * durationN;

  // ── Pillar 2: Intensity (30 %) ─────────────────────────────
  const speedN = norm(s.speed, CEILINGS.speed);
  const sprintsN = norm(s.sprints, CEILINGS.sprints);
  const highSpeedN = norm(s.highSpeed, CEILINGS.highSpeed);
  const intensity = 0.35 * speedN + 0.30 * sprintsN + 0.35 * highSpeedN;

  // ── Pillar 3: Physiological (20 %) ─────────────────────────
  const hrAvgN = norm(s.heartAvg, CEILINGS.heartAvg);
  const hrMaxN = norm(s.heartMax, CEILINGS.heartMax);
  const physiological = 0.5 * hrAvgN + 0.5 * hrMaxN;

  // ── Pillar 4: Neuromuscular (10 %) ─────────────────────────
  const accelN = norm(s.accelerations, CEILINGS.accelerations);
  const decelN = norm(s.decelerations, CEILINGS.decelerations);
  const neuromuscular = 0.5 * accelN + 0.5 * decelN;

  // ── Final weighted score ───────────────────────────────────
  const composite =
    0.40 * volume +
    0.30 * intensity +
    0.20 * physiological +
    0.10 * neuromuscular;

  return Math.round(composite * 10000);
}

/**
 * Return a human-readable tier label for a load score.
 */
export function loadTier(score) {
  if (score < 1500) return "Light";
  if (score < 3000) return "Easy";
  if (score < 5000) return "Moderate";
  if (score < 7000) return "Hard";
  if (score < 8500) return "Very hard";
  return "Extreme";
}

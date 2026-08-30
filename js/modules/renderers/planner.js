import { getState, setState } from "../state.js";
import { button, esc, emptyState, classNames } from "../utils.js";
import { layout, requireRole } from "../router.js";
import { recentWellness, soreRegions } from "../wellness.js";

export const PLAN_TYPE = "block";

export function activeWeek() {
  const state = getState();
  const plan = state.plans?.find((p) => p.type === PLAN_TYPE);
  return plan?.activeWeek || 1;
}

export function planForWeek(week) {
  const state = getState();
  let plan = state.plans?.find((p) => p.type === PLAN_TYPE);
  if (!plan) {
    plan = {
      id: Date.now().toString(),
      type: PLAN_TYPE,
      title: "Pre-season block",
      activeWeek: 1,
      sessions: { 1: [], 2: [], 3: [], 4: [] },
      createdAt: new Date().toISOString(),
      updatedAt: null,
    };
  }
  const sessions = plan.sessions || {};
  if (!sessions[week]) sessions[week] = [];
  plan.sessions = sessions;
  return plan;
}

const INTENSITY_LABEL = { light: "Light", moderate: "Moderate", hard: "Hard" };

/**
 * Normalised {day, intensity} list for a week, tolerant of the legacy
 * plain-string ("mon") form.
 */
function weekItems(plan, week) {
  return (plan.sessions[week] || []).map((item) =>
    typeof item === "string"
      ? { day: item, intensity: "moderate" }
      : { day: item.day, intensity: item.intensity || "moderate" }
  );
}

/**
 * The object form persisted for a planned day.
 */
export function dayPlan(day, intensity = "moderate") {
  return { day, intensity };
}

export function renderPlanner() {
  const guard = requireRole("coach");
  if (guard) {
    return layout("Coach planner", "03 / Team workspace", guard);
  }

  const plan = planForWeek(activeWeek());
  const week = plan.activeWeek;
  const selected = weekItems(plan, week);

  const wellnessRows = recentWellness(7);
  const wellnessPanel = `
    <section class="panel wellness-panel coach-wellness">
      <span class="eyebrow">Your wellness &middot; last 7 days</span>
      ${
        wellnessRows.length
          ? `<div class="coach-wellness-list">
        ${wellnessRows
          .map((w) => {
            const sore = soreRegions(w);
            return `<div class="coach-well-row">
            <strong>${esc(formatShortDate(w.date))}</strong>
            <span>Sleep ${w.sleep}/5 &middot; Ready ${w.readiness}/10</span>
            <em>${sore.length ? esc(sore.join(", ")) : "No soreness"}</em>
          </div>`;
          })
          .join("")}
      </div>
      <p class="planner-wellness-hint">A planning cue for your own program &mdash; a couple of sore days in a row is a signal to schedule lighter.</p>`
          : `<p class="planner-wellness-hint">No check-ins yet. Coaches can log a daily check-in on the tracker too &mdash; sore days then appear here to steer your own planning.</p>`
      }
    </section>`;

  return layout(
    "Coach planner",
    "03 / Team workspace",
    `<section class="panel">
      <span class="eyebrow">Four-week block</span>
      <h2>${esc(plan.title)}</h2>
      <p class="planner-tip">Tap a day to plan it &mdash; tap again to cycle intensity (Moderate &rarr; Light &rarr; Hard), and once more to remove it.</p>
      <div class="week-tabs" role="tablist" aria-label="Week selector">
        ${[1, 2, 3, 4]
          .map(
            (w) =>
              `<button class="tab${w === week ? " is-active" : ""}" role="tab" aria-selected="${w === week}" data-planner-week="${w}">Week ${w}</button>`
          )
          .join("")}
      </div>
      <div class="planner-grid" role="grid" aria-label="Weekly planner">
        ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
          .map((day) => {
            const item = selected.find((s) => s.day === day.toLowerCase());
            return `
          <button class="day-cell${item ? " has-session" : ""}" data-day="${day.toLowerCase()}" data-intensity="${item ? item.intensity : ""}" role="gridcell" aria-pressed="${Boolean(item)}" aria-label="${day}${item ? ` ${INTENSITY_LABEL[item.intensity]} session planned` : ", add session"}">
            <span>${day}</span>
            <strong>${item ? "&#10003;" : "+"}</strong>
            <small>${item ? `${INTENSITY_LABEL[item.intensity]} planned` : "Add session"}</small>
            <em class="day-intensity">${item ? INTENSITY_LABEL[item.intensity] : ""}</em>
          </button>`;
          })
          .join("")}
      </div>
      <div class="planner-actions">
        <span class="field-hint" id="plan-status">${selected.length} day${selected.length === 1 ? "" : "s"} planned this week</span>
        <button class="button button--primary" id="save-plan" type="button">Save program <span>&rarr;</span></button>
      </div>
    </section>

    ${wellnessPanel}`
  );
}

function formatShortDate(dateStr) {
  const parts = String(dateStr).split("-");
  if (parts.length !== 3) return dateStr;
  const d = new Date(`${parts[0]}-${parts[1]}-${parts[2]}T00:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
}
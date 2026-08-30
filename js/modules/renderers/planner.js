import { getState, setState } from "../state.js";
import { button, esc, emptyState, classNames } from "../utils.js";
import { layout, requireRole } from "../router.js";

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

export function renderPlanner() {
  const guard = requireRole("coach");
  if (guard) {
    return layout("Coach planner", "03 / Team workspace", guard);
  }

  const plan = planForWeek(activeWeek());
  const week = plan.activeWeek;
  const selected = new Set(plan.sessions[week] || []);

  return layout(
    "Coach planner",
    "03 / Team workspace",
    `<section class="panel">
      <span class="eyebrow">Four-week block</span>
      <h2>${esc(plan.title)}</h2>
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
          .map(
            (day) => `
          <button class="day-cell${selected.has(day.toLowerCase()) ? " has-session" : ""}" data-day="${day.toLowerCase()}" role="gridcell" aria-pressed="${selected.has(day.toLowerCase())}" aria-label="${day}">
            <span>${day}</span>
            <strong>${selected.has(day.toLowerCase()) ? "&#10003;" : "+"}</strong>
            <small>${selected.has(day.toLowerCase()) ? "Planned" : "Add session"}</small>
          </button>`
          )
          .join("")}
      </div>
      <div class="planner-actions">
        <span class="field-hint" id="plan-status">${selected.size} day${selected.size === 1 ? "" : "s"} planned this week</span>
        <button class="button button--primary" id="save-plan" type="button">Save program <span>&rarr;</span></button>
      </div>
    </section>`
  );
}
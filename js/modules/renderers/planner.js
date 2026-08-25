import { getState, setState } from "../state.js";
import { button, esc, emptyState, classNames } from "../utils.js";
import { layout, requireRole } from "../router.js";

export function renderPlanner() {
  const guard = requireRole("coach");
  if (guard) {
    return layout("Coach planner", "03 / Team workspace", guard);
  }

  // Coach planner allows managing multi-week training blocks
  // Select a week, then add/modify sessions for each day of the week

  return layout(
    "Coach planner",
    "03 / Team workspace",
    `<section class="panel">
      <span class="eyebrow">Four-week block</span>
      <h2>Pre-season block</h2>
      <div class="week-tabs" role="tablist" aria-label="Week selector">
        <button class="tab is-active" role="tab" aria-selected="true" data-week="1">Week 1</button>
        <button class="tab" role="tab" aria-selected="false" data-week="2">Week 2</button>
        <button class="tab" role="tab" aria-selected="false" data-week="3">Week 3</button>
        <button class="tab" role="tab" aria-selected="false" data-week="4">Week 4</button>
      </div>
      <div class="planner-grid" role="grid" aria-label="Weekly planner">
        ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
          .map(
            (day) => `
          <button class="day-cell" data-day="${day.toLowerCase()}" role="gridcell" tabindex="0" aria-label="${day}">
            <span>${day}</span>
            <strong>+</strong>
            <small>Add session</small>
          </button>`
          )
          .join("")}
      </div>
      <button class="button button--primary" id="save-plan" type="button">Save program <span>&rarr;</span></button>
    </section>`
  );
}
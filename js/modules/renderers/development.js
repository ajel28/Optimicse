import { getState, setState, DRILLS, AREA_GROUPS } from "../state.js";
import { button, esc, emptyState, classNames } from "../utils.js";
import { layout } from "../router.js";

export function renderDevelopment() {
  const state = getState();
  const completed = state.drills.completed || [];

  // Render the development lab with area-based drill filtering
  // Users select focus areas (e.g., Speed & agility, Strength & power)
  // Then view drills tagged with those areas

  return layout(
    "Development lab",
    "02 / Player workspace",
    `<section class="development-intro panel">
      <div>
        <span class="eyebrow">Find your focus</span>
        <h2>Choose the areas<br>you want to <em>grow.</em></h2>
      </div>
      <div>
        <p>Select a focus, then work through the drill library.</p>
        <form id="area-form" novalidate>
          <div class="area-groups">
            ${Object.entries(AREA_GROUPS)
              .map(
                ([group, areas]) => `
              <fieldset>
                <legend>${esc(group)}</legend>
                ${areas
                  .map(
                    (area) => `
                  <label class="tag-choice">
                    <input type="checkbox" name="area" value="${esc(area)}">
                    <span>${esc(area)}</span>
                  </label>`
                  )
                  .join("")}
              </fieldset>`
              )
              .join("")}
          </div>
          <button class="button button--primary" type="submit">Show my drills <span>&rarr;</span></button>
          <div class="form-message" id="area-message" role="status"></div>
        </form>
      </div>
    </section>
    <section class="drill-section">
      <div class="section-bar">
        <div>
          <span class="eyebrow">Drill library</span>
          <h2>${completed.length} completed</h2>
        </div>
        <span class="badge">${completed.length} / ${DRILLS.length} complete</span>
      </div>
      <div class="drill-grid">
        ${DRILLS.map(
          (drill) => `
          <article class="drill-card">
            <div class="video-frame">
              <iframe src="${esc(drill.video)}" title="${esc(drill.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
            </div>
            <div class="drill-body">
              <span class="badge">${esc(drill.level)}</span>
              <h3>${esc(drill.title)}</h3>
              <div class="tag-row">
                ${drill.areas.map((area) => `<span>${esc(area)}</span>`).join("")}
              </div>
              <p>${esc(drill.description)}</p>
              <button class="text-action ${completed.includes(drill.id) ? "is-complete" : ""}" data-drill-action="complete" data-drill-id="${drill.id}" type="button" ${completed.includes(drill.id) ? 'aria-pressed="true"' : 'aria-pressed="false"'}>
                ${completed.includes(drill.id) ? "Completed &check;" : "Mark complete &rarr;"}
              </button>
            </div>
          </article>`
        ).join("")}
      </div>
    </section>`
  );
}
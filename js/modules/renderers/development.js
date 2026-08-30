import { getState, setState, DRILLS, AREA_GROUPS } from "../state.js";
import { button, esc, emptyState, classNames } from "../utils.js";
import { suggestDrillsSync } from "../ai.js";
import { layout } from "../router.js";

function drillCard(drill, completed, reason, suggested) {
  return `
    <article class="drill-card${suggested ? " drill-card--suggested" : ""}"${suggested ? ` data-suggested="true"` : ""}>
      <div class="video-frame">
        <iframe src="${esc(drill.video)}" title="${esc(drill.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
      </div>
      <div class="drill-body">
        <div class="drill-tags">
          <span class="badge">${esc(drill.level)}</span>
          ${suggested ? `<span class="badge badge--ai">AI pick</span>` : ""}
        </div>
        <h3>${esc(drill.title)}</h3>
        <div class="tag-row">
          ${drill.areas.map((area) => `<span>${esc(area)}</span>`).join("")}
        </div>
        ${reason ? `<p class="drill-why">${esc(reason)}</p>` : ""}
        <p class="drill-desc">${esc(drill.description)}</p>
        <button class="text-action ${completed.includes(drill.id) ? "is-complete" : ""}" data-drill-action="complete" data-drill-id="${drill.id}" type="button" ${completed.includes(drill.id) ? 'aria-pressed="true"' : 'aria-pressed="false"'}>
          ${completed.includes(drill.id) ? "Completed &check;" : "Mark complete &rarr;"}
        </button>
      </div>
    </article>`;
}

function renderSuggestions(state) {
  const { suggested } = suggestDrillsSync({
    drills: DRILLS,
    selectedAreas: state.drills.focus || [],
    sport: state.selectedSport,
    sessions: state.sessions,
    completed: state.drills.completed || [],
    goalCount: 3,
    seed: state.drills.shuffleSeed || 0,
  });

  const focusLabel =
    state.drills.focus && state.drills.focus.length
      ? state.drills.focus.join(" + ")
      : "your season";

  return `<section class="ai-suggestions">
    <div class="section-bar">
      <div>
        <span class="eyebrow">AI video coach</span>
        <h2>${suggested.length} video${suggested.length === 1 ? "" : "s"} picked for ${esc(focusLabel)}</h2>
      </div>
      <button class="text-action" id="dev-shuffle" type="button">Suggest another pick &#8635;</button>
    </div>
    <p class="ai-note">The coach scores every drill in the library against your focus areas and this week's training, then picks the videos most worth your time.</p>
    <div class="drill-grid drill-grid--suggested">
      ${suggested
        .map(({ drill, reason }) =>
          drillCard(drill, state.drills.completed || [], reason, true)
        )
        .join("")}
    </div>
  </section>`;
}

function renderLibrary(state) {
  const { suggested } = suggestDrillsSync({
    drills: DRILLS,
    selectedAreas: state.drills.focus || [],
    sport: state.selectedSport,
    sessions: state.sessions,
    completed: state.drills.completed || [],
    goalCount: 3,
    seed: state.drills.shuffleSeed || 0,
  });
  const suggestedIds = new Set(suggested.map((s) => s.drill.id));
  const rest = DRILLS.filter((d) => !suggestedIds.has(d.id));

  if (!rest.length) return "";

  return `<section class="drill-library">
    <div class="section-bar">
      <div>
        <span class="eyebrow">Full drill library</span>
        <h2>${rest.length} more video${rest.length === 1 ? "" : "s"}</h2>
      </div>
      <span class="badge">${(state.drills.completed || []).length} / ${DRILLS.length} complete</span>
    </div>
    <div class="drill-grid">
      ${rest
        .map((drill) => drillCard(drill, state.drills.completed || [], "", false))
        .join("")}
    </div>
  </section>`;
}

export function renderDevelopment() {
  const state = getState();
  const focus = state.drills.focus || [];

  return layout(
    "Development lab",
    "02 / Player workspace",
    `<section class="development-intro panel">
      <div>
        <span class="eyebrow">Find your focus</span>
        <h2>Choose the areas<br>you want to <em>grow.</em></h2>
      </div>
      <div>
        <p>Pick your focus areas and the AI coach will suggest a couple of videos tailored to you.</p>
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
                    <input type="checkbox" name="area" value="${esc(area)}" ${focus.includes(area) ? "checked" : ""}>
                    <span>${esc(area)}</span>
                  </label>`
                  )
                  .join("")}
              </fieldset>`
              )
              .join("")}
          </div>
          <button class="button button--primary" type="submit">Pick my videos <span>&rarr;</span></button>
          <div class="form-message" id="area-message" role="status"></div>
        </form>
      </div>
    </section>
    ${renderSuggestions(state)}
    ${renderLibrary(state)}`
  );
}
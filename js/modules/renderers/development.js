import { getState, DRILLS, SOCCER_FILTERS, DRILL_LEVELS } from "../state.js";
import { esc } from "../utils.js";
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

function selectedSheet(state) {
  return {
    skills: state.drills.focus || [],
    levels: state.drills.levels || [],
  };
}

function matchesFilter(drill, sheet) {
  const okSkill = !sheet.skills.length || drill.areas.some((a) => sheet.skills.includes(a));
  const okLevel = !sheet.levels.length || sheet.levels.includes(drill.level);
  return okSkill && okLevel;
}

function renderFilterBar(sheet, matchedCount) {
  const chip = (group, value, active) => `
    <button class="filter-chip${active ? " is-active" : ""}" data-filter="${esc(group)}" data-value="${esc(value)}" type="button" aria-pressed="${active ? "true" : "false"}">${esc(value)}</button>`;

  const skillGroups = Object.entries(SOCCER_FILTERS)
    .map(
      ([group, skills]) => `
      <div class="filter-group">
        <span class="filter-label">${esc(group)}</span>
        ${skills.map((s) => chip("skill", s, sheet.skills.includes(s))).join("")}
      </div>`
    )
    .join("");

  return `<div class="filter-bar" id="filter-bar">
    <div class="filter-bar-head">
      <span class="eyebrow">Premade filters</span>
      <button class="text-action" id="filter-clear" type="button" ${sheet.skills.length || sheet.levels.length ? "" : "disabled"}>Clear filters</button>
    </div>
    <div class="filter-groups">${skillGroups}</div>
    <div class="filter-group">
      <span class="filter-label">Level</span>
      ${DRILL_LEVELS.map((l) => chip("level", l, sheet.levels.includes(l))).join("")}
    </div>
    <p class="filter-count" role="status">${matchedCount} drill${matchedCount === 1 ? "" : "s"} in the library${sheet.skills.length || sheet.levels.length ? " for your filters" : ""}.</p>
  </div>`;
}

function picksFor(state, sheet, pool) {
  return suggestDrillsSync({
    drills: pool,
    selectedAreas: sheet.skills,
    sport: "Soccer",
    sessions: state.sessions,
    completed: state.drills.completed || [],
    goalCount: 3,
    seed: state.drills.shuffleSeed || 0,
  }).suggested;
}

function renderSuggestions(state, sheet, matched) {
  const suggested = picksFor(state, sheet, matched.length ? matched : DRILLS);

  const focusLabel = sheet.skills.length ? sheet.skills.join(" + ") : "your season";
  const noMatch = matched.length === 0;

  return `<section class="ai-suggestions">
    <div class="section-bar">
      <div>
        <span class="eyebrow">AI video coach</span>
        <h2>${noMatch ? "No pick yet" : `${suggested.length} video${suggested.length === 1 ? "" : "s"} picked for ${esc(focusLabel)}`}</h2>
      </div>
      <button class="text-action" id="dev-shuffle" type="button" ${noMatch ? "disabled" : ""}>Suggest another pick &#8635;</button>
    </div>
    <p class="ai-note">${noMatch
      ? "Nothing matches those filters. Relax the filters and the coach will shortlist a couple of videos."
      : "The coach scores the matching drills against your filters and this week's training, then picks the videos most worth your time."}</p>
    <div class="drill-grid drill-grid--suggested">
      ${suggested
        .map(({ drill, reason }) =>
          drillCard(drill, state.drills.completed || [], reason, true)
        )
        .join("")}
    </div>
  </section>`;
}

function renderLibrary(state, sheet, matched) {
  if (!matched.length) {
    return `<section class="drill-library">
      <div class="section-bar">
        <div>
          <span class="eyebrow">Full drill library</span>
          <h2>No drills match</h2>
        </div>
      </div>
      <p class="ai-note">Nothing in the library fits that filter yet — try fewer filters, or clear them all.</p>
    </section>`;
  }

  const suggestedIds = new Set(
    picksFor(state, sheet, matched).map((s) => s.drill.id)
  );
  const rest = matched.filter((d) => !suggestedIds.has(d.id));

  return `<section class="drill-library">
    <div class="section-bar">
      <div>
        <span class="eyebrow">Full drill library</span>
        <h2>${matched.length} drill${matched.length === 1 ? "" : "s"}</h2>
      </div>
      <span class="badge">${(state.drills.completed || []).length} / ${DRILLS.length} complete</span>
    </div>
    ${rest.length ? `<div class="drill-grid">
      ${rest
        .map((drill) => drillCard(drill, state.drills.completed || [], "", false))
        .join("")}
    </div>` : ""}
  </section>`;
}

export function renderDevelopment() {
  const state = getState();
  const sheet = selectedSheet(state);
  const matched = DRILLS.filter((d) => matchesFilter(d, sheet));

  return layout(
    "Development lab",
    "02 / Player workspace",
    `<section class="development-hero">
      <div>
        <span class="eyebrow">Soccer skill lab</span>
        <h2>The session plan<br>starts with the <em>right drill.</em></h2>
      </div>
      <div>
        <p>Every video in this lab is a soccer drill. Pick a few filters and the AI coach shortlists the two or three most worth your next session.</p>
        <div class="hero-meta">
          <span class="badge">Soccer only</span>
          <span class="badge">${DRILLS.length} drills</span>
        </div>
      </div>
    </section>
    ${renderFilterBar(sheet, matched.length)}
    ${renderSuggestions(state, sheet, matched)}
    ${renderLibrary(state, sheet, matched)}`
  );
}
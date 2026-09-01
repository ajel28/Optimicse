import {
  getState,
  DRILLS,
  BASKETBALL_DRILLS,
  STRENGTH_DRILLS,
  DRILL_LEVELS,
  SOCCER_FILTERS,
  BASKETBALL_FILTERS,
  STRENGTH_FILTERS,
  DEVMODES,
} from "../state.js";
import { esc } from "../utils.js";
import { suggestDrillsSync } from "../ai.js";
import { layout } from "../router.js";

// Per-mode library + filter taxonomy. The Development tab switches
// between soccer, basketball and strength & conditioning with a single
// selector; each mode renders its own filters, recommendations and
// drill library.
const KITS = {
  Soccer: { filters: SOCCER_FILTERS, pool: DRILLS, label: "soccer drill" },
  Basketball: { filters: BASKETBALL_FILTERS, pool: BASKETBALL_DRILLS, label: "basketball drill" },
  "Strength & Conditioning": { filters: STRENGTH_FILTERS, pool: STRENGTH_DRILLS, label: "movement" },
};

function drillCard(drill, completed, reason, suggested) {
  return `
    <article class="drill-card${suggested ? " drill-card--suggested" : ""}"${suggested ? ` data-suggested="true"` : ""}>
      <div class="video-frame">
        <iframe src="${esc(drill.video)}" title="${esc(drill.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
      </div>
      <div class="drill-body">
        <div class="drill-tags">
          <span class="badge">${esc(drill.level)}</span>
          ${suggested ? `<span class="badge badge--ai">Recommended</span>` : ""}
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

function renderFilterBar(sheet, matchedCount, kit) {
  const chip = (group, value, active) => `
    <button class="filter-chip${active ? " is-active" : ""}" data-filter="${esc(group)}" data-value="${esc(value)}" type="button" aria-pressed="${active ? "true" : "false"}">${esc(value)}</button>`;

  const skillGroups = Object.entries(kit.filters)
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
    <p class="filter-count" role="status">${matchedCount} ${kit.label}${matchedCount === 1 ? "" : "s"} in the library${sheet.skills.length || sheet.levels.length ? " for your filters" : ""}.</p>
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

function renderSuggestions(state, sheet, matched, pool) {
  const suggested = picksFor(state, sheet, matched.length ? matched : pool);

  const focusLabel = sheet.skills.length ? sheet.skills.join(" + ") : "your season";
  const noMatch = matched.length === 0;

  return `<section class="ai-suggestions">
    <div class="section-bar">
      <div>
        <span class="eyebrow">Recommended for you</span>
        <h2>${noMatch ? "No picks yet" : "Recommended for " + esc(focusLabel)}</h2>
      </div>
      <button class="text-action" id="dev-shuffle" type="button" ${noMatch ? "disabled" : ""}>Suggest another pick &#8635;</button>
    </div>
    <p class="ai-note">${noMatch
      ? "Nothing matches those filters. Relax the filters to get a couple of new picks."
      : "The picks are matched to your filters and this week's training."}</p>
    <div class="drill-grid drill-grid--suggested">
      ${suggested
        .map(({ drill, reason }) =>
          drillCard(drill, state.drills.completed || [], reason, true)
        )
        .join("")}
    </div>
  </section>`;
}

function renderLibrary(state, sheet, matched, pool) {
  if (!matched.length) {
    return `<section class="drill-library">
      <div class="section-bar">
        <div>
          <span class="eyebrow">Full library</span>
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
        <span class="eyebrow">Full library</span>
        <h2>${matched.length} drill${matched.length === 1 ? "" : "s"}</h2>
      </div>
      <span class="badge">${(state.drills.completed || []).length} / ${pool.length} complete</span>
    </div>
    ${rest.length ? `<div class="drill-grid">
      ${rest
        .map((drill) => drillCard(drill, state.drills.completed || [], "", false))
        .join("")}
    </div>` : ""}
  </section>`;
}

function renderModeSelector(activeMode) {
  const tab = (mode) => `
    <button class="dev-mode-tab${mode === activeMode ? " is-active" : ""}" data-dev-mode="${esc(mode)}" type="button" aria-pressed="${mode === activeMode ? "true" : "false"}">${esc(mode)}</button>`;
  return `
    <nav class="dev-mode-tabs" role="tablist" aria-label="Activity">
      ${DEVMODES.map(tab).join("")}
    </nav>`;
}

function renderHero(kit) {
  const first = kit.pool[0];
  return `<section class="development-hero">
    <div>
      <span class="eyebrow">Skill lab</span>
      <h2>Pick an activity.<br>Start with the <em>right drill.</em></h2>
    </div>
    <div>
      <p>Select your activity above, then choose a few filters to get a couple of picks for your next session.</p>
      <div class="hero-meta">
        <span class="badge">${kit.pool.length} ${kit.label}s</span>
        <span class="badge">${first ? esc(first.level) : ""} &ndash; ${DEVMODES.length} activities</span>
      </div>
    </div>
  </section>`;
}

export function renderDevelopment() {
  const state = getState();
  const mode = DEVMODES.includes(state.devMode) ? state.devMode : DEVMODES[0];
  const kit = KITS[mode];
  const sheet = selectedSheet(state);
  const matched = kit.pool.filter((d) => matchesFilter(d, sheet));

  return layout(
    "Development lab",
    "02 / Player workspace",
    `${renderHero(kit)}
    ${renderModeSelector(mode)}
    <div class="dev-layout">
      <aside class="dev-sidebar">
        ${renderFilterBar(sheet, matched.length, kit)}
      </aside>
      <div class="dev-main">
        ${renderSuggestions(state, sheet, matched, kit.pool)}
        ${renderLibrary(state, sheet, matched, kit.pool)}
      </div>
    </div>`
  );
}

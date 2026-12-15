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
import { icon, skeleton, inlineAlert } from "../ui.js";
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

function drillCard(drill, completed, reason, suggested, player = true) {
 const videoId=/\/embed\/([a-zA-Z0-9_-]+)/.exec(drill.video||'')?.[1];const thumb=videoId?`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`:'';
 const preview=videoId?`<button class="drill-preview" type="button" data-play-video="${esc(drill.video)}" data-video-title="${esc(drill.title)}" aria-label="Play ${esc(drill.title)}"><img src="${thumb}" alt="" width="480" height="360" loading="lazy" decoding="async" data-video-thumb><span class="drill-play">${icon('play')}</span><span class="drill-preview-caption">${esc(drill.publisher)}</span></button>`:`<a class="drill-preview drill-source-preview" href="${esc(drill.source)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(drill.title)} from ${esc(drill.publisher)}"><span class="source-publisher">${icon('book')}<strong>${esc(drill.publisher)}</strong><span>Watch & read at the source ${icon('arrow')}</span></span></a>`;
 return `<article class="drill-card${suggested?' drill-card--suggested':''}"${suggested?' data-suggested="true"':''}>${preview}<div class="drill-body"><div class="drill-tags"><span class="badge">${esc(drill.level)}</span>${suggested?'<span class="badge badge--ai">Your focus</span>':''}</div><h3>${esc(drill.title)}</h3><div class="tag-row">${drill.areas.map(area=>`<span>${esc(area)}</span>`).join('')}</div>${reason?`<p class="drill-why">${esc(reason)}</p>`:''}<p class="drill-desc">${esc(drill.description)}</p><p class="field-hint">${esc(drill.duration)}${drill.durationKind?' · '+esc(drill.durationKind):''}</p><a class="text-link" href="${esc(drill.source)}" target="_blank" rel="noopener noreferrer">Original source ${icon('arrow')}</a>${player ? `<button class="button button--secondary button--sm ${completed.includes(drill.id)?'is-complete':''}" data-drill-action="complete" data-drill-id="${drill.id}" type="button" aria-pressed="${completed.includes(drill.id)}" ${completed.includes(drill.id)?'disabled':''}>${icon('check')}${completed.includes(drill.id)?'Completed':'Mark complete'}</button>` : ""}</div></article>`;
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

  const skillGroups = Object.entries({...kit.filters,...((getState().drills.customAreas||[]).length?{'Your focus areas':getState().drills.customAreas}:{})})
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
    <form id="custom-focus-form" class="custom-focus-form"><label class="field-label" for="custom-focus">Add your own focus</label><div><input class="field-input" id="custom-focus" name="area" maxlength="40" placeholder="e.g. Ball control" required><button class="icon-button" type="submit" aria-label="Add focus area">${icon('plus')}</button></div><span class="field-hint">New focus areas show matching drills when the library has them.</span></form>
    <p class="filter-count" role="status">${matchedCount} ${kit.label}${matchedCount === 1 ? "" : "s"} in the library${sheet.skills.length || sheet.levels.length ? " for your filters" : ""}.</p>
  </div>`;
}

function picksFor(state, sheet, pool) {
  return suggestDrillsSync({
    drills: pool,
    selectedAreas: sheet.skills,
    sport: state.devMode || state.selectedSport,
    sessions: state.sessions,
    completed: state.drills.completed || [],
    goalCount: 3,
    seed: state.drills.shuffleSeed || 0,
  }).suggested;
}

function renderSuggestions(state, sheet, matched, pool) {
 if(!sheet.skills.length)return `<section class="development-empty panel"><span class="eyebrow">Start with a focus</span><h2>What would you like to work on?</h2><p>Pick an area to see relevant drills. You can also browse the full library below.</p><button class="button button--secondary" type="button" data-show-library>Browse the library ${icon('arrow')}</button></section>`;
  const suggested = picksFor(state, sheet, matched.length ? matched : pool);

  const focusLabel = sheet.skills.length ? sheet.skills.join(" + ") : "your season";
  const noMatch = matched.length === 0;

  return `<section class="ai-suggestions">
    <div class="section-bar">
      <div>
        <span class="eyebrow">Recommended for you</span>
        <h2>${noMatch ? "No picks yet" : "Recommended for " + esc(focusLabel)}</h2>
      </div>
      <button class="text-action" id="dev-shuffle" type="button" ${noMatch ? "disabled" : ""}>Suggest another pick ${icon("activity")}</button>
    </div>
    <p class="ai-note">${noMatch
      ? "Nothing matches those filters. Relax the filters to get a couple of new picks."
      : "The picks are matched to your filters and this week's training."}</p>
    <div class="drill-grid drill-grid--suggested">
      ${(noMatch?[]:suggested)
        .map(({ drill, reason }) =>
          drillCard(drill, state.drills.completed || [], reason, true)
        )
        .join("")}
    </div>
  </section>`;
}

function renderLibrary(state, sheet, matched, pool) {
  if (!matched.length) {
    return `<section class="drill-library" id="drill-library">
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
    (sheet.skills.length?picksFor(state, sheet, matched):[]).map((s) => s.drill.id)
  );
  const rest = matched.filter((d) => !suggestedIds.has(d.id));

  return `<section class="drill-library" id="drill-library">
    <div class="section-bar">
      <div>
        <span class="eyebrow">Full library</span>
        <h2>${matched.length} drill${matched.length === 1 ? "" : "s"}</h2>
      </div>
      <span class="badge">${pool.filter(drill=>(state.drills.completed||[]).includes(drill.id)).length} / ${pool.length} complete</span>
    </div>
    ${rest.length ? `<div class="drill-grid">
      ${rest
        .map((drill) => drillCard(drill, state.drills.completed || [], "", false))
        .join("")}
    </div>` : ""}
  </section>`;
}

function renderModeSelector(activeMode, modes = DEVMODES) {
  const tab = (mode) => `
    <button class="dev-mode-tab${mode === activeMode ? " is-active" : ""}" data-dev-mode="${esc(mode)}" type="button" role="tab" aria-selected="${mode === activeMode}" tabindex="${mode===activeMode?0:-1}">${esc(mode)}</button>`;
  return `
    <nav class="dev-mode-tabs" role="tablist" aria-label="Activity">
      ${modes.map(tab).join("")}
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

  if (state.user?.role === 'coach') {
    const activity = KITS[mode] ? mode : 'Soccer';
    return layout('Development lab', 'Coach workspace',
      renderModeSelector(activity, Object.keys(KITS)) +
      '<div class="drill-grid">' + KITS[activity].pool.map(d => drillCard(d, [], '', false, false)).join('') + '</div>');
  }
  if (mode === "Nutrition") {
    return layout(
      "Development lab",
      "02 / Player workspace",
      `${renderNutritionHero()}
      ${renderModeSelector(mode)}
      ${renderNutrition(state)}`
    );
  }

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

// ── Nutrition: per-player meal plan builder ───────────────────────

const MEAL_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snacks"];

function renderNutritionHero() {
  return `<section class="development-hero">
    <div>
      <span class="eyebrow">Nutrition lab</span>
      <h2>Set your targets.<br>Build the <em>game-day plate.</em></h2>
    </div>
    <div>
      <p>Pick daily calorie and macro targets, then build a schedule that fuels training. Everything saves to your account.</p>
      <div class="hero-meta">
        <span class="badge">Personal plan</span>
        <span class="badge">${MEAL_SLOTS.length} meal slots</span>
      </div>
    </div>
  </section>`;
}

function mealTotals(meals) {
  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0, count: 0 };
  for (const slot of meals) {
    for (const item of slot.items || []) {
      totals.calories += Number(item.calories) || 0;
      totals.protein += Number(item.protein) || 0;
      totals.carbs += Number(item.carbs) || 0;
      totals.fat += Number(item.fat) || 0;
      totals.count += 1;
    }
  }
  return totals;
}

function macroInput(targets, label, value, id) {
  return `<div class="macro-field">
    <label class="macro-label" for="${id}">${label}</label>
    <input class="macro-input" id="${id}" type="number" min="0" inputmode="numeric" value="${value}">
    <span class="macro-unit">${label === "Calories" ? "kcal" : "g"}</span>
  </div>`;
}

function renderNutrition(state) {
  const plan = state.meals || {};
  const targets = plan.targets || {};
  const slots = plan.meals && plan.meals.length ? plan.meals : MEAL_SLOTS.map((s) => ({ slot: s, items: [] }));
  const totals = mealTotals(slots);
  const pct = (v, t) => (t > 0 ? Math.min(100, Math.round((v / t) * 100)) : 0);

  const targetCards = `
    <div class="target-grid">
      ${macroInput(targets, "Calories", targets.calories, "nm-cal")}
      ${macroInput(targets, "Protein", targets.protein, "nm-protein")}
      ${macroInput(targets, "Carbs", targets.carbs, "nm-carbs")}
      ${macroInput(targets, "Fat", targets.fat, "nm-fat")}
    </div>
    <button class="button button--primary" id="nm-save-targets" type="button">Save targets</button>`;

  const macroRow = (label, value, target) => `
    <div class="total-row">
      <span class="total-label">${label}</span>
      <span class="total-value">${value}${label==='Calories'?' kcal':' g'}<small>${target ? ` / ${target}` : ""}</small></span>
      <div class="total-track"><span class="total-fill" style="width:${pct(value, target)}%"></span></div>
    </div>`;

  const totalsCard = `
    <div class="totals-card">
      <div class="section-bar">
        <div><span class="eyebrow">Daily totals</span><h3>${totals.count} item${totals.count === 1 ? "" : "s"}</h3></div>
        <span class="badge">${totals.calories} kcal</span>
      </div>
      ${macroRow("Calories", totals.calories, targets.calories)}
      ${macroRow("Protein", totals.protein, targets.protein)}
      ${macroRow("Carbs", totals.carbs, targets.carbs)}
      ${macroRow("Fat", totals.fat, targets.fat)}
    </div>`;

  const mealCards = slots
    .map((slot) => {
      const items = (slot.items || [])
        .map(
          (it, i) => `<li class="meal-item" data-slot="${esc(slot.slot)}">
            <span class="meal-item-name">${esc(it.name || "—")}</span>
            <span class="meal-item-macros">${Number(it.calories) || 0} kcal &middot; P${Number(it.protein) || 0} C${Number(it.carbs) || 0} F${Number(it.fat) || 0}</span>
            <button class="meal-remove" data-remove-slot="${esc(slot.slot)}" data-remove-index="${i}" type="button" aria-label="Remove item">${icon("close")}</button>
          </li>`
        )
        .join("");
      return `<section class="meal-card" data-slot-card="${esc(slot.slot)}">
        <h3 class="meal-card-title">${esc(slot.slot)}</h3>
        <ul class="meal-list">${items || `<li class="meal-empty">Nothing yet</li>`}</ul>
        <form class="meal-add" data-slot="${esc(slot.slot)}">
          <input aria-label="Food or meal" class="meal-add-name" name="name" placeholder="Food or meal" required>
          <input aria-label="Calories" class="meal-add-num" name="calories" type="number" min="0" placeholder="kcal" required>
          <input aria-label="Protein grams" class="meal-add-num" name="protein" type="number" min="0" placeholder="P" title="Protein (g)">
          <input aria-label="Carbohydrate grams" class="meal-add-num" name="carbs" type="number" min="0" placeholder="C" title="Carbs (g)">
          <input aria-label="Fat grams" class="meal-add-num" name="fat" type="number" min="0" placeholder="F" title="Fat (g)">
          <button class="button button--secondary" type="submit">Add</button>
        </form>
      </section>`;
    })
    .join("");

  return `
    <section class="nutrition-layout">
      <div class="nutrition-top">
        <div class="panel nutrition-targets">
          <div class="section-bar">
            <div><span class="eyebrow">Daily targets</span><h3>Fuel your day</h3></div>
          </div>
          ${targetCards}
        </div>
        ${totalsCard}
      </div>
      <div class="meal-schedule">
        ${mealCards}
      </div>
    </section>`;
}

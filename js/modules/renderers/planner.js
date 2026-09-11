import { getState, setState } from "../state.js";
import { button, esc, emptyState, classNames } from "../utils.js";
import { layout, requireRole } from "../router.js";
import { recentWellness, soreRegions } from "../wellness.js";
import { isOnTeam, loadTrend, playerSummaryText } from "../team.js";
import { coachCalendarPanelHtml } from "./coachCalendar.js";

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

// ── Roster tiles (coach snapshot) ───────────────────────────────────

function memberName(member) {
  if (member.firstName && member.lastName) return `${member.firstName} ${member.lastName}`;
  if (member.username) return `@${member.username}`;
  return member.firstName || "Team member";
}

function tileAvatar(member) {
  const photo = member.photo || "";
  const initial = (memberName(member) || "?").charAt(0).toUpperCase();
  return photo
    ? `<img class="roster-tile-avatar-team" src="${esc(photo)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="roster-tile-avatar roster-tile-avatar-team">${esc(initial)}</span>`;
}

export function rosterTileHtml(member, sessions) {
  const trend = loadTrend(sessions || []);
  const pct = Math.min(((trend.ratio || 0) / 1.5) * 100, 100).toFixed(0);
  const statusText = trend.band === "high"
    ? "Higher load than usual"
    : trend.band === "fresh"
    ? "Fresh & recovered"
    : sessions && sessions.length
    ? "On track"
    : "No data yet";
  return `
    <button class="roster-tile" type="button" data-player-sub="${esc(member.sub)}" data-load-band="${trend.band}" aria-label="Open ${esc(memberName(member))}'s details">
      <div class="roster-tile-head">
        ${tileAvatar(member)}
        <div class="roster-tile-who">
          <strong>${esc(memberName(member))}</strong>
          <span>${esc(member.position || "Player")}</span>
        </div>
      </div>
      <div class="load-bar" aria-hidden="true">
        <span class="load-fill is-${trend.band}" style="width:${pct}%"></span>
      </div>
      <div class="roster-tile-foot">
        <span class="roster-tile-summary">${esc(playerSummaryText(sessions || []))}</span>
        <span class="roster-tile-status is-${trend.band}">${esc(statusText)}</span>
      </div>
    </button>`;
}

export function rosterTilesPanelHtml(roster) {
  const members = (roster || []).filter((m) => m.position !== "Coach");
  return `
    <section class="panel roster-tiles-panel">
      <div class="panel-heading">
        <div><span class="eyebrow">Team snapshot</span><h2>Load at a glance</h2></div>
        <button class="button button--ghost button--sm" id="roster-refresh" type="button">Refresh</button>
      </div>
      ${
        members.length
          ? `<div class="roster-tiles" id="roster-tiles">
              ${members
                .map(
                  (m) => `<div class="skeleton skeleton-tile" data-loader-sub="${esc(m.sub)}"></div>`
                )
                .join("")}
            </div>`
          : `<div class="roster-empty">
              <p>No players on your roster yet. Share your team code so players can join &mdash; their shared sessions will appear here.</p>
              ${button("View team page", "team", true)}
            </div>`
      }
      <div class="player-detail" id="player-detail" hidden></div>
    </section>`;
}

// Hydrate skeleton tiles with real data. Stores sharedSessions on state
// so the coach calendar can reuse it without refetching. Tiles already
// hydrated are re-rendered from state rather than re-fetched.
export async function hydrateRosterTiles() {
  const state = getState();
  if (!state.user || state.user.role !== "coach" || !isOnTeam(state)) return;

  const container = document.querySelector("#roster-tiles");
  const members = (state.roster || []).filter((m) => m.position !== "Coach");
  if (!container || !members.length) return;

  const alreadyHydrated = !container.querySelector("[data-loader-sub]");
  const sessions = alreadyHydrated
    ? state.sharedSessions || []
    : await (async () => {
        const { fetchSharedSessions } = await import("../team.js");
        return fetchSharedSessions(state);
      })();

  setState({ ...state, sharedSessions: sessions });

  const byPlayer = {};
  sessions.forEach((s) => {
    if (!byPlayer[s.playerSub]) byPlayer[s.playerSub] = [];
    byPlayer[s.playerSub].push(s);
  });

  container.innerHTML = members.map((m) => rosterTileHtml(m, byPlayer[m.sub] || [])).join("");
}

export function refreshCoachTile(playerSub) {
  const tile = document.querySelector(`.roster-tile[data-player-sub="${playerSub}"]`);
  if (!tile) return;
  const state = getState();
  const member = (state.roster || []).find((m) => m.sub === playerSub);
  if (!member) return;
  const playerSessions = (state.sharedSessions || []).filter((s) => s.playerSub === playerSub);
  tile.outerHTML = rosterTileHtml(member, playerSessions);
  tile.classList.add("tile-glow");
}

export function playerDetailHtml(member, sessions) {
  const sorted = (sessions || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);
  return `
    <div class="player-detail-inner">
      <div class="player-detail-head">
        <div class="roster-tile-head">
          ${tileAvatar(member)}
          <div class="roster-tile-who">
            <strong>${esc(memberName(member))}</strong>
            <span>${esc(member.position || "Player")}</span>
          </div>
        </div>
        <button class="icon-button" id="player-detail-close" type="button" aria-label="Close details">&times;</button>
      </div>
      <div class="player-detail-stats">
        ${(() => {
          const trend = loadTrend(sessions || []);
          return `
            <div><span>7-day avg load</span><strong>${Math.round(trend.avg7)}</strong></div>
            <div><span>28-day avg load</span><strong>${Math.round(trend.avg28)}</strong></div>
            <div><span>Shared sessions</span><strong>${(sessions || []).length}</strong></div>`;
        })()}
      </div>
      ${sorted.length
        ? `<div class="player-detail-list">${sorted
            .map(
              (s) => `<div class="player-detail-row">
                <span>${esc(s.date)}</span>
                <span class="badge">${esc(s.sport || "")}</span>
                <strong>${esc(Math.round(Number(s.load) || 0))} load</strong>
              </div>`
            )
            .join("")}</div>`
        : `<p class="roster-empty">No shared sessions to show.</p>`}
    </div>`;
}

export function fourWeekBlockHtml(plan, week) {
  const selected = weekItems(plan, week);
  return `
    <section class="panel" id="four-week-block">
      <span class="eyebrow">Four-week block</span>
      <h2>${esc(plan.title)}</h2>
      <p class="planner-tip">Use the calendar above (or tap a day here) to plan &mdash; tap again to cycle intensity (Moderate &rarr; Light &rarr; Hard), and once more to remove it.</p>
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
    </section>`;
}

export function renderPlanner() {
  const guard = requireRole("coach");
  if (guard) {
    return layout("Coach planner", "03 / Team workspace", guard);
  }

  const state = getState();
  const plan = planForWeek(activeWeek());
  const week = plan.activeWeek;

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

  const rosterPanel = state.user?.role === "coach" && isOnTeam(state)
    ? rosterTilesPanelHtml(state.roster)
    : "";

  const calendarPanel = state.user?.role === "coach" && isOnTeam(state)
    ? coachCalendarPanelHtml(plan)
    : "";

  return layout(
    "Coach planner",
    "03 / Team workspace",
    `${rosterPanel}
    ${calendarPanel}
    ${fourWeekBlockHtml(plan, week)}

    ${wellnessPanel}`
  );
}

function formatShortDate(dateStr) {
  const parts = String(dateStr).split("-");
  if (parts.length !== 3) return dateStr;
  const d = new Date(`${parts[0]}-${parts[1]}-${parts[2]}T00:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
}
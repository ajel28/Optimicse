import { getState } from "../state.js";
import { esc } from "../utils.js";

/**
 * Coach planning calendar.
 *
 * A week-by-week, drag-and-drop planning view that sits on the Planner
 * page alongside the four-week block. It edits the SAME block-plan data
 * (plan.sessions[week]) so both views stay in sync. On top of the plan
 * it overlays the roster's shared (logged) sessions per day, and can
 * be scoped to one player.
 *
 * Module-level state (calState) is runtime-only — not persisted.
 */

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const INTENSITY_LABEL = { light: "Light", moderate: "Moderate", hard: "Hard" };

export const calState = { scope: "team", player: "" };

function toYMD(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function mondayOf(date) {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function weekDates(planWeek) {
  const monday = mondayOf(new Date());
  monday.setDate(monday.getDate() + (planWeek - 1) * 7);
  return DAY_LABELS.map((name, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      name,
      date: toYMD(d),
      display: d.getDate(),
      month: d.toLocaleDateString("en-US", { month: "short" }),
    };
  });
}

function planItems(plan, week) {
  return (plan.sessions[week] || []).map((item) =>
    typeof item === "string"
      ? { day: item, intensity: "moderate" }
      : { day: item.day, intensity: item.intensity || "moderate" }
  );
}

function actualByDay(sessions, days) {
  const map = {};
  days.forEach((d) => (map[d.date] = { count: 0 }));
  (sessions || []).forEach((s) => {
    if (map[s.date]) map[s.date].count++;
  });
  return map;
}

function memberName(member) {
  if (member.firstName && member.lastName) return `${member.firstName} ${member.lastName}`;
  if (member.username) return `@${member.username}`;
  return member.firstName || "Team member";
}

export function currentCalWeek(plan) {
  return plan.activeWeek || 1;
}

function planWeekLabel(week) {
  const dates = weekDates(week);
  const first = `${dates[0].month} ${dates[0].display}`;
  const last = `${dates[6].month} ${dates[6].display}`;
  return `${first} \u2013 ${last}`;
}

function scopeSelectHtml(members) {
  const state = getState();
  const m = calState.scope === "player" && calState.player
    ? (members || []).find((x) => x.sub === calState.player)
    : null;
  const match = m ? m.sub : "";
  const name = m ? memberName(m) : "";
  return `
    <div class="coach-cal-scope" role="group" aria-label="Calendar scope">
      <button type="button" class="cc-scope-btn${calState.scope === "team" ? " is-active" : ""}" data-scope="team">Team-wide</button>
      <button type="button" class="cc-scope-btn${calState.scope === "player" ? " is-active" : ""}" data-scope="player">Per-player</button>
      ${
        calState.scope === "player"
          ? `<select class="field-input cc-player" id="coach-cal-player" aria-label="Player">
              <option value="">${match ? esc(name) : "-- Choose player --"}</option>
              ${(members || [])
                .map(
                  (mm) =>
                    `<option value="${esc(mm.sub)}"${mm.sub === calState.player ? " selected" : ""}>${esc(memberName(mm))}</option>`
                )
                .join("")}
            </select>`
          : ""
      }
    </div>`;
}

function daySlotHtml(day, planned, actualCount) {
  const cards = planned
    .map(
      (item) => `
      <div class="coach-cal-card is-${item.intensity}" draggable="true" data-day="${item.day}" data-intensity="${item.intensity}">
        <span class="cc-grip">&#8942;&#8942;</span>
        ${esc(INTENSITY_LABEL[item.intensity] || item.intensity)}
      </div>`
    )
    .join("");

  const actual = actualCount > 0
    ? `<div class="coach-cal-actual"><strong>${actualCount}</strong> shared session${actualCount === 1 ? "" : "s"}</div>`
    : "";

  const add = cards ? "" : `<button class="coach-cal-add" type="button" data-day="${day}">+ Add session</button>`;

  return `
    <div class="coach-cal-slot${cards ? "" : " is-empty"}" data-day="${day}" data-count="${actualCount}">
      ${cards}
      ${actual}
      ${add}
    </div>`;
}

export function coachCalendarPanelHtml(plan) {
  const state = getState();
  const week = currentCalWeek(plan);
  const days = weekDates(week);
  const planned = planItems(plan, week);
  const members = (state.roster || []).filter((m) => m.position !== "Coach");

  const sessions =
    calState.scope === "player" && calState.player
      ? (state.sharedSessions || []).filter((s) => s.playerSub === calState.player)
      : state.sharedSessions || [];
  const actual = actualByDay(sessions, days);

  return `
    <section class="panel coach-cal-first coach-cal-loading" id="coach-cal-panel">
      <div class="coach-cal-inner" id="coach-cal-inner">
      <div class="coach-cal-head">
        <button class="icon-button" type="button" data-cal-nav="-1" aria-label="Previous week">&larr;</button>
        <div class="coach-cal-title">
          <span class="eyebrow">Week ${week} of block</span>
          <h2>${planWeekLabel(week)}</h2>
        </div>
        <button class="icon-button" type="button" data-cal-nav="1" aria-label="Next week">&rarr;</button>
      </div>
      ${scopeSelectHtml(members)}
      <div class="coach-cal-grid">
        ${days
          .map((d, i) => {
            const dayKey = DAY_LABELS[i].toLowerCase();
            const dayPlanned = planned.filter((p) => p.day === dayKey);
            return `
          <div class="coach-cal-col">
            <div class="coach-cal-dayhead">
              <strong>${dayKey[0].toUpperCase() + dayKey.slice(1)}</strong>
              <small>${d.display} ${d.month}</small>
            </div>
            ${daySlotHtml(dayKey, dayPlanned, actual[d.date] ? actual[d.date].count : 0)}
          </div>`;
          })
          .join("")}
      </div>
      <p class="field-hint cc-hint">Drag a plan card to another day to move it &mdash; empty cells add a new planned session.</p>
      </div>
    </section>`;
}

export function addPlannedSession(plan, day, intensity = "moderate") {
  const week = currentCalWeek(plan);
  const items = planItems(plan, week);
  if (items.some((i) => i.day === day)) return null;
  const next = [...items, { day, intensity }];
  plan.sessions[week] = next;
  plan.updatedAt = new Date().toISOString();
  return { day, intensity };
}

export function movePlannedSession(plan, fromDay, toDay) {
  if (!fromDay || !toDay || fromDay === toDay) return null;
  const week = currentCalWeek(plan);
  const items = planItems(plan, week);
  const idx = items.findIndex((i) => i.day === fromDay);
  if (idx < 0) return null;
  if (items.some((i) => i.day === toDay)) return { conflict: true };
  const rest = items.filter((i) => i.day !== fromDay);
  const next = [...rest, { ...items[idx], day: toDay }];
  plan.sessions[week] = next;
  plan.updatedAt = new Date().toISOString();
  return { fromDay, toDay };
}

// Rebuild the whole calendar panel from current state.
export function refreshCoachCalPanel(plan) {
  const panel = document.querySelector("#coach-cal-panel");
  if (!panel) return;
  const inner = document.createElement("div");
  inner.innerHTML = coachCalendarPanelHtml(plan);
  const incomingInner = inner.querySelector("#coach-cal-inner");
  const holder = panel.querySelector("#coach-cal-inner");
  if (incomingInner && holder) holder.innerHTML = incomingInner.innerHTML;
  panel.classList.remove("coach-cal-loading");
}
import { getState } from "../state.js";
import { esc } from "../utils.js";
import { layout } from "../router.js";
import { isOnTeam, teamDisplayName } from "../team.js";

/**
 * Team management page.
 *
 * Renders differently per role and state:
 *  - Coach with team     → dashboard: team identity, join code, roster, leave? (no — coach keeps team; can delete via removing all? we show settings + roster management)
 *  - Coach without team  → create-team form
 *  - Player with team    → team info + leave button
 *  - Player without team → join-by-code form
 */

const ROLE_TITLES = { coach: "Coach", player: "Player" };

function avatarHtml(member, size = "") {
  const name = member.firstName && member.lastName
    ? `${member.firstName} ${member.lastName}`
    : member.username || member.firstName || member.sub || "?";
  const initial = (name || "?").charAt(0).toUpperCase();
  const photo = member.photo || "";
  return photo
    ? `<img class="team-member-photo ${size}" src="${esc(photo)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="team-member-avatar ${size}">${esc(initial)}</span>`;
}

function memberName(member) {
  if (member.firstName && member.lastName) return `${member.firstName} ${member.lastName}`;
  if (member.username) return `@${member.username}`;
  return member.firstName || "Team member";
}

function coachHeaderHtml(team, roster) {
  return `
    <section class="panel team-intro-row">
      <div class="team-name-block">
        <span class="team-color-dot" style="background:${esc(team.accentColor)}"></span>
        <div>
          <span class="eyebrow">My team</span>
          <h2>${esc(teamDisplayName(team))}</h2>
          <p class="team-meta">${esc(team.sport || "Soccer")} &middot; ${roster.length} member${roster.length === 1 ? "" : "s"}</p>
        </div>
      </div>
      <div class="team-code-block">
        <span class="eyebrow">Team join code</span>
        <div class="team-code-display" id="team-code" data-code="${esc(team.joinCode || "")}">
          <strong>${esc(team.joinCode || "------")}</strong>
          <button class="icon-button team-code-copy" id="team-code-copy" type="button" aria-label="Copy join code">&#10697;</button>
        </div>
        <button class="button button--ghost button--sm" id="team-regenerate" type="button">New code</button>
        <p class="field-hint">Share this code so players can join your team.</p>
      </div>
    </section>`;
}

function coachRosterHtml(roster) {
  if (!roster.length) {
    return `
      <section class="panel">
        <span class="eyebrow">Roster</span>
        <div class="team-empty">
          <h3>Your roster is waiting</h3>
          <p>Share your team code above — players enter it on their Team page (or Profile) to join. Their shared sessions will show up in your Planner.</p>
        </div>
      </section>`;
  }
  return `
    <section class="panel">
      <div class="panel-heading">
        <div><span class="eyebrow">Roster</span><h2>${roster.length} member${roster.length === 1 ? "" : "s"}</h2></div>
      </div>
      <div class="roster-list">
        ${roster
          .map((m) => {
            const isCoach = m.position === "Coach";
            return `<div class="roster-row" data-player-sub="${esc(m.sub)}">
            ${avatarHtml(m)}
            <div class="roster-row-name">
              <strong>${esc(memberName(m))}</strong>
              <span>${isCoach ? "Coach" : esc(m.position || "Player")}</span>
            </div>
            <span class="badge">${isCoach ? "Coach" : "Player"}</span>
            ${!isCoach ? `<button class="icon-button roster-remove" type="button" aria-label="Remove ${esc(memberName(m))}">&times;</button>` : ""}
          </div>`;
          })
          .join("")}
      </div>
    </section>`;
}

function playerHeaderHtml(team) {
  return `
    <section class="panel team-intro-row">
      <div class="team-name-block">
        <span class="team-color-dot" style="background:${esc(team.accentColor)}"></span>
        <div>
          <span class="eyebrow">My team</span>
          <h2>${esc(teamDisplayName(team))}</h2>
          <p class="team-meta">${esc(team.sport || "Soccer")} &middot; led by your coach</p>
        </div>
      </div>
      <button class="button button--secondary button--sm" id="team-leave" type="button">Leave team</button>
    </section>`;
}

function createTeamHtml() {
  return layout(
    "You don't have a team yet",
    "03 / Team workspace",
    `<section class="panel team-form-panel">
      <span class="eyebrow">Set up your team</span>
      <h2>Create a team</h2>
      <p class="team-p">Players join with a shareable 6-character code. You stay in full control of the roster.</p>
      <form id="create-team-form" class="team-form" novalidate>
        <div class="form-field">
          <label class="field-label" for="team-name">Team name</label>
          <input class="field-input" id="team-name" name="name" type="text" placeholder="Northbridge FC" maxlength="40" data-validate="required" required>
        </div>
        <div class="team-form-grid">
          <div class="form-field">
            <label class="field-label" for="team-sport">Sport</label>
            <select class="field-input" id="team-sport" name="sport">
              <option>Soccer</option>
              <option>Basketball</option>
              <option>Football</option>
              <option>Track</option>
              <option>Swimming</option>
              <option>Tennis</option>
            </select>
          </div>
          <div class="form-field">
            <label class="field-label" for="team-color">Accent color</label>
            <div class="team-color-row">
              ${["#a855f7", "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4"].map(
                (c) => `<button type="button" class="team-color-option${c === "#a855f7" ? " is-selected" : ""}" data-color="${c}" style="background:${c}" aria-label="Pick ${c}"></button>`
              ).join("")}
            </div>
            <input type="hidden" id="team-color-value" value="#a855f7">
          </div>
        </div>
        <button class="button button--primary form-submit" type="submit">Create team <span>&rarr;</span></button>
        <div class="form-message" id="team-form-message" role="status"></div>
      </form>
    </section>`
  );
}

function joinTeamHtml() {
  return layout(
    "You're not on a team yet",
    "03 / Team workspace",
    `<section class="panel team-form-panel">
      <span class="eyebrow">Join your team</span>
      <h2>Have a team code?</h2>
      <p class="team-p">Ask your coach for the 6-character code and enter it below. Your shared sessions will be visible to them.</p>
      <form id="join-team-form" class="team-form" novalidate>
        <div class="form-field">
          <label class="field-label" for="team-code-input">Team code</label>
          <input class="field-input team-code-input" id="team-code-input" name="code" type="text" placeholder="ABC123" maxlength="6" autocomplete="off" spellcheck="false" autocorrect="off" data-validate="required,joincode" required>
          <span class="field-hint" id="team-code-hint" role="status">6 characters &mdash; no spaces</span>
        </div>
        <button class="button button--primary form-submit" type="submit">Join team <span>&rarr;</span></button>
        <div class="form-message" id="team-form-message" role="status"></div>
      </form>
    </section>`
  );
}

export function renderTeam() {
  const state = getState();

  if (state.user && state.user.role === "coach" && isOnTeam(state)) {
    return layout(
      "Team",
      "03 / Team workspace",
      `${coachHeaderHtml(state.team, state.roster)}
       ${coachRosterHtml(state.roster)}`
    );
  }

  if (state.user && isOnTeam(state)) {
    return layout(
      "Team",
      "03 / Team workspace",
      playerHeaderHtml(state.team)
    );
  }

  if (state.user && state.user.role === "coach") {
    return createTeamHtml();
  }

  if (state.user) {
    return joinTeamHtml();
  }

  return layout(
    "Team",
    "03 / Team workspace",
    `<section class="panel team-form-panel">
      <span class="eyebrow">Team workspace</span>
      <h2>Log in to join a team.</h2>
      <p class="team-p">Players join with a team code; coaches create a team and share their code.</p>
      <a class="button button--primary" href="#/auth">Log in / Sign up <span>&rarr;</span></a>
    </section>`
  );
}
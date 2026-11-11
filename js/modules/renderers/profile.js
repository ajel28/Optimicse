import { getState, setState, SPORTS } from "../state.js";
import { icon } from "../ui.js";
import { esc } from "../utils.js";
import { layout } from "../router.js";
import { isOnTeam, teamDisplayName, validateJoinCode } from "../team.js";

function getInitial(name, email) {
  const n = name || email?.split("@")[0] || "";
  return n.charAt(0).toUpperCase() || "?";
}

export function cmToFtIn(cm) {
  if (!cm || isNaN(cm) || cm <= 0) return { ft: "", inch: "" };
  const totalIn = cm / 2.54;
  let ft = Math.floor(totalIn / 12);
  let inch = Math.round(totalIn % 12);
  if (inch >= 12) {
    ft += 1;
    inch = 0;
  }
  return { ft, inch };
}

export function ftInToCm(ft, inch) {
  const f = parseFloat(ft) || 0;
  const i = parseFloat(inch) || 0;
  return Math.round((f * 30.48 + i * 2.54) * 10) / 10;
}

export function renderHeightInputs(draft = null) {
  const state = getState();
  const p = draft || state.profile || {};
  const heightUnit = p.heightUnit || "ft";
  const heightCm = parseFloat(p.height) || "";

  if (heightUnit === "cm") {
    return `<div class="field-unit-wrap">
      <label class="sr-only" for="pf-height">Height in centimeters</label><input class="field-input" id="pf-height" name="height" type="number" inputmode="decimal" data-validate="number,positive" min="60" max="260" step="0.1" placeholder="175" value="${esc(heightCm)}">
      <span class="field-unit">cm</span>
    </div>`;
  }

  const { ft, inch } = cmToFtIn(heightCm);
  return `<div class="segmented-input">
    <div class="field-unit-wrap">
      <label class="sr-only" for="pf-height-ft">Height in feet</label><input class="field-input" id="pf-height-ft" name="heightFt" type="number" inputmode="numeric" data-validate="number,positive" min="3" max="8" step="1" placeholder="5" value="${esc(ft)}">
      <span class="field-unit">ft</span>
    </div>
    <div class="field-unit-wrap">
      <label class="sr-only" for="pf-height-in">Height in inches</label><input class="field-input" id="pf-height-in" name="heightIn" type="number" inputmode="numeric" data-validate="number,positive" min="0" max="11" step="1" placeholder="10" value="${esc(inch)}">
      <span class="field-unit">in</span>
    </div>
  </div>`;
}

function profileField(name, label, type, value, extra = "") {
  return `<div class="form-field">
    <label class="field-label" for="pf-${name}">${esc(label)}</label>
    <input class="field-input" id="pf-${name}" name="${name}" type="${type}" value="${esc(value || "")}" ${extra}>
  </div>`;
}

export function profileTeamSectionHtml() {
  const state = getState();
  const user = state.user;
  if (!user) return "";

  const onTeam = isOnTeam(state);
  const team = state.team;

  if (user.role === "coach") {
    if (onTeam) {
      const memberCount = (state.roster || []).length;
      return `
        <section class="panel profile-team-section">
          <div class="profile-team-head">
            <div>
              <span class="eyebrow">Team</span>
              <h2>${esc(teamDisplayName(team))}</h2>
            </div>
            <span class="badge">${memberCount} member${memberCount === 1 ? "" : "s"}</span>
          </div>
          <p class="profile-team-hint">Manage your roster and join code from the team dashboard.</p>
          <a class="button button--ghost" href="#/team">Open team dashboard <span>&rarr;</span></a>
        </section>`;
    }
    return `
      <section class="panel profile-team-section">
        <span class="eyebrow">Team</span>
        <h2>No team yet</h2>
        <p class="profile-team-hint">Create a team and share its join code with your players.</p>
        <a class="button button--ghost" href="#/team">Create a team <span>&rarr;</span></a>
      </section>`;
  }

  if (onTeam) {
    return `
      <section class="panel profile-team-section">
        <div class="profile-team-head">
          <div>
            <span class="eyebrow">Team</span>
            <h2>${esc(teamDisplayName(team))}</h2>
          </div>
          <span class="badge">Joined</span>
        </div>

        <p class="profile-team-hint">Your shared sessions appear on your coach's planning calendar.</p>
        <button class="button button--danger" id="profile-leave-team" type="button">Leave team</button>
        <div class="form-message" id="profile-team-message" role="status"></div>
      </section>`;
  }

  return `
    <section class="panel profile-team-section">
      <span class="eyebrow">Team</span>
      <h2>Join a team</h2>
      <p class="profile-team-hint">Enter the 6-character code from your coach to link your sessions to the team.</p>
      <form id="profile-join-form" class="profile-join-form" novalidate>
        <div class="form-field">
          <label class="field-label" for="profile-join-code">Team code</label>
          <input class="join-code-input" id="profile-join-code" name="code" inputmode="text" maxlength="6" autocomplete="off" spellcheck="false" placeholder="ABC123" data-validate="required,joincode" required>
          <span class="field-hint" id="profile-code-status" role="status"></span>
        </div>
        <button class="button button--primary" id="profile-join-btn" type="submit">Join team <span>&rarr;</span></button>
      </form>
      <div class="form-message" id="profile-team-message" role="status"></div>
    </section>`;
}

export function renderProfile() {
  const state = getState();
  const user = state.user;
  const p = state.profile || {};

  if (!user) {
    return layout("Profile", "Account", `<div class="guard">
      <span class="eyebrow">Account required</span>
      <h2>Log in to view your profile.</h2>
      <p><a class="button button--primary" href="#/auth">Log in &rarr;</a></p>
    </div>`);
  }

  const isCoach = user.role === "coach";
  const initial = getInitial(p.firstName || user.name, user.email);
  const photoSrc = p.photo || "";

  return layout(
    "Profile",
    "Account",
    `<div class="profile-page">
      <div class="profile-card panel">
        <div class="profile-photo-section">
          <div class="profile-photo-wrap">
            <div class="profile-photo" id="profile-photo-preview">
              ${photoSrc
                ? `<img src="${esc(photoSrc)}" alt="Profile photo">`
                : `<span class="profile-initial">${esc(initial)}</span>`
              }
            </div>
            <button type="button" class="profile-photo-overlay" id="photo-overlay" aria-label="Choose a new profile photo">${icon('upload')}<span>Change photo</span></button>
            <input type="file" id="photo-input" accept="image/jpeg,image/png,image/webp" hidden>
          </div>
          ${photoSrc ? `<button class="button button--ghost profile-remove-photo" id="remove-photo" type="button">Remove photo</button>` : ""}
          <div class="form-message" id="photo-message" role="status"></div>
        </div>

        <form id="profile-form" class="profile-form" novalidate>
          <div class="profile-section">
            <span class="eyebrow">The basics</span>
            <div class="profile-grid">
              <div class="form-field">
                <label class="field-label" for="pf-username">Username</label>
                <div class="username-input">
                  <span class="username-at">@</span>
                  <input class="field-input" id="pf-username" name="username" placeholder="striker07" autocomplete="off" spellcheck="false" maxlength="20" value="${esc(user.username || p.username || "")}" data-validate="required,username" required>
                </div>
                <span class="field-hint" id="pf-username-status" role="status">How the team addresses you</span>
              </div>
              ${profileField("firstName", "First name", "text", p.firstName, 'autocomplete="given-name"')}
              ${profileField("lastName", "Last name", "text", p.lastName, 'autocomplete="family-name"')}
              ${profileField("dob", "Date of birth", "date", p.dob)}
              <div class="form-field">
                <label class="field-label" for="pf-sport">Sport</label>
                <select class="field-input" id="pf-sport" name="sport">
                  ${SPORTS.map(
                    (s) => `<option ${s === (p.sport || state.selectedSport) ? "selected" : ""}>${esc(s)}</option>`
                  ).join("")}
                </select>
              </div>
              ${!isCoach ? profileField("position", "Position", "text", p.position, 'placeholder="Forward, Midfielder..."') : ""}
            </div>
          </div>

          <div class="profile-section">
            <span class="eyebrow">${isCoach ? "Coaching info" : "Body & sport"}</span>
            <div class="profile-grid">
              ${isCoach
                ? `${profileField("organization", "Team / Organization", "text", p.organization, 'placeholder="FC Barcelona"')}
                   ${profileField("sportsCoached", "Sports coached", "text", p.sportsCoached, 'placeholder="Soccer, Track"')}`
                : `<div class="form-field">
                     <label class="field-label">Height</label>
                     <div class="height-inputs" id="pf-height-inputs">
                       ${renderHeightInputs()}
                     </div>
                   </div>
                   <div class="form-field">
                     <label class="field-label">Height unit</label>
                     <div class="unit-toggle" id="pf-height-unit-toggle">
                       <label class="unit-option"><input type="radio" name="heightUnit" value="cm" ${(p.heightUnit || "ft") === "cm" ? "checked" : ""}><span>cm</span></label>
                       <label class="unit-option"><input type="radio" name="heightUnit" value="ft" ${(p.heightUnit || "ft") === "ft" ? "checked" : ""}><span>ft / in</span></label>
                     </div>
                   </div>
                   ${profileField("weight", "Weight", "number", p.weight, 'placeholder="70" min="20" max="700" step="0.1" data-validate="number,positive"')}
                   <div class="form-field">
                     <label class="field-label">Weight unit</label>
                     <div class="unit-toggle" id="pf-weight-unit-toggle">
                       <label class="unit-option"><input type="radio" name="weightUnit" value="kg" ${(p.weightUnit || "kg") === "kg" ? "checked" : ""}><span>kg</span></label>
                       <label class="unit-option"><input type="radio" name="weightUnit" value="lb" ${p.weightUnit === "lb" ? "checked" : ""}><span>lb</span></label>
                     </div>
                   </div>
                   <div class="form-field">
                     <label class="field-label" for="pf-dominant">Dominant side</label>
                     <select class="field-input" id="pf-dominant" name="dominant">
                       <option value="">--</option>
                       <option value="right" ${p.dominant === "right" ? "selected" : ""}>Right</option>
                       <option value="left" ${p.dominant === "left" ? "selected" : ""}>Left</option>
                       <option value="ambidextrous" ${p.dominant === "ambidextrous" ? "selected" : ""}>Ambidextrous</option>
                     </select>
                   </div>`}
            </div>
          </div>

          <div class="profile-section">
            <span class="eyebrow">Your story</span>
            <div class="form-field">
              <label class="field-label" for="pf-bio">A little about you</label>
              <textarea class="field-input field-textarea" id="pf-bio" name="bio" rows="3" maxlength="280" placeholder="A short bio about yourself...">${esc(p.bio || "")}</textarea>
              <span class="field-hint">${(p.bio || "").length}/280</span>
            </div>
          </div>

          <div class="profile-actions" id="profile-save-bar" hidden>
            <button class="button button--primary" type="submit">Save changes ${icon("check")}</button>
            <span class="profile-dirty-label">Unsaved changes</span>
            <div class="form-message" id="profile-message" role="status"></div>
          </div>
        </form>
      </div>
      ${profileTeamSectionHtml()}
    </div>`
  );
}

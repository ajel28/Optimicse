import { cmToFtIn } from '../height.js';
import { getState, SPORTS } from "../state.js";
import { esc } from "../utils.js";
import { layout, signInPrompt } from "../router.js";

function getInitial(name, email) {
  const n = name || email?.split("@")[0] || "";
  return n.charAt(0).toUpperCase() || "?";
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
  return `<div class="height-pair">
    <div class="field-unit-wrap">
      <label class="sr-only" for="pf-height-ft">Height in feet</label><input class="field-input" id="pf-height-ft" name="heightFt" type="number" inputmode="numeric" data-validate="number,positive" min="2" max="8" step="1" placeholder="5" value="${esc(ft)}">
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

const choice = (name, value, label, checked) => `<label><input type="radio" name="${name}" value="${value}" ${checked ? "checked" : ""}><span>${label}</span></label>`;

export function renderProfile() {
  const state = getState();
  const { user } = state;
  if (!user) return layout("Profile", "", signInPrompt("Sign in to see your profile", "Your name, photo and measurements are saved to your account."));
  const p = state.profile || {};
  const coach = user.role === "coach";
  const heightUnit = p.heightUnit || "ft", weightUnit = p.weightUnit || "kg";
  const sport = p.sport || state.selectedSport;
  return layout("Profile", coach ? "" : "Your team can see your name, username, photo and position. The rest is only for you.", `<form id="profile-form" class="form form--wide" novalidate>
    <section class="band"><h2>You</h2><div>
      <div class="profile-photo-section">
        <div class="profile-photo" id="profile-photo-preview">${p.photo ? `<img src="${esc(p.photo)}" alt="Profile photo">` : `<span>${esc(getInitial(p.firstName || user.name, user.email))}</span>`}</div>
        <div class="actions"><button type="button" class="button button--soft button--sm" id="photo-overlay">Choose a photo</button>${p.photo ? '<button class="button button--plain button--sm" id="remove-photo" type="button">Remove photo</button>' : ""}</div>
        <input type="file" id="photo-input" accept="image/jpeg,image/png,image/webp" hidden>
        <p class="form-message" id="photo-message" role="status"></p>
      </div>
      <div class="fields">
        ${profileField("firstName", "First name", "text", p.firstName, 'maxlength="100" autocomplete="given-name"')}
        ${profileField("lastName", "Last name", "text", p.lastName, 'maxlength="100" autocomplete="family-name"')}
        <div class="form-field"><label class="field-label" for="pf-username">Username</label><input class="field-input" id="pf-username" name="username" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="20" value="${esc(p.username || user.username || "")}" data-validate="username"><span class="field-hint" id="pf-username-status" role="status"></span></div>
        ${profileField("dob", "Date of birth", "date", p.dob)}
        <div class="form-field form-field--full"><label class="field-label" for="pf-bio">Bio</label><textarea class="field-input" id="pf-bio" name="bio" rows="3" maxlength="280">${esc(p.bio || "")}</textarea><span class="field-hint">${(p.bio || "").length}/280</span></div>
      </div>
    </div></section>
    <section class="band"><h2>${coach ? "Coaching" : "Sport and body"}</h2><div class="fields">
      <div class="form-field"><label class="field-label" for="pf-sport">Main sport</label><select class="field-input" id="pf-sport" name="sport">${SPORTS.map((name) => `<option ${name === sport ? "selected" : ""}>${name}</option>`).join("")}</select></div>
      ${coach ? `
        ${profileField("organization", "Club or school", "text", p.organization, 'maxlength="100"')}
        ${profileField("sportsCoached", "Sports you coach", "text", p.sportsCoached, 'maxlength="100"')}` : `
        ${profileField("position", "Position", "text", p.position, 'maxlength="100"')}
        <div class="form-field"><span class="field-label">Height</span><div id="pf-height-inputs">${renderHeightInputs()}</div>
          <div class="segmented segmented--sm" id="pf-height-unit-toggle" role="group" aria-label="Height unit">${choice("heightUnit", "cm", "cm", heightUnit === "cm")}${choice("heightUnit", "ft", "ft and in", heightUnit === "ft")}</div></div>
        <div class="form-field"><label class="field-label" for="pf-weight">Weight</label><input class="field-input" id="pf-weight" name="weight" type="number" inputmode="decimal" min="20" max="700" step="0.1" value="${esc(p.weight || "")}" data-validate="number,positive">
          <div class="segmented segmented--sm" id="pf-weight-unit-toggle" role="group" aria-label="Weight unit">${choice("weightUnit", "kg", "kg", weightUnit === "kg")}${choice("weightUnit", "lb", "lb", weightUnit === "lb")}</div></div>
        <div class="form-field"><label class="field-label" for="pf-dominant">Dominant side</label><select class="field-input" id="pf-dominant" name="dominant"><option value="">Not set</option>${["right", "left", "ambidextrous"].map((side) => `<option value="${side}" ${p.dominant === side ? "selected" : ""}>${side === "ambidextrous" ? "Both" : side[0].toUpperCase() + side.slice(1)}</option>`).join("")}</select></div>`}
    </div></section>
    <div class="save-bar" id="profile-save-bar" hidden><button class="button button--primary" type="submit">Save changes</button><p class="form-message" id="profile-message" role="status"></p></div>
  </form>`);
}

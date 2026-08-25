import { getState, setState, SPORTS } from "../state.js";
import { esc } from "../utils.js";
import { layout } from "../router.js";

function getInitial(name, email) {
  const n = name || email?.split("@")[0] || "";
  return n.charAt(0).toUpperCase() || "?";
}

function profileField(name, label, type, value, extra = "") {
  return `<div class="form-field">
    <label class="field-label" for="pf-${name}">${esc(label)}</label>
    <input class="field-input" id="pf-${name}" name="${name}" type="${type}" value="${esc(value || "")}" ${extra}>
  </div>`;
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
            <label class="profile-photo-overlay" id="photo-overlay">
              <span>Change photo</span>
              <input type="file" id="photo-input" accept="image/jpeg,image/png,image/webp" hidden>
            </label>
          </div>
          ${photoSrc ? `<button class="button button--ghost profile-remove-photo" id="remove-photo" type="button">Remove photo</button>` : ""}
          <div class="form-message" id="photo-message" role="status"></div>
        </div>

        <form id="profile-form" class="profile-form" novalidate>
          <div class="profile-section">
            <span class="eyebrow">Personal info</span>
            <div class="profile-grid">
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
            <span class="eyebrow">${isCoach ? "Coaching info" : "Physical stats"}</span>
            <div class="profile-grid">
              ${isCoach
                ? `${profileField("organization", "Team / Organization", "text", p.organization, 'placeholder="FC Barcelona"')}
                   ${profileField("sportsCoached", "Sports coached", "text", p.sportsCoached, 'placeholder="Soccer, Track"')}`
                : `${profileField("height", "Height", "text", p.height, 'placeholder="175"')}
                   <div class="form-field">
                     <label class="field-label">Height unit</label>
                     <div class="unit-toggle">
                       <label class="unit-option"><input type="radio" name="heightUnit" value="cm" ${(p.heightUnit || "cm") === "cm" ? "checked" : ""}><span>cm</span></label>
                       <label class="unit-option"><input type="radio" name="heightUnit" value="ft" ${p.heightUnit === "ft" ? "checked" : ""}><span>ft/in</span></label>
                     </div>
                   </div>
                   ${profileField("weight", "Weight", "text", p.weight, 'placeholder="70"')}
                   <div class="form-field">
                     <label class="field-label">Weight unit</label>
                     <div class="unit-toggle">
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
            <span class="eyebrow">About</span>
            <div class="form-field">
              <label class="field-label" for="pf-bio">Bio / Notes</label>
              <textarea class="field-input field-textarea" id="pf-bio" name="bio" rows="3" maxlength="280" placeholder="A short bio about yourself...">${esc(p.bio || "")}</textarea>
              <span class="field-hint">${(p.bio || "").length}/280</span>
            </div>
          </div>

          <div class="profile-actions">
            <button class="button button--primary" type="submit">Save profile <span>&rarr;</span></button>
            <div class="form-message" id="profile-message" role="status"></div>
          </div>
        </form>
      </div>
    </div>`
  );
}

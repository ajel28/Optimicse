import { getState, setState } from "../state.js";
import { esc } from "../utils.js";
import {
  loginWithRedirect,
  logout,
  isConfigured,
  getUser,
  isAuthenticated,
  syncUser,
} from "../auth0.js";

function guard(content) {
  return `<div class="page">
    <div class="auth-page">
      ${content}
    </div>
  </div>`;
}

export function renderAuth() {
  const state = getState();
  const user = state.user;
  const configured = isConfigured();

  // ── Logged-in view ───────────────────────────────────────────
  if (user) {
    return guard(`
      <div class="auth-card auth-card--center">
        <div class="auth-avatar">
          ${user.picture
            ? `<img src="${esc(user.picture)}" alt="${esc(user.name)}" referrerpolicy="no-referrer">`
            : `<div class="auth-avatar-fallback">${esc(user.name?.charAt(0) || user.email?.charAt(0) || "?")}</div>`
          }
        </div>
        <span class="eyebrow">Signed in</span>
        <h2 class="auth-welcome">${esc(user.name || user.email)}</h2>
        <p class="auth-email">${esc(user.email)}</p>
        <div class="auth-role-badge">${esc(user.role)}</div>
        <div class="auth-actions">
          <a class="button button--primary" href="#/insights">Go to Insights &rarr;</a>
          <button class="button button--secondary" id="logout-button" type="button">Sign out</button>
        </div>
      </div>
    `);
  }

  // ── Login / Signup view ──────────────────────────────────────
  return guard(`
    <div class="auth-card">
      <div class="auth-header">
        <span class="eyebrow">Account access</span>
        <h2>Get started.</h2>
        <p>Sign in to track sessions, view insights, and manage your training.</p>
      </div>

      ${
        configured
          ? `<button class="auth0-button" id="auth0-login" type="button">
              <svg class="auth0-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/>
                <path d="M8 12l2 2 4-4"/>
              </svg>
              Continue with Auth0
            </button>
            <div class="auth-divider">or</div>`
          : `<div class="auth-notice">
              <span class="auth-notice-icon">&#9432;</span>
              <span>Auth0 is not configured yet. Set your domain and client ID in <code>js/modules/auth0.js</code>.</span>
            </div>`
      }

      <div class="auth-tabs" role="tablist">
        <button class="auth-tab is-active" data-auth-mode="login" role="tab" aria-selected="true">Log in</button>
        <button class="auth-tab" data-auth-mode="signup" role="tab" aria-selected="false">Sign up</button>
      </div>

      <form id="auth-form" class="auth-form" novalidate>
        <div class="auth-form-fields">
          <div class="form-field">
            <label class="field-label" for="auth-email">Email address</label>
            <input class="field-input" id="auth-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" data-validate="required,email" required>
          </div>
          <div class="form-field">
            <label class="field-label" for="auth-password">Password</label>
            <input class="field-input" id="auth-password" name="password" type="password" placeholder="Min. 8 characters" minlength="8" data-validate="required,password" autocomplete="current-password" required>
          </div>
        </div>

        <div id="signup-fields" class="auth-form-fields" hidden>
          <div class="form-row">
            <div class="form-field">
              <label class="field-label" for="auth-name">Full name</label>
              <input class="field-input" id="auth-name" name="name" placeholder="Alex Morgan">
            </div>
            <div class="form-field">
              <label class="field-label" for="auth-sports">Sport</label>
              <input class="field-input" id="auth-sports" name="sports" placeholder="Soccer">
            </div>
          </div>
          <div class="form-field">
            <label class="field-label">Account type</label>
            <div class="role-picker">
              <label class="role-option">
                <input type="radio" name="role" value="player" checked>
                <span class="role-box">
                  <span class="role-icon">&#9899;</span>
                  Player
                </span>
              </label>
              <label class="role-option">
                <input type="radio" name="role" value="coach">
                <span class="role-box">
                  <span class="role-icon">&#9881;</span>
                  Coach
                </span>
              </label>
            </div>
          </div>
        </div>

        <button class="button button--primary auth-submit" type="submit">
          <span id="auth-submit-text">Log in</span>
          <span>&rarr;</span>
        </button>
        <div class="form-message" id="auth-message" role="status"></div>
      </form>
    </div>
  `);
}

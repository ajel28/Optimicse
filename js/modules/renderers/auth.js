import { getState, setState } from "../state.js";
import { esc, displayName } from "../utils.js";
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
        <h2 class="auth-welcome">${esc(displayName(state))}</h2>
        <p class="auth-email">${esc(user.email)}</p>
        <div class="auth-role-badge">${esc(user.role)}</div>
        <div class="auth-actions">
          <a class="button button--primary" href="#/profile">Go to Profile &rarr;</a>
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

      <div class="auth-tabs" role="tablist">
        <button class="auth-tab is-active" data-auth-mode="login" role="tab" aria-selected="true">Log in</button>
        <button class="auth-tab" data-auth-mode="signup" role="tab" aria-selected="false">Sign up</button>
      </div>

      <!-- Login tab -->
      <div id="login-panel">
        ${configured
          ? `<button class="auth0-button auth0-button--google" id="google-login" type="button">
              <svg class="auth0-icon" viewBox="0 0 24 24" width="20" height="20">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Sign in with Google
            </button>
            <div class="auth-divider">or</div>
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
              <button class="button button--primary auth-submit" type="submit">
                <span id="auth-submit-text">Log in</span>
                <span>&rarr;</span>
              </button>
              <div class="form-message" id="auth-message" role="status"></div>
            </form>`
          : `<div class="auth-notice">
              <span class="auth-notice-icon">&#9432;</span>
              <span>Auth0 is not configured yet. Set your domain and client ID in <code>js/modules/auth0.js</code>.</span>
            </div>`
        }
      </div>

      <!-- Signup tab (hidden by default) -->
      <div id="signup-panel" hidden>
        <form id="auth-form" class="auth-form" novalidate>
          <div class="auth-form-fields">
            <div class="form-field">
              <label class="field-label" for="auth-username">Username</label>
              <input class="field-input" id="auth-username" name="username" placeholder="striker07" autocomplete="off" spellcheck="false" maxlength="20" data-validate="required,username" required>
              <span class="field-hint" id="auth-username-status" role="status"></span>
            </div>
            <div class="form-field">
              <label class="field-label" for="auth-email">Email address</label>
              <input class="field-input" id="auth-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" data-validate="required,email" required>
            </div>
            <div class="form-field">
              <label class="field-label" for="auth-password">Password</label>
              <input class="field-input" id="auth-password" name="password" type="password" placeholder="Min. 8 characters" minlength="8" data-validate="required,password" autocomplete="new-password" required>
            </div>
          </div>
          <div class="auth-form-fields">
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
            <span id="auth-submit-text">Create account</span>
            <span>&rarr;</span>
          </button>
          <div class="form-message" id="auth-message" role="status"></div>
        </form>
      </div>
    </div>
  `);
}

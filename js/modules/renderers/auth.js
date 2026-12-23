import { getState } from '../state.js';
import { esc, displayName } from '../utils.js';
import { icon, segmented } from '../ui.js';
import { getAuthError } from '../auth0.js';
import { photo } from '../router.js';
import { MINIMUM_AGE } from '../legal.js';

const field = (id, name, label, type, attributes, hint = '') => `<div class="form-field"><label class="field-label" for="${id}">${label}</label><input class="field-input" id="${id}" name="${name}" type="${type}" ${attributes} required>${hint}</div>`;

export function renderAuth() {
  const state = getState();
  const frame = content => `<div class="auth"><div class="auth-photo" aria-hidden="true">${photo('training-rhythm', 1200, 1800, { eager: true, sizes: '(max-width: 60rem) 100vw, 55vw' })}</div><div class="auth-body">${content}</div></div>`;
  if (state.user && !getAuthError()) return frame(`<h1>You’re signed in</h1><p>This is ${esc(displayName(state))}’s account.</p><p class="actions"><a class="button button--primary" href="#/training">See training</a><button class="button button--soft" id="logout-button" type="button">Sign out</button></p>`);
  const requested = new URLSearchParams(location.hash.split('?')[1]).get('role');
  const tab = (mode, label, on) => `<button type="button" id="${mode}-tab" data-auth-mode="${mode}" role="tab" aria-selected="${on}" aria-controls="${mode}-panel" tabindex="${on ? 0 : -1}">${label}</button>`;
  return frame(`<h1>Your OPTIMICSE account</h1>
    <div class="tabs" role="tablist" aria-label="Account">${tab('login', 'Sign in', !requested)}${tab('signup', 'Create account', Boolean(requested))}</div>
    <div id="login-panel" class="form" role="tabpanel" aria-labelledby="login-tab" ${requested ? 'hidden' : ''}>
      <p>We’ll take you to our secure sign-in page. You can use your email or Google.</p>
      <button class="button button--primary" id="secure-login" type="button">Continue to sign in</button>
      <p id="login-message" class="form-message error" role="status">${esc(getAuthError())}</p>
    </div>
    <div id="signup-panel" role="tabpanel" aria-labelledby="signup-tab" ${requested ? '' : 'hidden'}><form id="signup-form" class="form" novalidate>
      <fieldset class="plain"><legend class="field-label">I’m a</legend>${segmented('role', [{ value: 'player', label: 'Player' }, { value: 'coach', label: 'Coach' }], requested === 'coach' ? 'coach' : 'player')}</fieldset>
      ${field('signup-name', 'name', 'Your name', 'text', 'autocomplete="name" data-validate="required"')}
      ${field('auth-username', 'username', 'Username', 'text', 'maxlength="20" autocomplete="username" autocapitalize="none" data-validate="required,username"', '<span class="field-hint" id="auth-username-status" role="status">3 to 20 letters, numbers, dots, dashes or underscores.</span>')}
      ${field('signup-email', 'email', 'Email', 'email', 'autocomplete="email" data-validate="required,email"')}
      <div class="form-field"><label class="field-label" for="signup-password">Password</label><div class="password"><input class="field-input" id="signup-password" name="password" type="password" autocomplete="new-password" minlength="8" data-validate="required,password" required><button class="icon-button" type="button" data-password-toggle="signup-password" aria-label="Show password" aria-pressed="false">${icon('eye')}</button></div><span class="field-hint">At least eight characters.</span></div>
      <p class="field-hint">By creating an account, you confirm that you’re at least ${MINIMUM_AGE} and agree to the <a href="#/terms">terms</a> and <a href="#/privacy">privacy policy</a>.</p>
      <button class="button button--primary" type="submit">Create account</button>
      <p class="form-message" id="signup-message" role="status"></p>
      <p class="field-hint">Next, you’ll sign in on our secure page.</p>
    </form></div>`);
}

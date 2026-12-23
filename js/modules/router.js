import { getState } from './state.js';
import { renderHome } from './renderers/home.js';
import { renderAbout } from './renderers/about.js';
import { renderAuth } from './renderers/auth.js';
import { renderTraining } from './renderers/training.js';
import { renderPlan } from './renderers/plan.js';
import { renderDrills } from './renderers/drills.js';
import { renderTeam } from './renderers/team.js';
import { renderProfile } from './renderers/profile.js';
import { renderSettings } from './renderers/settings.js';
import { renderPrivacy, renderTerms } from './renderers/legal.js';
import { avatar } from './ui.js';
import { applyTheme } from './theme.js';
import { bindEvents } from './events.js';
import { displayName, esc } from './utils.js';

const app = document.querySelector('#app');
const nav = document.querySelector('#main-nav');
const account = document.querySelector('#account');
const toast = document.querySelector('#toast');

const routes = { home: renderHome, about: renderAbout, auth: renderAuth, training: renderTraining, plan: renderPlan, drills: renderDrills, team: renderTeam, profile: renderProfile, settings: renderSettings, privacy: renderPrivacy, terms: renderTerms };
/** Addresses from before the site became a companion to the app. */
const moved = { tracker: 'training', insights: 'training', opto: 'training', planner: 'plan', development: 'drills' };
/** Pages that redraw themselves when the app saves something new. */
const live = new Set(['training', 'plan', 'team']);

let currentRoute = null, cleanup = null, shownHtml = '', toastTimer;

export function getRoute() {
  const name = location.hash.replace('#/', '').split('?')[0] || 'home';
  return moved[name] || name;
}

export function navigate(path) {
  location.hash = `/${path}`;
}

function renderNotFound() {
  return layout('This page doesn’t exist', '', '<p><a class="button button--primary" href="#/">Go to Home</a></p>');
}

function show(name) {
  cleanup?.();
  shownHtml = (routes[name] || renderNotFound)();
  app.innerHTML = shownHtml;
  cleanup = bindEvents(name);
}

export function route() {
  const name = getRoute();
  const changed = currentRoute !== name;
  currentRoute = name;
  document.body.dataset.route = name;
  applyTheme();
  updateNavigation(name);
  show(name);
  if (changed) {
    app.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

/** Redraws a live page only when its content changed, and never under someone who is using it. */
export function refreshPage() {
  if (!live.has(currentRoute) || document.querySelector('dialog[open]')) return;
  if (app.contains(document.activeElement) && document.activeElement.matches('input, select, textarea')) return;
  if ([...app.querySelectorAll('form input')].some(input => input.value !== input.defaultValue)) return;
  if (routes[currentRoute]() === shownHtml) return;
  const open = [...app.querySelectorAll('details[open]')].map(details => details.id);
  const focused = document.activeElement?.id;
  show(currentRoute);
  for (const id of open) document.getElementById(id)?.setAttribute('open', '');
  if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
}

function updateNavigation(active) {
  const state = getState();
  const link = ([name, label]) => `<a href="#/${name}"${active === name ? ' aria-current="page"' : ''}>${label}</a>`;
  const signedIn = [['training', 'Training'], ['plan', 'Plan'], ['drills', 'Drills'], ['team', 'Team']];
  nav.innerHTML = (state.user ? signedIn : [['drills', 'Drills'], ['about', 'About'], ['auth', 'Sign in']]).map(link).join('');
  if (nav.matches(':popover-open')) nav.hidePopover();
  const name = displayName(state);
  account.innerHTML = state.user
    ? `<button class="account-button" type="button" popovertarget="account-menu" aria-label="Your account">${avatar(name, { src: state.profile?.photo })}</button>
      <div class="menu" id="account-menu" popover><strong>${esc(name)}</strong>${[['profile', 'Profile'], ['settings', 'Settings']].map(link).join('')}<button id="nav-logout" type="button">Sign out</button></div>`
    : '<a class="button button--primary button--sm" href="#/auth?role=player">Create account</a>';
}

nav.addEventListener('click', event => { if (event.target.closest('a') && nav.matches(':popover-open')) nav.hidePopover(); });
account.addEventListener('click', async event => {
  if (event.target.closest('.menu a')) document.getElementById('account-menu').hidePopover();
  if (event.target.id !== 'nav-logout') return;
  event.target.disabled = true;
  const { logout } = await import('./auth0.js');
  await logout();
  if (getRoute() === 'home') route(); else navigate('');
});

export function showToast(message) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3600);
}

const scenes = {
  training: ['training-rhythm', 1200, 1800], profile: ['training-rhythm', 1200, 1800], settings: ['training-rhythm', 1200, 1800],
  plan: ['team-huddle', 1200, 1800], team: ['team-huddle', 1200, 1800],
  drills: ['development-kyle', 1296, 1616], about: ['team-spirit', 1296, 1944],
};

export function photo(name, width, height, { alt = '', sizes = '100vw', small = 640, eager = false } = {}) {
  return `<img src="assets/${name}.webp" srcset="assets/${name}-${small}.webp ${small}w, assets/${name}.webp ${width}w" sizes="${sizes}" width="${width}" height="${height}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

/** Every inside page: one photo behind a large title, like the app. */
export function layout(title, lede, content, action = '') {
  const scene = scenes[getRoute()];
  return `${scene ? `<div class="scene scene--${scene[0]}" aria-hidden="true">${photo(...scene, { eager: true })}</div>` : ''}
    <div class="page">
      <header class="page-head"><div><h1>${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div>${action}</header>
      ${content}
    </div>`;
}

export function signInPrompt(title, detail) {
  return `<section class="prompt"><h2>${title}</h2><p>${detail}</p><p class="actions"><a class="button button--primary" href="#/auth">Sign in</a><a class="button button--soft" href="#/auth?role=player">Create account</a></p></section>`;
}

/** Shown in place of account data that hasn't arrived. Returns '' once there is something to draw. */
export function loadingNotice() {
  const { loadStatus } = getState();
  if (loadStatus === 'ready') return '';
  return `<p class="notice" role="status">${loadStatus === 'error' ? 'Couldn’t get the latest from your account. This page keeps trying.' : 'Loading your training…'}</p>`;
}


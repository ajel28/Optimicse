import { getState, setState } from "./state.js";
import { renderHome } from "./renderers/home.js";
import { renderAuth } from "./renderers/auth.js";
import { renderTracker } from "./renderers/tracker.js";
import { renderDevelopment } from "./renderers/development.js";
import { renderPlanner } from "./renderers/planner.js";
import { renderInsights } from "./renderers/insights.js";
import { renderProfile } from "./renderers/profile.js";
import { renderTeam } from "./renderers/team.js";
import { renderAbout } from "./renderers/about.js";
import { bindEvents } from "./events.js";
import { button, esc, playerHandle } from "./utils.js";

const app = document.querySelector("#app");
const nav = document.querySelector("#main-nav");
const toast = document.querySelector("#toast");

const routes = {
  home: renderHome,
  auth: renderAuth,
  tracker: renderTracker,
  development: renderDevelopment,
  planner: renderPlanner,
  insights: renderInsights,
  profile: renderProfile,
  team: renderTeam,
  about: renderAbout,
};

let currentRoute = null;
let currentCleanup = null;

export function getRoute() {
  return location.hash.replace("#/", "").split("?")[0] || "home";
}

export function navigate(path) {
  location.hash = `/${path}`;
}

function renderNotFound() {
  return `<div class="page">
    <div class="page-heading">
      <div>
        <span class="eyebrow">404 / Not found</span>
        <h1>That page doesn't exist.</h1>
      </div>
    </div>
    <section class="panel">
      <p>The route <code>${esc(getRoute())}</code> isn't part of the app.</p>
      ${button("Back home", "")}
    </section>
  </div>`;
}

export function route() {
  const routeName = getRoute();
  const renderer = routes[routeName] || renderNotFound;

  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }

  currentRoute = routeName;
  updateNavigation(routeName);

  const html = renderer();
  app.innerHTML = html;

  currentCleanup = bindEvents(routeName);

  app.focus();
  app.scrollTop = 0;
}

function updateNavigation(activeRoute) {
  const state = getState();
  let authLink = nav.querySelector("[data-route='auth']");
  const avatarWrap = nav.querySelector(".nav-avatar-wrap");

  // If logged out but avatar is still in DOM, restore the auth link
  if (!state.user && avatarWrap) {
    avatarWrap.remove();
    // Insert a fresh auth link
    const insertTarget = nav.querySelector(".menu-button") || nav.lastElementChild;
    const newLink = document.createElement("a");
    newLink.href = "#/auth";
    newLink.dataset.route = "auth";
    newLink.className = "nav-account";
    newLink.textContent = "Log in / Sign up";
    nav.insertBefore(newLink, insertTarget);
    authLink = newLink;
  }

  nav.querySelectorAll("[data-route]").forEach((link) => {
    link.classList.toggle("is-active", link.dataset.route === activeRoute);
    // Coach-only nav items are hidden from players and guests
    if (link.hasAttribute("data-coach-only")) {
      const isCoach = state.user?.role === "coach";
      link.classList.toggle("u-hidden", !isCoach);
    }
    // Player-only nav items (Tracker) are hidden from coaches
    if (link.hasAttribute("data-player-only")) {
      const isPlayer = state.user?.role === "player";
      link.classList.toggle("u-hidden", !isPlayer);
    }
  });

  if (authLink && state.user && !avatarWrap) {
    const p = state.profile || {};
    const initial = (p.firstName || state.user.name || state.user.email || "?").charAt(0).toUpperCase();
    const photo = p.photo || "";
    const handle = playerHandle(state);
    const primaryName = handle || p.firstName || state.user.name?.split(" ")[0] || state.user.email?.split("@")[0] || "Account";
    const realName = handle && state.user.name ? state.user.name : "";

    authLink.outerHTML = `
      <div class="nav-avatar-wrap" id="nav-avatar-wrap">
        <button class="nav-avatar" id="nav-avatar" type="button" aria-label="Account menu" aria-expanded="false">
          ${photo
            ? `<img src="${esc(photo)}" alt="${esc(primaryName)}" referrerpolicy="no-referrer">`
            : `<span>${esc(initial)}</span>`
          }
        </button>
        <div class="nav-dropdown" id="nav-dropdown" role="menu" hidden>
          <div class="nav-dropdown-header">
            <div class="nav-dropdown-id">
              <strong>${esc(primaryName)}</strong>
              ${realName ? `<span class="nav-dropdown-sub">${esc(realName)}</span>` : ""}
            </div>
            <span class="badge">${esc(state.user.role || "player")}</span>
          </div>
          <div class="nav-dropdown-divider"></div>
          <a class="nav-dropdown-item" href="#/profile" role="menuitem">Profile</a>
          <button class="nav-dropdown-item nav-dropdown-danger" id="nav-logout" type="button" role="menuitem">Log out</button>
        </div>
      </div>`;
  }
}

export function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

export function requireRole(role) {
  const state = getState();
  if (!state.user) {
    return `<div class="guard">
      <span class="eyebrow">Account required</span>
      <h2>Log in to access this.</h2>
      <p>Your workspace will be ready when you are.</p>
      ${button("Go to account", "auth")}
    </div>`;
  }
  if (state.user.role !== role) {
    return `<div class="guard">
      <span class="eyebrow">Coach access</span>
      <h2>Available to coach accounts.</h2>
      <p>The multi-week planner is designed for coaches managing a roster.</p>
      ${button("View insights", "insights", true)}
    </div>`;
  }
  return null;
}

export function layout(title, kicker, content, action = "") {
  return `<div class="page">
    <div class="page-heading">
      <div>
        <span class="eyebrow">${kicker}</span>
        <h1>${title}</h1>
      </div>
      ${action}
    </div>
    ${content}
  </div>`;
}


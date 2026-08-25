import { getState, setState } from "./state.js";
import { renderHome } from "./renderers/home.js";
import { renderAuth } from "./renderers/auth.js";
import { renderTracker } from "./renderers/tracker.js";
import { renderDevelopment } from "./renderers/development.js";
import { renderPlanner } from "./renderers/planner.js";
import { renderInsights } from "./renderers/insights.js";
import { bindEvents } from "./events.js";
import { button } from "./utils.js";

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
};

let currentRoute = null;
let currentCleanup = null;

export function getRoute() {
  return location.hash.replace("#/", "").split("?")[0] || "home";
}

export function navigate(path) {
  location.hash = `/${path}`;
}

export function route() {
  const routeName = getRoute();
  const renderer = routes[routeName] || routes.home;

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
  const authLink = nav.querySelector("[data-route='auth']");

  nav.querySelectorAll("[data-route]").forEach((link) => {
    link.classList.toggle("is-active", link.dataset.route === activeRoute);
  });

  if (authLink) {
    if (state.user) {
      authLink.textContent = state.user.name?.split(" ")[0] || "Account";
      authLink.href = "#/auth";
    } else {
      authLink.textContent = "Log in / Sign up";
      authLink.href = "#/auth";
    }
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


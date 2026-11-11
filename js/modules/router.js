import { getState, setState } from "./state.js";
import { renderHome } from "./renderers/home.js";
import { renderAuth } from "./renderers/auth.js";
import { renderTracker } from "./renderers/tracker.js";
import { renderDevelopment } from "./renderers/development.js";
import { renderPlanner } from "./renderers/planner.js";
import { renderInsights } from "./renderers/insights.js";
import { renderProfile } from "./renderers/profile.js";
import { renderTeam } from "./renderers/team.js";
import { renderOpto, bindOpto, syncOptoWidget, bindOptoSettings } from "./renderers/opto.js";
import { renderSettings } from "./renderers/settings.js";
import { icon } from "./ui.js";
import { currentMode, toggle as toggleTheme } from "./theme.js";
import { renderStyleguide, bindStyleguide } from "./renderers/styleguide.js";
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
  styleguide: renderStyleguide,
  settings: renderSettings,
  opto: renderOpto,
};

let currentRoute = null;
let currentCleanup = null;
let toastTimer;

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
  import("./live.js").then(({startLiveUpdates})=>startLiveUpdates());
  const renderer = routes[routeName] || renderNotFound;

  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }

  document.body.dataset.route = routeName;
  const pageChanged = currentRoute !== routeName;
  currentRoute = routeName;
  updateNavigation(routeName);

  const html = renderer();
  app.classList.toggle("is-entering",pageChanged);
  app.innerHTML = html;

  const cleanupEvents = bindEvents(routeName);
  const cleanupGuide = routeName === "styleguide" ? bindStyleguide() : null;
  const cleanupOpto=routeName==="opto"?bindOpto():routeName==="settings"?bindOptoSettings():null;
  syncOptoWidget();
  currentCleanup = () => { cleanupEvents?.(); cleanupGuide?.(); cleanupOpto?.(); };

  if(pageChanged){
    app.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:"instant"});
  }
  if(routeName==='settings')document.querySelectorAll('input[name="Appearance"]').forEach(input=>input.addEventListener('change',()=>{if(input.value!==currentMode())toggleTheme();}));
  document.querySelectorAll('[data-validate]').forEach(input=>input.addEventListener('blur',async()=>{const {validateField}=await import('./validation.js');validateField(input,input.dataset.validate.split(','));}));
  const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-revealed');observer.unobserve(entry.target);}}),{threshold:.12}):null;
  document.querySelectorAll('.reveal').forEach(element=>observer?observer.observe(element):element.classList.add('is-revealed'));
  const oldCleanup=currentCleanup;currentCleanup=()=>{oldCleanup?.();observer?.disconnect();};
}

function updateNavigation(activeRoute) {
  const state=getState();
  const links=[['home','Home','home'],[state.user?.role==='coach'?'team':'tracker',state.user?.role==='coach'?'Team':'Tracker',state.user?.role==='coach'?'users':'activity'],['development','Develop','book'],...(state.user?.role==='coach'?[['planner','Planner','calendar']]:[]),['opto','Opto','activity'],['about','Our team','users']];
  const linkHtml=([name,label,mark],bottom=false)=>`<a href="#/${name==='home'?'':name}" data-route="${name}" class="${activeRoute===name?'is-active':''}" ${activeRoute===name?'aria-current="page"':''}>${icon(mark)}<span>${label}</span></a>`;
  const initial=(state.profile?.firstName||state.user?.name||state.user?.email||'?').charAt(0).toUpperCase();
  const account=state.user?`<div class="nav-avatar-wrap" id="nav-avatar-wrap"><button class="nav-avatar" id="nav-avatar" type="button" aria-label="Account menu" aria-expanded="false" aria-controls="nav-dropdown"><span>${esc(initial)}</span></button><div class="nav-dropdown" id="nav-dropdown" hidden><div class="nav-dropdown-header"><strong>${esc(playerHandle(state)||state.profile?.firstName||state.user.name||'Your account')}</strong></div><a class="nav-dropdown-item" href="#/profile">${icon('user')}Profile</a><a class="nav-dropdown-item" href="#/team">${icon('users')}Team</a><a class="nav-dropdown-item" href="#/insights">${icon('activity')}Training history</a><a class="nav-dropdown-item" href="#/settings">${icon('settings')}Settings</a><button class="nav-dropdown-item nav-dropdown-danger" id="nav-logout" type="button">${icon('logout')}Log out</button></div></div>`:`<a href="#/auth" data-route="auth" class="nav-account ${activeRoute==='auth'?'is-active':''}">Log in / Sign up</a>`;
  nav.innerHTML=links.map(item=>linkHtml(item)).join('')+account;
  const bottom=document.getElementById('bottom-nav');if(bottom)bottom.innerHTML=links.filter(([name])=>name!=='home'&&name!=='about').slice(0,4).map(item=>linkHtml(item,true)).join('')+linkHtml([state.user?'profile':'auth',state.user?'You':'Account','user'],true);
}

export function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(() => toast.classList.remove("is-visible"), 3600);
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

const workspaceScenes = {
  development: { name: 'development-kyle', width: 1296, height: 1616 },
  tracker: { name: 'team-spirit', width: 1296, height: 1944 },
  team: { name: 'team-huddle', width: 1200, height: 1800 },
  planner: { name: 'training-rhythm', width: 1200, height: 1800 },
};

export function layout(title, kicker, content, action = "") {
  const scene=workspaceScenes[getRoute()];
  const photo=scene?`<div class="workspace-scene" aria-hidden="true"><picture><source type="image/webp" srcset="assets/${scene.name}-640.webp 640w, assets/${scene.name}.webp ${scene.width}w" sizes="(max-width: 640px) 100vw, 75vw"><img src="assets/${scene.name}.webp" alt="" width="${scene.width}" height="${scene.height}" decoding="async"></picture></div>`:'';
  return `<div class="page${scene?' photo-workspace':''}">
    ${photo}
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


import { getState, setState } from "../state.js";
import { button, esc, emptyState } from "../utils.js";
import { layout } from "../router.js";

export function renderInsights() {
  const state = getState();
  const userName = state.user
    ? state.user.name || state.user.email.split("@")[0]
    : null;

  return layout(
    "Your insights",
    state.user ? `${state.user.role} / home base` : "Performance home base",
    `<section class="insight-hero panel">
      <div>
        <span class="eyebrow">${userName ? `Welcome, ${esc(userName)}` : "A clearer picture"}</span>
        <h2>Keep the work<br><em>in view.</em></h2>
        <p>One place for your load, plan, and next area to develop.</p>
      </div>
      <div class="readiness">
        <span>READINESS</span>
        <strong>${state.sessions.length ? "82" : "&mdash;&mdash;"}<small>%</small></strong>
        <em>${state.sessions.length ? "Ready to perform" : "Log a session to begin"}</em>
      </div>
    </section>
    <div class="insight-cards">
      <article class="panel">
        <span class="eyebrow">Training load</span>
        <strong>${state.sessions.length}</strong>
        <p>sessions recorded</p>
        ${button("Log a session", "tracker", true)}
      </article>
      <article class="panel">
        <span class="eyebrow">Development</span>
        <strong>${state.drills.completed.length}</strong>
        <p>drills completed</p>
        ${button("Open lab", "development", true)}
      </article>
      <article class="panel">
        <span class="eyebrow">Next up</span>
        <strong>${state.user?.role === "coach" ? "Plan" : "Start"}</strong>
        <p>your performance journey</p>
        ${
          state.user?.role === "coach"
            ? button("Open planner", "planner", true)
            : button("Create account", "auth", true)
        }
      </article>
    </div>
    ${state.user ? `<div style="margin-top: var(--space-12); text-align: center;"><button class="button button--ghost" id="logout-button" type="button">Log out</button></div>` : ""}`
  );
}
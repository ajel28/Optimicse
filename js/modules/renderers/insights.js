import { getState, setState } from "../state.js";
import { button, esc, emptyState } from "../utils.js";
import { layout } from "../router.js";
import { computeLoad, loadTier } from "../load.js";
import { recommendNextSession } from "../nextSession.js";

function typeColor(type) {
  if (type === "recovery") return "var(--success)";
  if (type === "easy") return "#60a5fa";
  if (type === "moderate") return "var(--purple-2)";
  if (type === "hard") return "var(--error)";
  return "var(--purple-2)";
}

function typeEmoji(type) {
  if (type === "recovery") return "&#9898;";
  if (type === "easy") return "&#9899;";
  if (type === "moderate") return "&#9899;";
  if (type === "hard") return "&#9899;";
  return "&#9899;";
}

function barHeight(load, maxLoad) {
  if (!maxLoad) return "4px";
  return Math.max(4, Math.round((load / maxLoad) * 100)) + "%";
}

export function renderInsights() {
  const state = getState();
  const userName = state.user
    ? state.user.name || state.user.email.split("@")[0]
    : null;
  const sessions = state.sessions || [];
  const sport = state.selectedSport || "Soccer";
  const sportSessions = sessions.filter((s) => s.sport === sport);

  // Next session recommendation
  const rec = recommendNextSession(sportSessions);

  // Weekly load for bar chart
  const weeklyLoad = rec.weeklyLoad || [];
  const maxWeekLoad = Math.max(...weeklyLoad.map((w) => w.load), 1);

  // ACWR color
  const acwrColor =
    rec.acwr === null
      ? "var(--muted)"
      : rec.acwr > 1.5
        ? "var(--error)"
        : rec.acwr < 0.6
          ? "#60a5fa"
          : "var(--success)";

  // Readiness estimate based on ACWR and days since last
  let readiness = 85;
  if (rec.acwr !== null) {
    if (rec.acwr > 1.3) readiness -= 20;
    else if (rec.acwr > 1.0) readiness -= 5;
    else if (rec.acwr < 0.6) readiness += 5;
  }
  if (rec.daysSinceLast !== null && rec.daysSinceLast > 2) readiness += 10;
  readiness = Math.max(40, Math.min(98, readiness));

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
        <strong>${sportSessions.length ? readiness : "&mdash;&mdash;"}<small>%</small></strong>
        <em>${sportSessions.length ? "Ready to perform" : "Log a session to begin"}</em>
      </div>
    </section>

    <!-- ── Next session recommendation ────────────────────── -->
    <section class="panel next-session-panel">
      <div class="next-session-header">
        <div>
          <span class="eyebrow">Beta &middot; Next session</span>
          <h2 class="next-session-title">${esc(rec.title)}</h2>
        </div>
        <span class="next-session-type-badge" style="--badge-color: ${typeColor(rec.type)}">
          ${rec.type.toUpperCase()}
        </span>
      </div>
      <p class="next-session-reason">${esc(rec.reason)}</p>

      <div class="next-session-targets">
        <div class="next-target">
          <span class="next-target-label">Target load</span>
          <strong>${esc(rec.targetLoad)}</strong>
        </div>
        <div class="next-target">
          <span class="next-target-label">Distance</span>
          <strong>${esc(rec.targetMetrics.distance)}</strong>
        </div>
        <div class="next-target">
          <span class="next-target-label">Duration</span>
          <strong>${esc(rec.targetMetrics.duration)}</strong>
        </div>
        <div class="next-target">
          <span class="next-target-label">Sprints</span>
          <strong>${esc(rec.targetMetrics.sprints)}</strong>
        </div>
      </div>

      ${rec.drills.length ? `
      <div class="next-session-drills">
        <span class="eyebrow">Suggested drills</span>
        <div class="next-drill-list">
          ${rec.drills.map((d) => `
            <div class="next-drill-card">
              <strong>${esc(d.title)}</strong>
              <p>${esc(d.reason)}</p>
            </div>
          `).join("")}
        </div>
      </div>` : ""}

      <div class="next-session-meta">
        ${rec.acwr !== null ? `<span class="next-meta-pill">ACWR: <strong style="color: ${acwrColor}">${rec.acwr}</strong></span>` : ""}
        ${rec.daysSinceLast !== null ? `<span class="next-meta-pill">Last session: <strong>${rec.daysSinceLast}d ago</strong></span>` : ""}
        <span class="next-meta-pill">Confidence: <strong>${esc(rec.confidence)}</strong></span>
      </div>
    </section>

    <!-- ── Stats cards ────────────────────────────────────── -->
    <div class="insight-cards">
      <article class="panel">
        <span class="eyebrow">Training load</span>
        <strong>${sportSessions.length}</strong>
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
        <span class="eyebrow">Avg load</span>
        <strong>${rec.stats ? rec.stats.avgRecentLoad : "&mdash;"}</strong>
        <p>last 7 days</p>
        ${button("View tracker", "tracker", true)}
      </article>
    </div>

    <!-- ── Weekly load chart ──────────────────────────────── -->
    ${weeklyLoad.length ? `
    <section class="panel weekly-load-panel">
      <span class="eyebrow">Weekly load trend</span>
      <div class="weekly-load-chart">
        ${weeklyLoad.map((w) => `
          <div class="weekly-bar-col">
            <div class="weekly-bar-wrap">
              <div class="weekly-bar" style="height: ${barHeight(w.load, maxWeekLoad)}">
                <span class="weekly-bar-value">${w.load.toLocaleString()}</span>
              </div>
            </div>
            <span class="weekly-bar-label">${esc(w.week)}</span>
            <span class="weekly-bar-sessions">${w.sessions} sesh</span>
          </div>
        `).join("")}
      </div>
    </section>` : ""}

    ${state.user ? `<div style="margin-top: var(--space-12); text-align: center;"><button class="button button--ghost" id="logout-button" type="button">Log out</button></div>` : ""}`
  );
}

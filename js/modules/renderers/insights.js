import { getState, setState } from "../state.js";
import { button, esc, emptyState, displayName } from "../utils.js";
import { layout } from "../router.js";
import { computeLoad, loadTier } from "../load.js";
import { recommendNextSession } from "../nextSession.js";
import { getTrainingInsight } from "../ai.js";
import { parseDateLocal } from "../utils.js";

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

function weekSeries(sessions, now = new Date()) {
  const end = new Date(now);
  const day = (end.getDay() + 6) % 7; // Monday start
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() - day);

  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date(end);
    start.setDate(start.getDate() - i * 7);
    const stop = new Date(start);
    stop.setDate(stop.getDate() + 7);
    const weekSessions = sessions.filter((s) => {
      const d = parseDateLocal(s.date).getTime();
      return d >= start.getTime() && d < stop.getTime();
    });
    weeks.push({
      label: i === 0 ? "This wk" : start.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      load: Math.round(
        weekSessions.reduce((sum, s) => sum + (Number(s.load) || computeLoad(s)), 0)
      ),
      sessions: weekSessions.length,
    });
  }
  return weeks;
}

function weekPlot(weeks) {
  const W = 760;
  const H = 250;
  const PAD_L = 46;
  const PAD_R = 18;
  const PAD_T = 30;
  const PAD_B = 38;
  const iw = W - PAD_L - PAD_R;
  const ih = H - PAD_T - PAD_B;

  const maxRaw = Math.max(...weeks.map((w) => w.load), 1);
  const niceStep = maxRaw <= 2000 ? 500 : maxRaw <= 5000 ? 1000 : 2000;
  const maxY = Math.max(niceStep, Math.ceil(maxRaw / niceStep) * niceStep);
  const n = weeks.length;
  const xAt = (i) => PAD_L + (i * iw) / (n - 1);
  const yAt = (load) => PAD_T + ih - Math.max(0, Math.min(1, load / maxY)) * ih;

  const coords = weeks.map((w, i) => ({ x: xAt(i), y: yAt(w.load) }));
  const line = coords
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join("");
  const area = `${line}L${xAt(n - 1).toFixed(1)},${(PAD_T + ih).toFixed(1)}L${xAt(0).toFixed(1)},${(PAD_T + ih).toFixed(1)}Z`;

  const ticks = [0.25, 0.5, 0.75, 1].map((f) => ({
    y: PAD_T + ih - f * ih,
    v: Math.round(maxY * f),
  }));
  const avg = Math.round(weeks.reduce((a, w) => a + w.load, 0) / n);

  return `<svg class="week-plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly session load plot">
    <defs>
      <linearGradient id="weekArea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" style="stop-color: var(--purple-2); stop-opacity: 0.32"/>
        <stop offset="100%" style="stop-color: var(--purple-2); stop-opacity: 0.02"/>
      </linearGradient>
    </defs>
    ${ticks
      .map(
        (t) => `
      <line class="plot-grid" x1="${PAD_L}" y1="${t.y.toFixed(1)}" x2="${W - PAD_R}" y2="${t.y.toFixed(1)}"/>
      <text class="plot-ylabel" x="${PAD_L - 8}" y="${(t.y + 3).toFixed(1)}">${t.v.toLocaleString()}</text>`
      )
      .join("")}
    <path class="plot-area" d="${area}"/>
    ${avg
      ? `<line class="plot-avg" x1="${PAD_L}" y1="${yAt(avg).toFixed(1)}" x2="${W - PAD_R}" y2="${yAt(avg).toFixed(1)}"/>
      <text class="plot-ylabel" x="${W - PAD_R}" y="${(yAt(avg) - 6).toFixed(1)}" text-anchor="end">avg ${avg.toLocaleString()}</text>`
      : ""}
    <path class="plot-line" d="${line}"/>
    ${coords
      .map((p, i) => {
        const w = weeks[i];
        const valY = p.y - 10 < PAD_T ? p.y + 16 : p.y - 10;
        return `
      <circle class="plot-point" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4">
        <title>${esc(w.label)}: ${w.load.toLocaleString()} load across ${w.sessions} session${w.sessions === 1 ? "" : "s"}</title>
      </circle>
      <text class="plot-value" x="${p.x.toFixed(1)}" y="${valY.toFixed(1)}">${w.load.toLocaleString()}</text>
      <text class="plot-xlabel" x="${p.x.toFixed(1)}" y="${H - 12}">${esc(w.label)}</text>`;
      })
      .join("")}
  </svg>`;
}

export function renderInsights() {
  const state = getState();
  const userName = state.user ? displayName(state) : null;
  const sessions = state.sessions || [];
  const sport = state.selectedSport || "Soccer";
  const sportSessions = sessions.filter((s) => s.sport === sport);

  // Next session recommendation
  const rec = recommendNextSession(sportSessions);

  // Weekly load for bar chart
  const weeklyLoad = rec.weeklyLoad || [];
  const maxWeekLoad = Math.max(...weeklyLoad.map((w) => w.load), 1);

  // Weekly load series for the plot graph (kept separate from the bar chart)
  const plotWeeks = weekSeries(sportSessions);
  const plotTotal = plotWeeks.reduce((sum, w) => sum + w.load, 0);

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

  // Populate the AI panel once the page HTML is in the DOM.
  setTimeout(refreshAiInsights, 0);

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

    <!-- ── AI training insight ─────────────────────────────── -->
    <section class="panel ai-panel" id="ai-panel">
      <div class="ai-panel-header">
        <div>
          <span class="eyebrow">AI Training Insight</span>
          <h2 class="ai-headline">Reading your data&hellip;</h2>
        </div>
        <button class="icon-button" id="ai-regenerate" type="button" title="Regenerate insight" aria-label="Regenerate insight">&#8635;</button>
      </div>
      <div class="ai-findings">
        <p class="ai-loading">Analyzing your ${esc(sport)} session history&hellip;</p>
      </div>
      <span class="ai-source"></span>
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

    <!-- ── Weekly load plot graph ─────────────────────────── -->
    <section class="panel weekly-plot-panel">
      <div class="weekly-plot-head">
        <div>
          <span class="eyebrow">Weekly load plot</span>
          <p class="plot-foot">Total load per week across the last 8 weeks &mdash; hover a point for the session count.</p>
        </div>
      </div>
      ${plotTotal === 0
        ? `<p class="ai-loading">Log a few sessions and your weekly load will plot itself here.</p>`
        : weekPlot(plotWeeks)}
    </section>

    ${state.user ? `<div style="margin-top: var(--space-12); text-align: center;"><button class="button button--ghost" id="logout-button" type="button">Log out</button></div>` : ""}`
  );
}

export function refreshAiInsights() {
  const state = getState();
  const panel = document.getElementById("ai-panel");
  if (!panel) return;
  const sport = state.selectedSport || "Soccer";
  const sessions = (state.sessions || []).filter((s) => s.sport === sport);

  const loading = panel.querySelector(".ai-findings");
  if (loading && !panel.classList.contains("is-loaded")) {
    loading.innerHTML = `<p class="ai-loading">Analyzing your ${esc(sport)} session history&hellip;</p>`;
  }

  getTrainingInsight({ sessions, sport }).then((insight) => {
    if (!document.body.contains(panel)) return;
    panel.classList.add("is-loaded");
    const headline = panel.querySelector(".ai-headline");
    const list = panel.querySelector(".ai-findings");
    if (headline) headline.textContent = insight.headline;
    if (list) {
      list.innerHTML = insight.findings
        .map(
          (f) => `
          <article class="ai-finding">
            <span class="ai-finding-icon">${f.icon}</span>
            <div>
              <strong>${esc(f.heading)}</strong>
              <p>${esc(f.body)}</p>
            </div>
          </article>`
        )
        .join("");
    }
    const src = panel.querySelector(".ai-source");
    if (src) {
      const t = new Date(insight.generatedAt);
      src.textContent = `Generated ${insight.source === "live" ? "by the insight model" : "locally from your data"} at ${t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
    }
  }).catch(() => {
    if (!document.body.contains(panel)) return;
    const list = panel.querySelector(".ai-findings");
    if (list) list.innerHTML = `<p class="ai-loading">Could not generate an insight just now.</p>`;
  });
}

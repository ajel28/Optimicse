import { layout } from "../router.js";
import { button, esc } from "../utils.js";

/**
 * Team roster — edit names, roles, and blurbs here.
 * Each member: { name, role, blurb, hue } (hue picks the avatar gradient).
 */
const TEAM = [
  {
    name: "Amir Jeffries-El",
    role: "Founder · Lead data analyst",
    blurb:
      "Builds the product the way a striker reads a defence — looking for the gap, then attacking it.",
    hue: 268,
  },
  {
    name: "Ryan Arumemi",
    role: "Senior developer",
    blurb:
      "Architects the platform end to end, turning performance data into something fast, dependable, and honest.",
    hue: 210,
  },
  {
    name: "Erik Turdiu",
    role: "Senior developer",
    blurb:
      "Builds the systems that carry load, distance and heart-rate data reliably from the vest to the dashboard.",
    hue: 155,
  },
  {
    name: "Kyle Braithwaite",
    role: "Lead field tester",
    blurb:
      "The boots on the ground — tests every session the way real athletes run it, so the product earns its feedback.",
    hue: 330,
  },
];

const VALUES = [
  {
    n: "01",
    title: "Movement first",
    body: "Every metric exists to answer one question: what should the athlete do next?",
  },
  {
    n: "02",
    title: "Load with intent",
    body: "We design so the work is understood — no mystery volume, just clear intent.",
  },
  {
    n: "03",
    title: "Built for the bench",
    body: "A performance workspace for players and coaches, not for the person analysing them.",
  },
];

function initials(name) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function renderTeam() {
  return layout(
    "The people behind<br>the platform.",
    "About / OptimiCSe team",
    `
    <section class="team-intro panel">
      <div>
        <span class="eyebrow">Why OptimiCSe exists</span>
        <p class="team-mission">
          OptimiCSe began with a simple frustration: training data that piles up
          but never shows the next move. We built one focused workspace where
          a session earns its meaning, a week gets a purpose, and the next rep
          has a reason.
        </p>
      </div>
      <div class="team-stak">
        <div><strong>1</strong><span>simple idea</span></div>
        <div><strong>~001</strong><span>build iteration</span></div>
        <div><strong>∞</strong><span>intent</span></div>
      </div>
    </section>

    <section class="team-values">
      ${VALUES.map(
        (v) => `
        <article class="team-value">
          <span>${v.n}</span>
          <h3>${esc(v.title)}</h3>
          <p>${esc(v.body)}</p>
        </article>`
      ).join("")}
    </section>

    <section class="team-section">
      <div class="team-section-head">
        <span class="eyebrow">The roster</span>
        <h2>The OptimiCSe team</h2>
      </div>
      <div class="team-grid">
        ${TEAM.map(
          (m) => `
          <article class="team-card">
            <div class="team-avatar" style="--avatar-hue: ${m.hue}">${initials(m.name)}</div>
            <div class="team-card-body">
              <span class="team-role">${esc(m.role)}</span>
              <h3>${esc(m.name)}</h3>
              <p>${esc(m.blurb)}</p>
            </div>
          </article>`
        ).join("")}
      </div>
    </section>

    <section class="team-cta panel">
      <div>
        <span class="eyebrow">Join the bench</span>
        <h2>Train with intent.</h2>
        <p>Get started with your own performance workspace, free while in beta.</p>
      </div>
      ${button("Get started", "auth")}
    </section>`
  );
}
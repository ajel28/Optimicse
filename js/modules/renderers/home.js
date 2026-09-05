import { getState } from "../state.js";
import { button, esc, formatDate, sumBy } from "../utils.js";
import { SPORTS } from "../state.js";

export function renderHome() {
  const state = getState();
  return `<section class="home-hero">
    <div class="hero-photo"></div>
    <div class="hero-shade"></div>
    <div class="container">
      <div class="hero-copy">
        <span class="eyebrow"><b></b> Performance, made personal</span>
        <h1>Know your<br><em>next move.</em></h1>
        <p>One focused workspace for the work behind your best performances.</p>
        ${state.user ? button("Open insights", "insights") : button("Get started", "auth")}
      </div>
    </div>
    <div class="hero-foot">
      <span>OPT / 001</span>
      <span>Scroll to explore &darr;</span>
    </div>
  </section>
  <section class="home-band">
    <div class="container">
      <span class="eyebrow">The everyday advantage</span>
      <div class="home-grid">
        <h2>Train with<br><em>signal.</em></h2>
        <div>
          <p>Track the session. See the week. Give the next rep a reason.</p>
          ${button("Explore tracker", "tracker", true)}
        </div>
      </div>
    </div>
  </section>
  <section class="feature-row">
    <div class="container">
      <article class="feature">
        <span>01</span>
        <h3>Measure</h3>
        <p>Turn raw vest data into a rhythm you can understand.</p>
      </article>
      <article class="feature">
        <span>02</span>
        <h3>Plan</h3>
        <p>Give every week a clear purpose, from the sideline.</p>
      </article>
      <article class="feature">
        <span>03</span>
        <h3>Develop</h3>
        <p>Find the drills that meet the areas you want to grow.</p>
      </article>
    </div>
  </section>`;
}
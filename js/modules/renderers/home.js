import { getState } from '../state.js';
import { photo } from '../router.js';

const phone = (name, alt) => `<img class="phone" src="assets/app-${name}.webp" width="585" height="1264" alt="${alt}" loading="lazy" decoding="async">`;

export function renderHome() {
  const { user } = getState();
  const actions = user
    ? '<a class="button button--primary" href="#/training">See your training</a><a class="button button--soft" href="#/plan">See the plan</a>'
    : '<a class="button button--primary" href="#/auth?role=player">Create account</a><a class="button button--soft" href="#/auth">Sign in</a>';
  return `<div class="home">
    <section class="hero">
      <div class="hero-photo">${photo('opthome-hero', 1365, 2048, { small: 768, eager: true, sizes: '(max-width: 60rem) 100vw, 64vw', alt: 'Two soccer teammates with their arms raised under stadium lights' })}</div>
      <div class="hero-copy">
        <h1>Train with intent.</h1>
        <p class="lede">Log your work, follow your coach’s plan, and see what to do next.</p>
        <p class="actions">${actions}</p>
      </div>
    </section>

    <section class="showcase" aria-labelledby="app-title">
      <div class="showcase-intro">
        <h2 id="app-title">The training happens in the app</h2>
        <p>OptimiCSe for iPhone and Android is still being finished. You can set up your account and team here today, and the app will open with both in place.</p>
      </div>
      <ol class="phones">
        <li>${phone('home', 'The app’s Home screen, showing time left on a weekly goal and a bar for each day')}<h3>Know what’s left this week</h3><p>Your weekly goal, today’s session and the next one your coach has planned.</p></li>
        <li>${phone('training', 'The app’s Training screen, showing a month with planned and logged days marked')}<h3>Log it while it’s fresh</h3><p>Save a session in a few taps, check in on sleep and soreness, and look back day by day.</p></li>
        <li>${phone('plan', 'The app’s Plan screen, showing a four-week block colored by intensity')}<h3>Plan four weeks at once</h3><p>Coaches set light, moderate and hard days for the whole team or one player.</p></li>
      </ol>
    </section>

    <section class="split">
      <figure>${photo('team-huddle', 1200, 1800, { sizes: '(max-width: 60rem) 100vw, 45vw', alt: 'Soccer teammates gathered together on the pitch' })}</figure>
      <div>
        <h2>Look back on it here</h2>
        <dl class="pairs">
          <div><dt>Players</dt><dd>Read your history, records and weekly totals on a bigger screen, and download everything as a spreadsheet.</dd></div>
          <div><dt>Coaches</dt><dd>See the full training block and the sessions your players have shared, side by side.</dd></div>
          <div><dt>Everyone</dt><dd>Manage your profile, your photo and your team.</dd></div>
        </dl>
      </div>
    </section>

    <section class="statement">
      <div class="statement-photo" aria-hidden="true">${photo('training-rhythm', 1200, 1800, { sizes: '100vw' })}</div>
      <div>
        <h2>You choose what your coach sees</h2>
        <p>Every session starts out private. Share one and your coach can see it. The rest stay yours.</p>
        <p class="actions">${user ? '<a class="button button--primary" href="#/team">Go to your team</a>' : '<a class="button button--primary" href="#/auth?role=player">Create account</a>'}</p>
      </div>
    </section>
  </div>`;
}

import { layout } from '../router.js';

const team = [['Amir Jeffries-El', 'Founder and lead data analyst'], ['Ryan Arumemi', 'Senior developer'], ['Erik Turdiu', 'Senior developer'], ['Kyle Braithwaite', 'Lead field tester']];

export function renderAbout() {
  return layout('Built close to the field', 'OPTIMICSE keeps session notes, wearable numbers, check-ins and the coach’s plan in one place, so a week of training is easy to read.', `
    <section class="band"><h2>The team</h2>
      <ul class="people">${team.map(([name, role]) => `<li><strong>${name}</strong><span>${role}</span></li>`).join('')}</ul>
    </section>
    <section class="band"><h2>What we hold to</h2>
      <dl class="pairs">
        <div><dt>Start with the session</dt><dd>Write down what you actually did. A steady habit is worth more than a perfect log.</dd></div>
        <div><dt>Sharing is a choice</dt><dd>Training is private until a player shares it with their coach.</dd></div>
        <div><dt>Leave room to recover</dt><dd>Hard days, light days and rest all belong in the plan.</dd></div>
      </dl>
    </section>`);
}

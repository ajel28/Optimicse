import { getState } from '../state.js';
import { esc } from '../utils.js';
import { layout, loadingNotice, signInPrompt } from '../router.js';
import { isOnTeam, memberName, teamDisplayName } from '../team.js';
import { avatar } from '../ui.js';
import { SPORTS } from '../state.js';

const createForm = `<section class="band"><h2>Create your team</h2><form id="create-team-form" class="form" novalidate>
  <p>You’ll get a code to give your players.</p>
  <div class="form-field"><label class="field-label" for="team-name">Team name</label><input class="field-input" id="team-name" name="name" maxlength="80" autocomplete="organization" data-validate="required" required></div>
  <div class="form-field"><label class="field-label" for="team-sport">Sport</label><select class="field-input" id="team-sport" name="sport">${SPORTS.map(sport => `<option>${sport}</option>`).join('')}</select></div>
  <button class="button button--primary" type="submit">Create team</button><p class="form-message" id="team-form-message" role="status"></p></form></section>`;

const joinForm = `<section class="band"><h2>Join your team</h2><form id="join-team-form" class="form" novalidate>
  <p>Your coach has a six-character code. You still choose which sessions to share.</p>
  <div class="form-field"><label class="field-label" for="team-code-input">Team code</label><input class="field-input code-input" id="team-code-input" name="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" data-validate="required,joincode" required><span class="field-hint" id="team-code-hint" role="status"></span></div>
  <button class="button button--primary" type="submit">Join team</button><p class="form-message" id="team-form-message" role="status"></p></form></section>`;

function rosterHtml(roster) {
  if (!roster.length) return '<p>No players yet. Send them the join code above.</p>';
  return `<ul class="roster">${roster.map((member, index) => {
    const name = memberName(member, index);
    return `<li>${avatar(name, { src: member.photo })}<div><strong>${esc(name)}</strong><span>${esc(member.position || 'Player')}</span></div><button class="button button--plain button--sm" type="button" data-remove-player="${esc(member.sub)}" data-player-name="${esc(name)}" aria-label="Remove ${esc(name)}">Remove</button></li>`;
  }).join('')}</ul>`;
}

export function renderTeam() {
  const state = getState(), { user, team } = state;
  if (!user) return layout('Team', '', signInPrompt('Sign in to see your team', 'Coaches create a team. Players join it with a code.'));
  const coach = user.role === 'coach';
  if (!isOnTeam(state)) return layout('Team', '', loadingNotice() + (coach ? createForm : joinForm));
  return layout(esc(teamDisplayName(team)), esc(team.sport), loadingNotice() + (coach
    ? `<section class="band"><h2>Join code</h2><div><p class="join-code">${esc(team.joinCode)}</p><p class="actions"><button class="button button--primary button--sm" type="button" data-copy-code>Copy code</button><button class="button button--plain button--sm" id="team-regenerate" type="button">Get a new code</button></p></div></section>
      <section class="band"><h2>Players</h2>${rosterHtml(state.roster)}</section>`
    : `<section class="band"><h2>What your coach sees</h2><div><p>Only sessions you share. When you log one in the app, choose “Me + coach” to share it.</p></div></section>
      <section class="band"><h2>Leave this team</h2><div><p>Your coach keeps sessions you’ve already shared with this team. Nothing you log afterwards is shared with them.</p><p><button class="button button--danger" id="team-leave" type="button">Leave team</button></p></div></section>`));
}

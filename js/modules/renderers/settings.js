import { getState } from '../state.js';
import { currentMode } from '../theme.js';
import { layout } from '../router.js';
import { segmented } from '../ui.js';

export function renderSettings() {
  const { user, settings } = getState();
  return layout('Settings', '', `<form id="settings-form">
    <section class="band"><h2>Appearance</h2><div>${segmented('appearance', [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }], currentMode())}<p class="quiet">Saved on this device.</p></div></section>
    ${user?.role === 'player' ? `<section class="band"><h2>Opto</h2><div>
      <label class="switch"><input id="opto-enabled" type="checkbox" ${settings.optoEnabled !== false ? 'checked' : ''}><span>Look for patterns in my training</span></label>
      <p class="quiet" id="opto-status" role="status"></p>
      <p>Opto reads the sessions you log and points out things like a week that’s much heavier than the last. It can’t see training you didn’t log, and it isn’t medical advice. Turning it off also leaves you out of your coach’s Opto summary.</p>
    </div></section>` : ''}
    <section class="band"><h2>Sharing</h2><div><p>${user?.role === 'coach' ? 'You see a session only when a player chooses to share it with your team.' : 'Sessions are private unless you share them with your coach when you log them. If you leave a team, your coach keeps what you had already shared and sees nothing new.'}</p></div></section>
  </form>`);
}

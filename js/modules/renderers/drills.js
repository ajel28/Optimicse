import { getState } from '../state.js';
import { DRILLS } from '../drills.js';
import { layout } from '../router.js';
import { esc } from '../utils.js';

export function renderDrills() {
  const { user, drills } = getState();
  const player = user?.role === 'player';
  const status = id => [drills.saved.includes(id) && 'Saved', drills.completed.includes(id) && 'Completed'].filter(Boolean).join(', ');
  return layout('Drills', player ? 'Save drills and mark them complete in the app.' : 'Guides from publishers we trust, for skill work and strength.',
    DRILLS.map(drill => `<article class="band drill">
      <div><h2>${esc(drill.sport)}</h2>${player && status(drill.id) ? `<p class="tag">${status(drill.id)}</p>` : ''}</div>
      <div>
        <h3>${esc(drill.title)}</h3>
        <p>${esc(drill.description)}</p>
        <p class="quiet">${esc(drill.level)}, ${esc(drill.duration.toLowerCase())}. Works on ${esc(new Intl.ListFormat('en').format(drill.areas.map(area => area.toLowerCase())))}.</p>
        <p><a class="link" href="${esc(drill.source)}" target="_blank" rel="noopener">Open the guide from ${esc(drill.publisher)}</a></p>
      </div>
    </article>`).join(''));
}

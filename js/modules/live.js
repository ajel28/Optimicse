/** Keeps the page current with what the app saves. Events carry a type only, never athlete data. */
import { apiBase } from './config.js';
import { request } from './api.js';
import { loadAccount } from './account.js';
import { getState, setState } from './state.js';
import { refreshPage } from './router.js';
import { refreshCurrentTeam, fetchAssignedPlans, fetchSharedSessions, fetchTeamPlan } from './team.js';

let controller = null, reconnect = null, poll = null, currentSub = null, running = null, again = false, optoAt = 0;

/** Opto allows a limited number of reads that the app shares, and its answer changes slowly. */
async function loadOpto(user) {
  if (Date.now() - optoAt < 300000 || (user.role === 'coach' && !getState().team)) return;
  optoAt = Date.now();
  const zone = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const path = user.role === 'coach' ? `/api/opto/team?time_zone=${zone}` : `/api/opto?sport=${encodeURIComponent(getState().selectedSport)}&time_zone=${zone}`;
  const opto = await request(path).catch(() => null);
  if (getState().user?.sub === user.sub) setState({ opto: opto?.state === 'disabled' ? null : opto });
}

async function load() {
  const user = getState().user;
  if (!user?.sub) return;
  try {
    await Promise.all([loadAccount(), refreshCurrentTeam()]);
    const [plans, sharedSessions] = user.role === 'coach'
      ? await Promise.all([fetchTeamPlan().then(plan => plan ? [plan] : []), fetchSharedSessions(getState())])
      : [await fetchAssignedPlans(), []];
    if (getState().user?.sub !== user.sub) return;
    const { opto, roster } = getState();
    // Opto is read less often than the roster, so drop anyone who has left since.
    if (opto?.players) opto.players = opto.players.filter(player => roster.some(member => member.sub === player.player_sub));
    setState({ teamPlans: plans, sharedSessions, loadStatus: 'ready' });
    refreshPage();
    await loadOpto(user);
  } catch {
    if (getState().user?.sub === user.sub) setState({ loadStatus: 'error' });
  }
  refreshPage();
}

export function refresh() {
  if (running) { again = true; return running; }
  running = load().finally(() => { running = null; if (again) { again = false; refresh(); } });
  return running;
}

async function connect() {
  const { signal } = controller;
  try {
    const { getToken } = await import('./auth0.js');
    const token = await getToken();
    if (!token) return;
    const response = await fetch(`${apiBase()}/api/events`, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal });
    if (!response.ok || !response.body) return;
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const events = (buffer + value).split('\n\n');
      buffer = events.pop();
      if (events.some(event => event.startsWith('event: change'))) refresh();
    }
  } catch { /* The timed refresh below covers a proxy that buffers or drops the stream. */ }
  finally { if (!signal.aborted) reconnect = setTimeout(connect, 5000); }
}

export function startLiveUpdates() {
  const sub = getState().user?.sub;
  if (!sub || sub === currentSub) return running;
  stopLiveUpdates();
  currentSub = sub;
  optoAt = 0;
  controller = new AbortController();
  poll = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 60000);
  connect();
  return refresh();
}

export function stopLiveUpdates() {
  controller?.abort();
  clearTimeout(reconnect);
  clearInterval(poll);
  currentSub = null;
}

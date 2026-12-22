import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import { loadAccount, loadPreferences, request } from '../account-api';
import { CoachPlanEditor, PlayerPlan } from './PlanEditor';
import TeamPanel, { type TeamAction } from './TeamPanel';
import { errorText, memberName, type BlockPlan, type Member, type Role, type SharedSession, type Team } from './plan-model';
import Calendar from './Calendar';
import DayAgenda from './DayAgenda';
import { dayMarks, markFor, type Logged } from './day-marks';
import { useScene } from './Scene';
import { localDate } from '../training-api';
import { Button, Loading, Notice, Pane, Prompt } from './ui/controls';
import { thud } from './ui/Touch';

type Snapshot = { logged?: Logged[] | null; role: Role | null; team: Team | null; roster: Member[]; shared: SharedSession[] | null; plan: BlockPlan | null };
type GetCredentials = ReturnType<typeof useAuth0>['getCredentials'];

const empty: Snapshot = { role: null, team: null, roster: [], shared: null, plan: null };
const currentTeamPath = '/api/teams/current';
const teamPath = (team: Team) => '/api/teams/' + encodeURIComponent(team.id);

async function loadSnapshot(getCredentials: GetCredentials, role: Role | null): Promise<Snapshot> {
  if (!role) return empty;
  const { payload } = await request(getCredentials, currentTeamPath);
  const team: Team | null = payload.team;
  if (role === 'player') {
    const [state, assigned] = await Promise.all([loadPreferences(getCredentials), team ? request(getCredentials, '/api/plans') : null]);
    return { ...empty, role, team, logged: state.data.sessions || [], plan: assigned?.payload.plans[0] || null };
  }
  if (!team) return { ...empty, role };
  const base = teamPath(team);
  const [planResult, sharedResult] = await Promise.all([
    request(getCredentials, base + '/plan'),
    request(getCredentials, base + '/sessions').catch(() => null),
  ]);
  return { role, team, roster: payload.roster || [], plan: planResult.payload.plan, shared: sharedResult?.payload.sessions ?? null };
}

export default function PlanWorkspace() {
  const { user, isLoading, getCredentials } = useAuth0();
  if (isLoading) return <Loading />;
  if (!user) return <Prompt title="Sign in to see your plan" detail="Your coach’s training blocks and your calendar live here.">
    <Button label="Go to Home" onPress={() => router.navigate('/')} />
  </Prompt>;
  return <AccountPlan key={user.sub} getCredentials={getCredentials} />;
}

function AccountPlan({ getCredentials }: { getCredentials: GetCredentials }) {
  const { day, setDay } = useScene();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [message, setMessage] = useState('');
  const operation = useRef(false);
  const revision = useRef(0);
  const knownRole = useRef<Role | null>(null);
  const unsaved = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    let pending = false;
    async function update(initial: boolean) {
      if (pending || operation.current || unsaved.current || (!initial && knownRole.current !== 'player')) return;
      pending = true;
      const startedAt = revision.current;
      try {
        const role: Role | null = await loadAccount(getCredentials);
        const next = await loadSnapshot(getCredentials, role);
        if (!active || revision.current !== startedAt || unsaved.current) return;
        knownRole.current = role;
        setSnapshot(next);
        setNotice('');
        if (role === 'coach') setEditorVersion(value => value + 1);
      } catch {
        if (active && initial && revision.current === startedAt) setNotice('Couldn’t load your plan. Try refreshing.');
      } finally {
        pending = false;
      }
    }
    void update(true);
    const refresh = setInterval(() => { void update(false); }, 15_000);
    return () => { active = false; clearInterval(refresh); };
  }, [getCredentials]));

  function setPlanDirty(value: boolean) {
    unsaved.current = value;
    setDirty(value);
  }

  async function run<T>(action: () => Promise<T>, fallback: string): Promise<T | null> {
    if (operation.current) return null;
    operation.current = true;
    revision.current += 1;
    setBusy(true);
    setNotice('');
    setMessage('');
    try { return await action(); }
    catch (error) { setNotice(errorText(error, fallback)); return null; }
    finally { operation.current = false; setBusy(false); }
  }

  async function refresh() {
    await run(async () => {
      const role: Role | null = await loadAccount(getCredentials);
      const next = await loadSnapshot(getCredentials, role);
      knownRole.current = role;
      setSnapshot(next);
      setPlanDirty(false);
      setEditorVersion(value => value + 1);
    }, 'Couldn’t refresh your plan.');
  }

  function refreshPlan() {
    if (!unsaved.current) { void refresh(); return; }
    Alert.alert('Discard unsaved changes?', 'Refreshing replaces your draft with the saved plan.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Refresh plan', style: 'destructive', onPress: () => { void refresh(); } },
    ]);
  }

  async function teamAction(action: TeamAction) {
    if (!snapshot?.role) return false;
    const role = snapshot.role;
    const team = snapshot.team;
    const updated = await run(async () => {
      if (action.type === 'create') {
        await request(getCredentials, '/api/teams', { method: 'POST', body: { name: action.name, sport: action.sport } });
      } else if (action.type === 'join') {
        await request(getCredentials, '/api/teams/join', { method: 'POST', body: { code: action.code } });
      } else if (team && action.type === 'leave') {
        await request(getCredentials, '/api/teams/leave', { method: 'POST', body: { teamId: team.id } });
      } else if (team && action.type === 'regenerate') {
        const { payload } = await request(getCredentials, teamPath(team) + '/code', { method: 'PUT' });
        setSnapshot(current => current?.team ? { ...current, team: { ...current.team, joinCode: payload.joinCode } } : current);
        return true;
      } else if (team && action.type === 'remove') {
        await request(getCredentials, teamPath(team) + '/players/' + encodeURIComponent(action.sub), { method: 'DELETE' });
      }
      const next = await loadSnapshot(getCredentials, role);
      setSnapshot(next);
      setEditorVersion(value => value + 1);
      return true;
    }, 'Couldn’t update your team. Refresh to check its current status.');
    return updated === true;
  }

  async function save(plan: BlockPlan, baseline?: string) {
    if (!snapshot?.team || snapshot.role !== 'coach') return null;
    const path = teamPath(snapshot.team) + '/plan';
    return run(async () => {
      const { payload: latest } = await request(getCredentials, path);
      if (latest.plan?.updatedAt !== baseline) {
        setNotice('Someone updated the saved plan. Refresh before making more edits.');
        return null;
      }
      const { payload } = await request(getCredentials, path, { method: 'PUT', body: { plan } });
      setSnapshot(current => current ? { ...current, plan: payload.plan } : current);
      thud();
      setMessage('Training block saved.');
      return payload.plan as BlockPlan;
    }, 'Couldn’t save your plan. Your changes are still here.');
  }

  const coach = snapshot?.role === 'coach';
  const logged = !snapshot?.team && coach ? undefined : coach ? snapshot?.shared : snapshot?.logged;
  const marks = useMemo(() => dayMarks(snapshot?.plan, logged ?? []), [logged, snapshot?.plan]);
  if (!snapshot && !notice) return <Loading label="Loading plan" />;

  const whoFor = (sub: string | undefined) => {
    if (!coach) return sub ? 'you' : 'the team';
    const index = snapshot?.roster.findIndex(member => member.sub === sub) ?? -1;
    return !sub ? 'the whole team' : index < 0 ? 'one player' : memberName(snapshot!.roster[index], index);
  };
  const sessions = markFor(marks, day).sessions;
  const calendar = <Pane style={{ gap: 6 }}>
    <Calendar day={day} onChange={setDay} marks={marks} startOpen={!coach} />
    <DayAgenda day={day} marks={marks} whoFor={whoFor} empty={day >= localDate() ? 'Nothing planned.' : 'Nothing planned or logged.'}>
      {sessions > 0 && <Notice tone="quiet">{sessions} {sessions === 1 ? 'session' : 'sessions'} {coach ? 'shared' : 'logged'}</Notice>}
    </DayAgenda>
    {snapshot && logged === null && <Notice>Logged sessions didn’t load. Refresh to try again.</Notice>}
  </Pane>;
  return <>
    {!busy && notice ? <Notice>{notice}</Notice> : null}
    {!busy && message ? <Notice tone="quiet">{message}</Notice> : null}
    {snapshot && !snapshot.role && <Prompt title="Choose your role first" detail="Finish setup on Home to start using plans.">
      <Button label="Go to Home" onPress={() => router.navigate('/')} />
    </Prompt>}
    {snapshot?.role && <>
      {snapshot.team && coach && <CoachPlanEditor key={snapshot.team.id + ':' + editorVersion} initialPlan={snapshot.plan} roster={snapshot.roster}
        shared={snapshot.shared} disabled={busy} onDirty={setPlanDirty} onSave={save} />}
      {(!coach || snapshot.team) && calendar}
      {snapshot.team && !coach && <PlayerPlan key={snapshot.team.id} plan={snapshot.plan} day={day} onDay={setDay} />}
      <TeamPanel role={snapshot.role} team={snapshot.team} roster={snapshot.roster} shared={snapshot.shared}
        disabled={busy} planDirty={dirty} onAction={teamAction} />
    </>}
    <View><Button kind="plain" icon="refresh" label={busy ? 'Updating…' : 'Refresh plan'} disabled={busy} onPress={refreshPlan} /></View>
  </>;
}

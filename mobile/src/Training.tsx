import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import Animated, { FadeIn } from 'react-native-reanimated';
import { loadAccount, loadPreferences, loadWeeklyPlan } from '../account-api';
import { loadSharedTraining, localDate, metrics, type CheckIn as Wellness, type TrainingSession } from '../training-api';
import Calendar from './Calendar';
import CheckIn from './CheckIn';
import { shortDate } from './dates';
import DayAgenda from './DayAgenda';
import { dayMarks } from './day-marks';
import LogSession from './LogSession';
import PersonalBests from './PersonalBests';
import ProgressReport from './ProgressReport';
import type { BlockPlan } from './plan-model';
import { useScene } from './Scene';
import useLiveUpdates from './useLiveUpdates';
import { colors, type } from './theme';
import { Button, Choices, Loading, Pane, Prompt, ui } from './ui/controls';
import Icon from './ui/Icon';
import Touch from './ui/Touch';

type Member = { sub: string; username?: string; firstName?: string; lastName?: string };
type Team = { id: string; name: string };
type Data = {shareNewSession: boolean; role: 'coach' | 'player' | null; sport: string; goal: number; sessions: TrainingSession[]; team?: Team; roster: Member[]; wellness: Wellness | null; plan: BlockPlan | null};

const goHome = <Button label="Go to Home" onPress={() => router.navigate('/')} />;

export default function Training() {
  const { user, isLoading } = useAuth0();
  if (isLoading) return <Loading />;
  if (!user?.sub) return <Prompt title="Sign in to see your training" detail="Your sessions and calendar are saved to your account.">{goHome}</Prompt>;
  return <AccountTraining key={user.sub} />;
}

function AccountTraining() {
  const { getCredentials } = useAuth0();
  const { day, setDay } = useScene();
  const [refresh,setRefresh] = useState(0);
  const [data,setData] = useState<Data | null>(null);
  const [failed,setFailed] = useState(false);
  const [limit,setLimit] = useState(12);
  const [editor,setEditor] = useState<{open: boolean; key: number; original: TrainingSession | null}>({open:false, key:0, original:null});
  const [checking,setChecking] = useState({open:false, key:0});
  // A form keeps the records it opened with, so refreshing waits until it closes.
  const editing = editor.open || checking.open;
  const liveVersion = useLiveUpdates(!editing);
  const [stale,setStale] = useState(false);
  const [expanded,setExpanded] = useState<string | null>(null);
  const [filter,setFilter] = useState('All');
  useFocusEffect(useCallback(() => {
    if (editing) return;
    let active = true;
    setFailed(false);
    async function load() {
      const [role, {data: state}, plan] = await Promise.all([
        loadAccount(getCredentials), loadPreferences(getCredentials), loadWeeklyPlan(getCredentials).catch(() => null),
      ]);
      const team: Team | undefined = state.team || undefined;
      const sessions: TrainingSession[] = role === 'coach' ? (team ? await loadSharedTraining(getCredentials,team.id) : []) : state.sessions || [];
      if (!active) return;
      setStale(false);
      setFilter(current => sessions.some(entry => entry.sport === current) ? current : 'All');
      setData({role, shareNewSession: !!team && state.defaultVisibility === 'shared' && state.settings?.sharingTeamId === team.id, sport: state.selectedSport, goal: state.trainingGoalMinutes ?? 0, team, plan, roster: state.roster || [],
        sessions: sessions.slice().sort((a,b) => b.date.localeCompare(a.date)),
        wellness: (state.wellness || []).find((w: Wellness) => w.date === localDate()) || null});
    }
    load().catch(() => { if (active) {setFailed(true); setData(null);} });
    return () => {active=false;};
  // Saving or cancelling the editor requests a fresh server snapshot while this tab stays focused.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getCredentials, refresh, liveVersion, editing]));
  const marks = useMemo(() => dayMarks(data?.plan, data?.sessions || []), [data]);
  const reload = () => setRefresh(n => n + 1);
  function close() {setStale(true); setEditor(value => ({...value, open:false})); setChecking(value => ({...value, open:false})); reload();}
  if (failed) return <Prompt title="Your training didn’t load" detail="Check your connection, then try again."><Button label="Try again" onPress={reload} /></Prompt>;
  if (!data) return <Loading label="Loading training" />;
  if (!data.role || !data.sport) return <Prompt title="Finish setting up your account" detail="Choose your role and sport on Home to start logging.">{goHome}</Prompt>;

  const coach = data.role === 'coach';
  const today = localDate();
  const edit = (original: TrainingSession | null) => setEditor(value => ({open:true, key:value.key+1, original}));
  const row = (session: TrainingSession, dated: boolean) => {
    const key = session.id + ':' + (session.playerSub || '');
    const member = data.roster.find(m => m.sub === session.playerSub);
    const athlete = member && ([member.firstName,member.lastName].filter(Boolean).join(' ') || member.username);
    // The day view and the history can show the same session, so each keeps its own open row.
    const rowKey = (dated ? 'history:' : 'day:') + key;
    return <SessionRow key={rowKey} session={session} dated={dated} athlete={coach ? athlete || 'Team player' : undefined}
      open={expanded === rowKey} onToggle={() => setExpanded(expanded === rowKey ? null : rowKey)} onEdit={coach ? undefined : () => edit(session)} editDisabled={stale} />;
  };
  const scoped = filter === 'All' ? data.sessions : data.sessions.filter(s => s.sport === filter);
  const filters = ['All', ...new Set(data.sessions.map(s => s.sport))];
  return <>
    {!coach && <View style={ui.row}>
      <Button grow icon="plus" label="Log session" onPress={() => edit(null)} />
      <Button grow kind="soft" icon={data.wellness ? 'check' : 'heart'} label={data.wellness ? 'Checked in' : 'Check in'}
        disabled={stale} accessibilityLabel={data.wellness ? 'Update today’s check-in' : 'Check in today'}
        onPress={() => setChecking(value => ({open:true, key:value.key+1}))} />
    </View>}
    <Pane style={{gap: 6}}>
      <Calendar day={day} onChange={setDay} marks={marks} />
      <DayAgenda day={day} marks={marks} empty={coach ? 'No shared sessions.' : day > today ? 'Nothing planned yet.' : 'Nothing logged.'}>
        <View>{data.sessions.filter(s => s.date.slice(0,10) === day).map(session => row(session, false))}</View>
      </DayAgenda>
    </Pane>
    {!coach && data.wellness && <View style={{gap: 12}}>
      <Text accessibilityRole="header" style={type.heading}>Today’s check-in</Text>
      <View style={train.scores}>{([['Sleep', data.wellness.sleep, 5], ['Energy', data.wellness.energy, 10], ['Readiness', data.wellness.readiness, 10]] as const).map(([label,value,max]) =>
        <View key={label} style={{flex: 1}}><Text style={type.title}>{value}<Text style={type.small}> / {max}</Text></Text><Text style={type.small}>{label}</Text></View>)}</View>
    </View>}
    {!coach && data.sessions.length > 0 && <View style={{gap: 12}}>
      <PersonalBests sessions={data.sessions} sport={filter === 'All' ? data.sport : filter} onDay={setDay} />
      <ProgressReport sessions={data.sessions} goal={data.goal} />
    </View>}
    <View style={{gap: 12}}>
      <Text accessibilityRole="header" style={type.title}>{coach ? 'Shared by your team' : 'All sessions'}</Text>
      {filters.length > 2 && <Choices options={filters} value={filter} onChange={value => {setFilter(value); setLimit(12);}} />}
      {!scoped.length && <Text style={type.body}>{coach ? 'Sessions appear here when players share them with you.' : 'Log your first session and it will show up here and on the calendar.'}</Text>}
      <View>{scoped.slice(0,limit).map(session => row(session, true))}</View>
      {scoped.length > limit && <Button kind="soft" label="Show more" onPress={() => setLimit(n => n + 12)} />}
    </View>
    {!coach && <>
      <LogSession key={'log' + editor.key} open={editor.open} shareNewSession={data.shareNewSession} original={editor.original} team={data.team} sport={data.sport}
        date={day <= today ? day : today} onSaved={close} onCancel={close} />
      <CheckIn key={'check' + checking.key} open={checking.open} original={data.wellness} close={close} />
    </>}
  </>;
}

function SessionRow({session, dated, athlete, open, onToggle, onEdit, editDisabled}: {
  session: TrainingSession; dated: boolean; athlete?: string; open: boolean; onToggle: () => void; onEdit?: () => void; editDisabled: boolean;
}) {
  const recorded = metrics.filter(m => session[m.key]);
  return <View style={train.session}>
    <Touch accessibilityState={{expanded: open}} onPress={onToggle} style={train.sessionTop}>
      <View style={{flex: 1}}>
        <Text style={type.strong}>{athlete || session.sport}</Text>
        <Text style={type.small}>{[dated && shortDate(session.date), athlete && session.sport, !athlete && session.visibility === 'shared' && (dated ? 'shared with coach' : 'Shared with coach')].filter(Boolean).join(', ') || 'Private'}</Text>
      </View>
      <Text style={type.heading}>{session.duration} min</Text>
      <View style={open && {transform: [{rotate: '180deg'}]}}><Icon name="down" size={18} color={colors.faint} /></View>
    </Touch>
    {open && <Animated.View entering={FadeIn.duration(200)} style={train.details}>
      {recorded.map(m => <View key={m.key} style={ui.between}><Text style={[type.body, {flexShrink: 1}]}>{m.label}</Text><Text style={type.strong}>{session[m.key]}</Text></View>)}
      {session.notes ? <Text style={type.body}>{session.notes}</Text> : null}
      {!recorded.length && !session.notes && <Text style={type.body}>No other details were recorded.</Text>}
      {onEdit && <Button kind="plain" label="Edit session" disabled={editDisabled} onPress={onEdit} />}
    </Animated.View>}
  </View>;
}

const train = StyleSheet.create({
  scores: { flexDirection: 'row', gap: 12 },
  session: { borderTopWidth: 1, borderColor: colors.glassEdge },
  sessionTop: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12 },
  details: { gap: 8, paddingBottom: 14 },
});

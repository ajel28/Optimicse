import useLiveUpdates from './useLiveUpdates';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import { colors, styles } from '../App';
import { loadAccount, loadPreferences } from '../account-api';
import { loadSharedTraining, localDate, metrics, type CheckIn as Wellness, type TrainingSession } from '../training-api';
import LogSession from './LogSession';
import CheckIn from './CheckIn';

type Member = { sub: string; username?: string; firstName?: string; lastName?: string };
type Team = { id: string; name: string; roster?: Member[] };
type Data = {shareNewSession: boolean; role: 'coach' | 'player' | null; sport: string; sessions: TrainingSession[]; team?: Team; wellness: Wellness | null; goal?: number};
type Panel = { type: 'history' } | { type: 'editor'; original: TrainingSession | null } | {type:'checkin'};

function dateLabel(date: string) {
  return new Date(date.slice(0,10) + 'T12:00:00').toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric', year:'numeric'});
}

export default function Training() {
  const { user, isLoading } = useAuth0();
  if (isLoading) return <ActivityIndicator color={colors.primary} />;
  if (!user?.sub) return <View style={styles.statusCard}><Text style={styles.description}>Sign in to view training.</Text><Link href="/" style={styles.retryLabel}>Go to Home</Link></View>;
  return <AccountTraining key={user.sub} />;
}

function AccountTraining() {
  const { getCredentials } = useAuth0();
  const [refresh,setRefresh] = useState(0);
  const [data,setData] = useState<Data | null>(null);
  const [failed,setFailed] = useState(false);
  const [limit,setLimit] = useState(12);
  const [panel,setPanel] = useState<Panel>({type:'history'});
  const liveVersion = useLiveUpdates(panel.type === 'history');
  const [expanded,setExpanded] = useState<string | null>(null);
  const [filter,setFilter] = useState('All');
  useFocusEffect(useCallback(() => {
    if (panel.type !== 'history') return;
    let active = true;
    setFailed(false);
    async function load() {
      const [role, {data: state}] = await Promise.all([loadAccount(getCredentials), loadPreferences(getCredentials)]);
      const team: Team | undefined = state.team || undefined;
      const sessions: TrainingSession[] = role === 'coach' ? (team ? await loadSharedTraining(getCredentials,team.id) : []) : state.sessions || [];
      if (!active) return;
      setFilter(current => sessions.some(entry => entry.sport === current) ? current : 'All');
      setData({role, shareNewSession: !!team && state.defaultVisibility === 'shared' && state.settings?.sharingTeamId === team.id, sport: state.selectedSport, goal: state.trainingGoalMinutes, team,
        sessions: sessions.slice().sort((a,b) => b.date.localeCompare(a.date)),
        wellness: (state.wellness || []).find((w: Wellness) => w.date === localDate()) || null});
    }
    load().catch(() => { if (active) {setFailed(true); setData(null);} });
    return () => {active=false;};
  // Saving or cancelling the editor requests a fresh server snapshot while this tab stays focused.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getCredentials, refresh, liveVersion, panel.type]));
  function close() {setData(null); setPanel({type:'history'}); setRefresh(n=>n+1);}
  if (failed) return <View style={styles.statusCard}><Text style={styles.description}>Couldn’t load training.</Text>
    <Pressable accessibilityRole="button" onPress={close} style={styles.retry}><Text style={styles.retryLabel}>Try again</Text></Pressable></View>;
  if (!data) return <ActivityIndicator color={colors.primary} />;
  if (!data.role || !data.sport) return <View style={styles.statusCard}><Text style={styles.description}>Finish setting up your account to use Training.</Text><Link href="/" style={styles.retryLabel}>Go to Home</Link></View>;
  const coach = data.role === 'coach';
  if (!coach && panel.type === 'editor') return <LogSession key={data.team?.id || 'teamless'} shareNewSession={data.shareNewSession} original={panel.original} team={data.team}
    sport={data.sport} onSaved={close} onCancel={close}/>;
  if (!coach && panel.type === 'checkin') return <CheckIn original={data.wellness} close={close}/>;
  const scoped = filter === 'All' ? data.sessions : data.sessions.filter(s => s.sport === filter);
  const filters = ['All', ...new Set(data.sessions.map(s=>s.sport))];
  const monday = new Date(localDate() + 'T00:00:00');
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const end = new Date(monday); end.setDate(end.getDate() + 7);
  const weeklyMinutes = data.sessions.reduce((sum, entry) => {
    const stamp = new Date(entry.date+'T12:00:00');
    return sum + (stamp >= monday && stamp < end ? entry.duration : 0);
  },0);
  return <>
    {!coach && <View style={styles.statusCard}>
      <Text accessibilityRole="header" style={styles.featureTitle}>This week</Text>
      <Text style={styles.description}>{weeklyMinutes} min logged{data.goal ? ' · ' + data.goal + ' min goal' : ''}</Text>
      <Pressable accessibilityRole="button" style={styles.accountButton} onPress={() => setPanel({type:'editor', original:null})}>
        <Text style={styles.accountButtonLabel}>Log a session</Text></Pressable>
      {data.wellness && <Text style={styles.description}>Sleep {data.wellness.sleep}/5 · Energy {data.wellness.energy}/10 · Readiness {data.wellness.readiness}/10</Text>}
      <Pressable accessibilityRole="button" onPress={() => setPanel({type:'checkin'})} style={styles.retry}>
        <Text style={styles.retryLabel}>{data.wellness ? 'Update today’s check-in' : 'Check in today'}</Text></Pressable>
    </View>}
    <View style={styles.statusCard}>
      <Text accessibilityRole="header" style={styles.featureTitle}>{coach ? 'Shared team sessions' : 'Session history'}</Text>
      {coach && data.team && <Text style={styles.description}>{data.team.name}</Text>}
      {filters.length > 2 && <View style={styles.choiceRow}>{filters.map(f =>
        <Pressable key={f} accessibilityRole="radio" accessibilityState={{checked:f===filter}} style={[styles.choice,f===filter && styles.selectedChoice]}
          onPress={()=>{setFilter(f);setLimit(12);}}><Text style={styles.choiceText}>{f}</Text></Pressable>)}</View>}
      {scoped.slice(0,limit).map(session => {
        const key = session.id + ':' + (session.playerSub || '');
        const member = data.team?.roster?.find(m=>m.sub===session.playerSub);
        const athlete = member && ([member.firstName,member.lastName].filter(Boolean).join(' ') || member.username);
        const detail = expanded === key;
        return <View key={key} style={styles.feature}>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:detail}} onPress={() => setExpanded(detail ? null : key)}>
            <Text style={styles.featureTitle}>{session.sport} · {session.duration} min</Text>
            <Text style={styles.description}>{dateLabel(session.date)} · {coach ? athlete || 'Team player' : session.visibility === 'shared' ? 'Shared' : 'Private'}</Text>
            <Text style={styles.retryLabel}>{detail ? 'Hide details' : 'View details'}</Text>
          </Pressable>
          {detail && <>
            {metrics.filter(m=>session[m.key]).map(m=><Text key={m.key} style={styles.description}>{m.label}: {session[m.key]}</Text>)}
            {session.notes ? <Text style={styles.description}>{session.notes}</Text> : null}
            {!coach && <Pressable accessibilityRole="button" style={styles.retry} onPress={() => setPanel({type:'editor',original:session})}><Text style={styles.retryLabel}>Edit session</Text></Pressable>}
          </>}
        </View>;
      })}
      {!scoped.length && <Text style={styles.description}>{coach ? 'No shared sessions yet.' : 'No sessions logged yet.'}</Text>}
      {scoped.length > limit && <Pressable accessibilityRole="button" style={styles.retry} onPress={()=>setLimit(n=>n+12)}><Text style={styles.retryLabel}>Show more</Text></Pressable>}
    </View>
  </>;
}

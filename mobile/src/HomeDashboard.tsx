import useLiveUpdates from './useLiveUpdates';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { loadPreferences, loadTeam } from '../account-api';
import type { colors as homeColors, styles as homeStyles } from '../App';
import stadium from '../assets/training-field.webp';
import WeeklyTrend from './WeeklyTrend';
import OptoPanel from './OptoPanel';

type Team = { id?: string; name: string; joinCode?: string };
type Session = { date: string; duration: number };
type HomeData = { history: Session[]; minutes: number; sessions: number; team: Team | null; sport: string; goal: number };
type Props = {
  role: 'player' | 'coach';
  initialSport: string;
  initialMinutes: number;
  initialTeam: Team | null;
  getCredentials: Parameters<typeof loadPreferences>[0];
  styles: typeof homeStyles;
  colors: typeof homeColors;
};

function dateKey(date: Date) {
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  return [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())].join('-');
}

function weeklyTraining(sessions: Session[]) {
  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - (today.getDay() + 6) % 7);
  const start = dateKey(weekStart);
  const end = dateKey(today);
  let minutes = 0;
  let count = 0;
  for (const session of sessions) {
    if (session.date < start || session.date > end) continue;
    minutes += session.duration;
    count++;
  }
  return { minutes, sessions: count };
}

export default function HomeDashboard({ role, initialSport, initialMinutes, initialTeam, getCredentials, styles, colors }: Props) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState(false);
  const liveVersion = useLiveUpdates();
  const [attempt, setAttempt] = useState(0);
  const [settledAttempt, setSettledAttempt] = useState(-1);
  const coach = role === 'coach';

  useFocusEffect(useCallback(() => {
    let active = true;

    async function refresh() {
      const [{ data: preferences }, team] = await Promise.all([
        loadPreferences(getCredentials),
        loadTeam(getCredentials),
      ]);
      if (!active) return;

      setError(false);
      setData({
        history: preferences.sessions ?? [],
        ...weeklyTraining(preferences.sessions ?? []),
        team,
        sport: preferences.selectedSport || initialSport,
        goal: preferences.trainingGoalMinutes ?? initialMinutes,
      });
    }

    void refresh()
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setSettledAttempt(attempt); });
    return () => { active = false; };
  // Re-run the focused loader when the stream invalidates this snapshot.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, getCredentials, initialMinutes, initialSport, liveVersion]));

  const team = data ? data.team : initialTeam;
  const sport = data?.sport ?? initialSport;
  const progress = data && data.goal > 0 ? Math.min(100, Math.floor(data.minutes / data.goal * 100)) : 0;

  return <>
    <ImageBackground source={stadium} imageStyle={{borderRadius:16}} style={dashboard.banner}><View style={dashboard.title}>
      <Text style={styles.eyebrow}>{coach ? 'Coach workspace' : 'Player workspace'}</Text>
      <Text accessibilityRole="header" style={styles.heading}>{coach ? 'Your team' : 'Your training'}</Text>
      <Text style={styles.description}>{team ? `${sport} · ${team.name}` : sport}</Text>
    </View></ImageBackground>

    <View style={styles.statusCard}>
      <View style={dashboard.row}>
        <Text accessibilityRole="header" style={styles.featureTitle}>{coach ? 'Team overview' : 'This week'}</Text>
        {!coach && data && data.goal > 0 && <Text style={[dashboard.percent, progress === 100 && styles.connected]}>
          {progress === 100 ? 'Goal reached' : `${progress}% of goal`}
        </Text>}
        {settledAttempt !== attempt && !error && <ActivityIndicator accessibilityLabel="Loading workspace" color={colors.primary} />}
      </View>
      {error && <View>
        <Text accessibilityLiveRegion="polite" style={styles.description}>{data ? 'Couldn’t refresh. Showing your last update.' : 'Couldn’t load your workspace.'}</Text>
        <Pressable accessibilityRole="button" onPress={() => { setError(false); setAttempt(value => value + 1); }} style={({ pressed }) => [styles.retry, pressed && dashboard.pressed]}>
          <Text style={styles.retryLabel}>Try again</Text>
        </Pressable>
      </View>}
      {coach ? <>
        <Text style={styles.description}>{team ? team.name : 'No team connected yet.'}</Text>
        {team?.joinCode && <Text selectable style={styles.description}>Join code: {team.joinCode}</Text>}
        <Link href="/plan" asChild><Pressable accessibilityRole="link" style={({ pressed }) => [styles.accountButton, dashboard.action, pressed && dashboard.pressed]}>
          <Text style={styles.accountButtonLabel}>Open weekly plan</Text>
        </Pressable></Link>
      </> : <>
        {data && <>
          <Text style={dashboard.minutes}>{data.minutes} <Text style={styles.description}>{data.goal > 0 ? `/ ${data.goal} min` : 'min logged'}</Text></Text>
          {data.goal > 0 && <View accessibilityRole="progressbar" accessibilityLabel="Weekly training goal" accessibilityValue={{ min: 0, max: 100, now: progress }} style={dashboard.progressTrack}>
            <View style={[dashboard.progressFill, progress === 100 && { backgroundColor: colors.success }, { width: `${progress}%` }]} />
          </View>}
          <Text style={styles.description}>{data.sessions === 1 ? '1 session logged' : `${data.sessions} sessions logged`}</Text>
        </>}
        <Link href="/training" asChild><Pressable accessibilityRole="link" style={({ pressed }) => [styles.accountButton, dashboard.action, pressed && dashboard.pressed]}>
          <Text style={styles.accountButtonLabel}>Open training log</Text>
        </Pressable></Link>
      </>}
    </View>

    <OptoPanel key={`${attempt}:${role}:${team?.id || team?.name || ''}:${sport}`} styles={styles} colors={colors}
      coach={coach} hasTeam={Boolean(team)} getCredentials={getCredentials} />

    {!coach && <View style={styles.statusCard}>
      <Text accessibilityRole="header" style={styles.featureTitle}>Your next session</Text>
      <Link href="/plan" asChild><Pressable accessibilityRole="link" style={({ pressed }) => [styles.retry, pressed && dashboard.pressed]}>
        <Text style={styles.retryLabel}>View your plan</Text>
      </Pressable></Link>
      <Link href="/drills" asChild><Pressable accessibilityRole="link" style={({ pressed }) => [styles.retry, pressed && dashboard.pressed]}>
        <Text style={styles.retryLabel}>Browse drills</Text>
      </Pressable></Link>
    </View>}
    {!coach && data && <WeeklyTrend sessions={data.history} />}
    <Link href="/profile" asChild>
      <Pressable accessibilityRole="link" style={({ pressed }) => [styles.retry, dashboard.profile, pressed && dashboard.pressed]}>
        <Text style={styles.retryLabel}>View profile</Text>
      </Pressable>
    </Link>
  </>;
}

const dashboard = StyleSheet.create({
  banner: { borderRadius:16, overflow:'hidden', marginTop:6 },
  title: { minHeight:160, justifyContent:'flex-end', padding:18, gap:5, backgroundColor:'#0d0b13aa' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  percent: { color: '#c7a2ff', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  action: { marginTop: 10, minHeight: 48 },
  pressed: { opacity: 0.72 },
  profile: { marginTop: 12 },
  minutes: { color: '#f5efff', fontSize: 40, marginTop: 6, fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: -.8 },
  progressTrack: { height: 8, marginVertical: 4, overflow: 'hidden', borderRadius: 8, backgroundColor: '#392c4b' },
  progressFill: { height: '100%', backgroundColor: '#c7a2ff' },
});

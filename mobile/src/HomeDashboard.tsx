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
  const [attempt, setAttempt] = useState(0);
  const [settledAttempt, setSettledAttempt] = useState(-1);
  const coach = role === 'coach';

  useFocusEffect(useCallback(() => {
    let active = true;
    setError(false);

    async function refresh() {
      const [{ data: preferences }, team] = await Promise.all([
        loadPreferences(getCredentials),
        loadTeam(getCredentials),
      ]);
      if (!active) return;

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
  }, [attempt, getCredentials, initialMinutes, initialSport]));

  const team = data ? data.team : initialTeam;
  const sport = data?.sport ?? initialSport;
  const progress = data && data.goal > 0 ? Math.min(100, Math.round(data.minutes / data.goal * 100)) : 0;

  return <>
    <ImageBackground source={stadium} imageStyle={{borderRadius:16}} style={dashboard.banner}><View style={dashboard.title}>
      <Text style={styles.eyebrow}>{coach ? 'Coach workspace' : 'Player workspace'}</Text>
      <Text accessibilityRole="header" style={styles.heading}>{coach ? 'Your team' : 'Your training'}</Text>
      <Text style={styles.description}>{team ? `${sport} · ${team.name}` : sport}</Text>
    </View></ImageBackground>

    <View style={styles.statusCard}>
      <Text accessibilityRole="header" style={styles.featureTitle}>{coach ? 'Team overview' : 'This week'}</Text>
      {error && <View>
        <Text accessibilityLiveRegion="polite" style={styles.description}>Couldn’t update your workspace.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setError(false); setAttempt(value => value + 1); }} style={styles.retry}>
          <Text style={styles.retryLabel}>Try again</Text>
        </Pressable>
      </View>}
      {settledAttempt !== attempt && !error && <ActivityIndicator accessibilityLabel="Loading workspace" color={colors.primary} />}
      {coach ? <>
        <Text style={styles.description}>{team ? team.name : 'No team connected yet.'}</Text>
        {team?.joinCode && <Text selectable style={styles.description}>Join code: {team.joinCode}</Text>}
        <Link href="/plan" asChild><Pressable accessibilityRole="link" style={styles.retry}>
          <Text style={styles.retryLabel}>Open weekly plan</Text>
        </Pressable></Link>
      </> : <>
        {data && <>
          <Text style={dashboard.minutes}>{data.minutes} <Text style={styles.description}>/ {data.goal} min</Text></Text>
          <View accessibilityRole="progressbar" accessibilityLabel="Weekly training goal" accessibilityValue={{ min: 0, max: 100, now: progress }} style={dashboard.progressTrack}>
            <View style={[dashboard.progressFill, { width: `${progress}%` }]} />
          </View>
          <Text style={styles.description}>{data.sessions === 1 ? '1 session logged' : `${data.sessions} sessions logged`}</Text>
        </>}
        <Link href="/training" asChild><Pressable accessibilityRole="link" style={styles.retry}>
          <Text style={styles.retryLabel}>Open training log</Text>
        </Pressable></Link>
      </>}
    </View>

    <OptoPanel key={`${attempt}:${role}:${team?.id || team?.name || ''}:${sport}`} styles={styles} colors={colors}
      coach={coach} hasTeam={Boolean(team)} getCredentials={getCredentials} />

    {!coach && <View style={styles.statusCard}>
      <Text accessibilityRole="header" style={styles.featureTitle}>Your next session</Text>
      <Link href="/plan" asChild><Pressable accessibilityRole="link" style={styles.retry}>
        <Text style={styles.retryLabel}>View your plan</Text>
      </Pressable></Link>
      <Link href="/drills" asChild><Pressable accessibilityRole="link" style={styles.retry}>
        <Text style={styles.retryLabel}>Browse drills</Text>
      </Pressable></Link>
    </View>}
    {!coach && data && <WeeklyTrend sessions={data.history} />}
    <Link href="/profile" style={styles.retryLabel}>View profile</Link>
  </>;
}

const dashboard = StyleSheet.create({
  banner: { borderRadius:16, overflow:'hidden', marginTop:6 },
  title: { minHeight:160, justifyContent:'flex-end', padding:18, gap:5, backgroundColor:'#0d0b1388' },
  minutes: { color: '#f5efff', fontSize: 32, fontWeight: '700', letterSpacing: -.8 },
  progressTrack: { height: 8, marginVertical: 4, overflow: 'hidden', borderRadius: 8, backgroundColor: '#392c4b' },
  progressFill: { height: '100%', backgroundColor: '#c7a2ff' },
});

import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import { loadWeeklyPlan } from '../account-api';
import { colors, styles } from '../App';
import Training from './Training';
import type { WorkspaceSection } from './Workspace';

type PlanItem = { day: string; intensity: string; playerSub?: string };
type Plan = { title: string; activeWeek: number; sessions: Record<string, (PlanItem|string)[]> };
type Row = { key: string; title: string; detail: string };
type Result = { subject: string; heading: string; rows: Row[] };
const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function Records({ section }: {section: WorkspaceSection}) {
  const [attempt, setAttempt] = useState(0);
  if (section === 'Training') return <Training />;
  return <AccountRecords key={attempt} retry={() => setAttempt(n => n + 1)} />;
}

function AccountRecords({ retry }: { retry: () => void }) {
  const { user, isLoading, getCredentials } = useAuth0();
  const subject = user?.sub;
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setError(false);
    setResult(null);
    if (!subject) return;
    async function load() {
        const plan: Plan | null = await loadWeeklyPlan(getCredentials);
        const heading = plan ? plan.title + ' · Week ' + plan.activeWeek : 'Team schedule';
        const entries = plan?.sessions[plan.activeWeek] || [];
        const rows = entries.map(item => typeof item === 'string' ? {day: item, intensity: 'moderate'} : item)
          .sort((a,b) => days.indexOf(a.day) - days.indexOf(b.day)).map((item, index) => ({
            key: item.day + ':' + (item.playerSub || index), title: names[days.indexOf(item.day)] || item.day,
            detail: item.intensity + ' intensity',
          }));
      if (active) setResult({ subject: subject!, heading, rows });
    }
    load().catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [getCredentials, subject]));
  if (isLoading || (subject && !error && result?.subject !== subject)) return <ActivityIndicator color={colors.primary} />;
  if (!subject) return <View style={styles.statusCard}><Text style={styles.description}>Sign in to see your weekly plan.</Text><Link href="/" style={styles.retryLabel}>Go to Home</Link></View>;
  if (error) return <View style={styles.statusCard}><Text style={styles.description}>Couldn’t load your weekly plan.</Text><Text accessibilityRole="button" onPress={retry} style={styles.retryLabel}>Try again</Text></View>;
  return <>
    <View style={styles.statusCard}>
    <Text accessibilityRole="header" style={styles.featureTitle}>{result?.heading}</Text>
    {result?.rows.length ? result.rows.map(row => <View key={row.key} style={styles.feature}>
      <Text style={styles.featureTitle}>{row.title}</Text><Text style={styles.description}>{row.detail}</Text>
    </View>) : <Text style={styles.description}>No sessions scheduled for this week.</Text>}
  </View></>;
}

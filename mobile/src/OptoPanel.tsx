import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { request } from '../account-api';
import type { colors as homeColors, styles as homeStyles } from '../App';

type Insight = { insight?: string; short_reason?: string };
type OptoResult = Insight & {
  state: string;
  source: 'model' | 'rules';
  confidence?: 'low' | 'medium';
  players?: (Insight & { player_sub: string; name: string })[];
  insights?: (Insight & { id: string })[];
  suggested_action?: { type: string; label: string };
  coverage_note?: string;
  guidance?: string;
};
type Props = {
  coach: boolean;
  hasTeam: boolean;
  getCredentials: Parameters<typeof request>[0];
  styles: typeof homeStyles;
  colors: typeof homeColors;
};

export default function OptoPanel({ coach, hasTeam, getCredentials, styles, colors }: Props) {
  const [result, setResult] = useState<OptoResult | null>(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const fetching = useRef(false);
  const lastSuccess = useRef(0);
  const canLoad = !coach || hasTeam;

  async function load() {
    if (fetching.current) return;
    if (Date.now() - lastSuccess.current < 60_000) {
      setNotice('Opto checks training about once a minute. Try again shortly.');
      return;
    }
    fetching.current = true;
    setNotice('');
    setLoading(true);
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const endpoint = coach ? '/api/opto/team' : '/api/opto';
      const { payload } = await request(getCredentials, `${endpoint}?time_zone=${encodeURIComponent(timeZone)}`);
      setResult(payload);
      lastSuccess.current = Date.now();
    } catch (error) {
      // A coach may lose access or switch teams while viewing an earlier summary.
      setResult(null);
      if (error instanceof Error && 'status' in error && error.status === 429) {
        setNotice('Opto has reached its refresh limit. Try again in a few minutes.');
      } else if (error instanceof Error && 'status' in error && error.status === 404) {
        setNotice('Opto is unavailable on this server.');
      } else {
        setNotice('Couldn’t load Opto insights. Try again.');
      }
    } finally {
      fetching.current = false;
      setLoading(false);
    }
  }

  return <View style={styles.statusCard}>
    <Text style={styles.eyebrow}>Opto</Text>
    <Text accessibilityRole="header" style={styles.featureTitle}>{coach ? 'Team training insights' : 'Training insights'}</Text>
    <Text style={styles.description}>{coach
      ? (hasTeam ? 'Based on sessions players share with your team.' : 'Create a team to see insights from shared sessions.')
      : 'Review patterns in your logged sessions.'}</Text>

    {result && <>
      {result.state !== 'disabled' && <Text style={styles.description}>{result.source === 'model' ? 'Model-assisted' : 'Rules-based'} · {result.confidence === 'medium' ? 'Medium confidence' : 'Limited confidence'}</Text>}
      {coach ? (result.players?.length
        ? result.players.map(player => <View key={player.player_sub} style={styles.feature}>
          <Text style={styles.featureTitle}>{player.name}</Text>
          <Text style={styles.description}>{player.insight}</Text>
          <Text style={styles.description}>{player.short_reason}</Text>
        </View>)
        : <Text accessibilityLiveRegion="polite" style={styles.description}>No player summaries yet. Only shared sessions from players using Opto appear here.</Text>)
        : <>
          <View style={styles.feature}>
            <Text accessibilityLiveRegion="polite" style={styles.featureTitle}>{result.insight}</Text>
            <Text style={styles.description}>{result.short_reason}</Text>
          </View>
          {result.insights?.slice(1).map(insight => <View key={insight.id} style={styles.feature}>
            <Text style={styles.featureTitle}>{insight.insight}</Text>
            <Text style={styles.description}>{insight.short_reason}</Text>
          </View>)}
          {result.state === 'disabled'
            ? <Text style={styles.description}>Turn on Opto in Profile.</Text>
            : result.suggested_action && <>
              <Text style={styles.description}>{result.suggested_action.label}</Text>
              <Link href="/training" asChild><Pressable accessibilityRole="link" style={styles.retry}>
                <Text style={styles.retryLabel}>Open training log</Text>
              </Pressable></Link>
            </>}
        </>}
      {result.coverage_note && <Text style={styles.description}>{result.coverage_note}</Text>}
      {result.guidance && result.state !== 'disabled' && <Text style={styles.description}>{result.guidance}</Text>}
    </>}

    {notice ? <Text accessibilityLiveRegion="polite" style={styles.description}>{notice}</Text> : null}
    {loading && <ActivityIndicator accessibilityLabel="Loading insights" color={colors.primary} />}
    {canLoad && <Pressable accessibilityRole="button" accessibilityState={{ disabled: loading, busy: loading }}
      disabled={loading} onPress={load} style={[styles.retry, loading && styles.disabled]}>
      <Text style={styles.retryLabel}>{loading ? 'Checking training…' : result ? 'Refresh insights' : notice ? 'Try again' : 'Check training'}</Text>
    </Pressable>}
  </View>;
}

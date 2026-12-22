import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { request } from '../account-api';
import { colors, type } from './theme';
import { Button, Notice, Pane, ui } from './ui/controls';
import Icon from './ui/Icon';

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
};

export default function OptoPanel({ coach, hasTeam, getCredentials }: Props) {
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

  return <Pane>
    <View style={ui.row}>
      <View style={opto.mark}><Icon name="spark" size={20} color={colors.onPrimary} /></View>
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={type.heading}>{coach ? 'Opto on your team' : 'Opto'}</Text>
        <Text style={type.small}>{coach
          ? (hasTeam ? 'Based on sessions players share with your team' : 'Create a team to see insights from shared sessions')
          : 'Patterns in the sessions you log'}</Text>
      </View>
    </View>

    {result && <Animated.View entering={FadeIn.duration(260)} style={{ gap: 14 }}>
      {coach ? (result.players?.length
        ? result.players.map(player => <View key={player.player_sub} style={opto.insight}>
          <Text style={type.strong}>{player.name}</Text>
          <Text style={[type.body, { color: colors.text }]}>{player.insight}</Text>
          <Text style={type.small}>{player.short_reason}</Text>
        </View>)
        : <Text accessibilityLiveRegion="polite" style={type.body}>No player summaries yet. Only shared sessions from players using Opto appear here.</Text>)
        : <>
          <View style={{ gap: 4 }}>
            <Text accessibilityLiveRegion="polite" style={type.title}>{result.insight}</Text>
            <Text style={type.body}>{result.short_reason}</Text>
          </View>
          {result.insights?.slice(1).map(insight => <View key={insight.id} style={opto.insight}>
            <Text style={type.strong}>{insight.insight}</Text>
            <Text style={type.small}>{insight.short_reason}</Text>
          </View>)}
          {result.state === 'disabled'
            ? <Button kind="soft" label="Turn on Opto in Profile" onPress={() => router.navigate('/profile')} />
            : result.suggested_action && <View style={opto.insight}>
              <Text style={[type.body, { color: colors.text }]}>{result.suggested_action.label}</Text>
              <Button kind="plain" label="Open training log" onPress={() => router.navigate('/training')} />
            </View>}
        </>}
      {result.state !== 'disabled' && <Text style={type.small}>{[
        (result.source === 'model' ? 'Model-assisted' : 'Rules-based') + ', ' + (result.confidence === 'medium' ? 'medium confidence.' : 'limited confidence.'),
        result.coverage_note, result.guidance,
      ].filter(Boolean).join(' ')}</Text>}
      {result.state === 'disabled' && result.coverage_note && <Text style={type.small}>{result.coverage_note}</Text>}
    </Animated.View>}

    {notice ? <Notice tone="quiet">{notice}</Notice> : null}
    {canLoad && <Button kind="soft" icon={result ? 'refresh' : undefined} disabled={loading} onPress={() => void load()}
      label={loading ? 'Checking training…' : result ? 'Refresh insights' : notice ? 'Try again' : coach ? 'Check team training' : 'Check my training'} />}
  </Pane>;
}

const opto = StyleSheet.create({
  mark: { width: 44, height: 44, borderTopLeftRadius: 18, borderTopRightRadius: 26, borderBottomRightRadius: 20, borderBottomLeftRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  insight: { gap: 3, paddingTop: 14, borderTopWidth: 1, borderColor: colors.glassEdge },
});

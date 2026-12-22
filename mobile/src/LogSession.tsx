import { useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { colors, styles } from '../App';
import { localDate, metrics, persistSession, sports, type TrainingSession, type MetricKey } from '../training-api';

type Props = {
  shareNewSession: boolean; sport: string; team?: {id: string; name: string}; original: TrainingSession | null;
  onSaved: () => void; onCancel: () => void;
};

export default function LogSession({ shareNewSession, sport, team, original, onSaved, onCancel }: Props) {
  const { getCredentials } = useAuth0();
  const [id] = useState(() => original?.id || 'mobile-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
  const [selectedSport, setSport] = useState(original?.sport || sport);
  const [date, setDate] = useState(original?.date || localDate());
  const [minutes, setMinutes] = useState(original ? String(original.duration) : '');
  const [notes, setNotes] = useState(original?.notes || '');
  const currentTeamShare = !!team && original?.visibility === 'shared' && (!original.sharedWithTeamId || team.id === original.sharedWithTeamId);
  const [shared, setShared] = useState(original ? currentTeamShare : shareNewSession);
  const [more, setMore] = useState(false);
  const [values, setValues] = useState<Partial<Record<MetricKey,string>>>(() =>
    Object.fromEntries(metrics.map(({key}) => [key, original?.[key] ? String(original[key]) : ''])));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  function choice(label: string, checked: boolean, press: () => void) {
    return <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked, disabled: busy }}
      onPress={press} disabled={busy} style={[styles.choice, checked && styles.selectedChoice]}>
      <Text style={styles.choiceText}>{label}</Text></Pressable>;
  }

  async function submit() {
    if (saving.current) return;
    const parsed = new Date(date + 'T12:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0,10) !== date || date > localDate()) {
      setMessage('Enter today or an earlier date as YYYY-MM-DD.'); return;
    }
    const duration = Number(minutes);
    if (!/^\d+$/.test(minutes.trim()) || duration < 1 || duration > 1440) {
      setMessage('Enter a duration from 1 to 1,440 minutes.'); return;
    }
    const draft: TrainingSession = { id, sport: selectedSport, date, duration, notes, visibility: shared ? 'shared' : 'private' };
    for (const {key, label, max} of metrics) {
      const raw = values[key]?.trim() || '';
      const number = Number(raw);
      if ((raw && !/^\d*\.?\d+$/.test(raw)) || !Number.isFinite(number) || number < 0 || number > max) {
        setMessage(label + ' must be between 0 and ' + max + '.'); setMore(true); return;
      }
      draft[key] = number;
    }
    if (draft.heartMax && (draft.heartAvg || 0) > draft.heartMax) {
      setMessage('Average heart rate must be at or below maximum heart rate.'); setMore(true); return;
    }
    if (draft.distance && (draft.highSpeed || 0) > 1000 * draft.distance) {
      setMessage('High-speed distance exceeds the total distance.'); setMore(true); return;
    }
    Keyboard.dismiss();
    saving.current = true; setBusy(true); setMessage('');
    try {
      await persistSession(getCredentials, draft, original, team?.id);
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Couldn’t save the session. Try again.');
    } finally {
      saving.current = false; setBusy(false);
    }
  }
  return <View style={styles.statusCard}>
    <Text accessibilityRole="header" style={styles.featureTitle}>{original ? 'Edit session' : 'Log a session'}</Text>
    <Text style={styles.description}>Sport</Text>
    <View style={styles.choiceRow}>{sports.map(item => choice(item, item === selectedSport, () => setSport(item)))}</View>
    <Text style={styles.description}>Date (YYYY-MM-DD)</Text>
    <TextInput accessibilityLabel="Session date, YYYY-MM-DD" value={date} onChangeText={setDate} editable={!busy}
      autoCorrect={false} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} style={styles.input} />
    <Text style={styles.description}>Duration (minutes)</Text>
    <TextInput accessibilityLabel="Duration in minutes" value={minutes} onChangeText={setMinutes}
      editable={!busy} keyboardType="number-pad" placeholder="45" placeholderTextColor={colors.muted} style={styles.input} />
    <Text style={styles.description}>Notes (optional)</Text>
    <TextInput accessibilityLabel="Session notes" value={notes} onChangeText={setNotes} maxLength={2000}
      editable={!busy} multiline style={styles.input} />
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => setMore(!more)} style={styles.retry}>
      <Text style={styles.retryLabel}>{more ? 'Hide metrics' : 'Show optional metrics'}</Text>
    </Pressable>
    {more && metrics.map(({key, label}) => <View key={key}><Text style={styles.description}>{label}</Text>
      <TextInput accessibilityLabel={label} value={values[key]} onChangeText={v => setValues(old => ({...old, [key]: v}))}
        editable={!busy} keyboardType="decimal-pad" style={styles.input} /></View>)}
    <Text style={styles.description}>Sharing</Text>
    <View style={styles.choiceRow}>{choice('Just me', !shared, () => setShared(false))}
      {team && (!original?.sharedWithTeamId || original.sharedWithTeamId === team.id) &&
        choice('Me + coach', shared, () => setShared(true))}</View>
    <Text style={styles.description}>{shared ? 'Shared with the coach of ' + team?.name + '.' : 'Only you can see this session.'}</Text>
    {message ? <Text accessibilityLiveRegion="polite" style={styles.errorText}>{message}</Text> : null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={submit} style={styles.accountButton}>
      <Text style={styles.accountButtonLabel}>{busy ? 'Saving…' : 'Save session'}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={styles.retry}><Text style={styles.retryLabel}>Cancel</Text></Pressable>
  </View>;
}

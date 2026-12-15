import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { styles } from '../App';
import { localDate, regions, saveCheckIn, type CheckIn as Wellness } from '../training-api';

const scores = [
  {key: 'sleep', label: 'Sleep quality', max: 5},
  {key: 'energy', label: 'Energy', max: 10},
  {key: 'readiness', label: 'Readiness', max: 10},
] as const;

export default function CheckIn({original, close}: {original: Wellness | null; close: () => void}) {
  const { getCredentials } = useAuth0();
  const [date] = useState(localDate);
  const [values, setValues] = useState(() => ({sleep: String(original?.sleep ?? 3), energy: String(original?.energy ?? 5), readiness: String(original?.readiness ?? 5)}));
  const [soreness, setSoreness] = useState<Record<string, number>>({...original?.soreness});
  const [showRegions, setShowRegions] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  async function save() {
    if (saving.current) return;
    for (const {key, label, max} of scores) {
      if (!/^\d+$/.test(values[key]) || Number(values[key]) < 1 || Number(values[key]) > max) {
        setError(label + ' must be between 1 and ' + max + '.'); return;
      }
    }
    saving.current = true; setBusy(true); setError('');
    try {
      await saveCheckIn(getCredentials, {date, sleep: Number(values.sleep), energy: Number(values.energy), readiness: Number(values.readiness), soreness}, original);
      close();
    } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t save check-in.'); }
    finally { saving.current = false; setBusy(false); }
  }
  return <View style={styles.statusCard}>
    <Text accessibilityRole="header" style={styles.featureTitle}>Daily check-in</Text>
    <Text style={styles.description}>{date}</Text>
    {scores.map(({key,label,max}) => <View key={key}>
      <Text style={styles.description}>{label} (1–{max})</Text>
      <TextInput accessibilityLabel={label} value={values[key]} onChangeText={v => setValues(prev => ({...prev,[key]:v}))}
        keyboardType="number-pad" editable={!busy} style={styles.input} />
    </View>)}
    <Pressable accessibilityRole="button" accessibilityState={{expanded:showRegions}} style={styles.retry} onPress={() => setShowRegions(!showRegions)}>
      <Text style={styles.retryLabel}>{showRegions ? 'Hide soreness ratings' : 'Rate soreness'}</Text></Pressable>
    {showRegions && Object.entries(regions).map(([key,label]) => <View key={key}><Text style={styles.description}>{label}</Text>
      <View style={styles.choiceRow}>{['None','Mild','Moderate','High'].map((rating, index) =>
        <Pressable accessibilityRole="radio" accessibilityLabel={label + ', ' + rating}
          accessibilityState={{checked: (soreness[key] || 0) === index}} key={rating} disabled={busy}
          onPress={() => setSoreness(prev => ({...prev,[key]: index}))}
          style={[styles.choice,(soreness[key] || 0) === index && styles.selectedChoice]}>
          <Text style={styles.choiceText}>{rating}</Text></Pressable>)}</View></View>)}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text> : null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={styles.accountButton}>
      <Text style={styles.accountButtonLabel}>{busy ? 'Saving…' : 'Save check-in'}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={styles.retry}><Text style={styles.retryLabel}>Cancel</Text></Pressable>
  </View>;
}

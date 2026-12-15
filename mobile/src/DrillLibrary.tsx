import { useCallback, useRef, useState } from 'react';
import { Alert, Image, Linking, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import { loadAccount, loadPreferences, request } from '../account-api';
import { styles } from '../App';
import Section from './Section';
import Nutrition, { type MealPlan } from './Nutrition';
import field from '../assets/development-kyle.webp';
import library from './drill-catalog.json';

type Progress = { completed?: string[]; saved?: string[] };
type Data = { drills?: Progress; meals?: MealPlan };
type Snapshot = { data: Data; etag: string | null };
const modes = ['Soccer', 'Basketball', 'Strength', 'Nutrition'];

export function Choice({ title, active, onPress, disabled }: { title: string; active: boolean; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress}
    style={[styles.choice, active && styles.selectedChoice]}><Text style={styles.choiceText}>{title}</Text></Pressable>;
}

export default function DrillLibrary() {
  const { user, getCredentials } = useAuth0();
  return <Library key={user?.sub || 'guest'} signedIn={Boolean(user?.sub)} getCredentials={getCredentials} />;
}

function Library({ signedIn, getCredentials }: { signedIn: boolean; getCredentials: Parameters<typeof loadPreferences>[0] }) {
  const [mode, setMode] = useState('Soccer');
  const [filter, setFilter] = useState('All');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState('');
  const [role, setRole] = useState<string | null>(null);
  const player = role === 'player';
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [refresh, setRefresh] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (signedIn) loadAccount(getCredentials).then(async accountRole => {
      const result = accountRole === 'player' ? await loadPreferences(getCredentials) : null;
      if (active) { setRole(accountRole); setSnapshot(result); setError(''); }
    }).catch(() => { if (active) setError('Couldn’t load your saved library.'); });
    return () => { active = false; };
  // The reload action must refetch even if the user and credentials are unchanged.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, getCredentials, refresh]));
  async function save(patch: Data) {
    if (!player || !snapshot?.etag || lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      await request(getCredentials, '/api/state', { method: 'PUT', body: patch, headers: { 'If-Match': snapshot.etag } });
      setSnapshot(await loadPreferences(getCredentials));
      setError('');
      return true;
    } catch {
      setError('Couldn’t confirm this change. Reload your data before trying again.');
      setSnapshot(null);
      return false;
    } finally { lock.current = false; setBusy(false); }
  }
  const drills = snapshot?.data.drills || {};
  const completed = drills.completed || [];
  const saved = drills.saved || [];
  const choices = library.filter(d => d.mode === mode && (filter === 'All' || (filter === 'Saved' ? saved : completed).includes(d.id)));
  const disabled = busy || !snapshot?.etag;
  return <Section title="Development lab">
    <Image source={field} style={{ width: '100%', height: 145, borderRadius: 14, marginVertical: 14 }} accessibilityIgnoresInvertColors />
    <View style={styles.choiceRow}>{modes.filter(m => player || m !== 'Nutrition').map(m => <Choice key={m} title={m} active={m === mode} onPress={() => setMode(m)} />)}</View>
    {error ? <View><Text accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text><Choice title="Reload my data" active={false} onPress={() => setRefresh(n => n + 1)} /></View> : null}
    {player && mode === 'Nutrition' ? <Nutrition plan={snapshot?.data.meals} disabled={disabled} save={meals => save({ meals })} /> : <>
      <Text accessibilityRole="header" style={styles.featureTitle}>Drill library</Text>
      {player && <View style={styles.choiceRow}>{['All','Saved','Completed'].map(f => <Choice key={f} title={f} active={filter === f} onPress={() => setFilter(f)} />)}</View>}
      {choices.length === 0 && <Text style={styles.description}>No {filter.toLowerCase()} drills for this activity.</Text>}
      {choices.map(d => <View key={d.id} style={styles.statusCard}>
        <Text style={styles.eyebrow}>{d.level}</Text>
        <Text accessibilityRole="header" style={styles.featureTitle}>{d.title}</Text>
        <Text style={styles.description}>{d.description}</Text>
        <Text style={styles.description}>{d.areas.join(' · ')}</Text>
        <Pressable accessibilityRole="link" style={styles.retry} onPress={() => Linking.openURL(d.source).catch(() => Alert.alert('Couldn’t open this resource'))}><Text style={styles.retryLabel}>{d.publisher} ↗</Text></Pressable>
        {player && <View style={styles.choiceRow}>{(['saved','completed'] as const).map(key => {
          const ids = drills[key] || []; const on = ids.includes(d.id);
          const title = key === 'saved' ? (on ? 'Saved' : 'Save drill') : (on ? 'Completed' : 'Mark complete');
          return <Choice key={key} title={title} active={on} disabled={disabled} onPress={() => void save({drills: {...drills, [key]: on ? ids.filter(id => id !== d.id) : [...ids, d.id]}})} />;
        })}</View>}
      </View>)}
    </>}
  </Section>;
}

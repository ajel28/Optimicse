import { useCallback, useRef, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { loadAccount, loadPreferences, request } from '../account-api';
import Nutrition, { type MealPlan } from './Nutrition';
import library from './drill-catalog.json';
import { colors, type } from './theme';
import { Button, Choices, IconButton, Notice, Pane, Segments } from './ui/controls';
import { thud } from './ui/Touch';

type Progress = { completed?: string[]; saved?: string[] };
type Data = { drills?: Progress; meals?: MealPlan };
type Snapshot = { data: Data; etag: string | null };
const modes = ['Soccer', 'Basketball', 'Strength', 'Nutrition'] as const;
const filters = ['All', 'Saved', 'Completed'] as const;

export default function DrillLibrary() {
  const { user, getCredentials } = useAuth0();
  return <Library key={user?.sub || 'guest'} signedIn={Boolean(user?.sub)} getCredentials={getCredentials} />;
}

function Library({ signedIn, getCredentials }: { signedIn: boolean; getCredentials: Parameters<typeof loadPreferences>[0] }) {
  const [mode, setMode] = useState<typeof modes[number]>('Soccer');
  const [filter, setFilter] = useState<typeof filters[number]>('All');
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
  const mark = (id: string, key: 'saved' | 'completed') => {
    const ids = drills[key] || [];
    if (key === 'completed' && !ids.includes(id)) thud();
    void save({ drills: { ...drills, [key]: ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id] } });
  };
  return <>
    <Choices options={modes.filter(m => player || m !== 'Nutrition')} value={mode} onChange={setMode} />
    {error ? <View><Notice>{error}</Notice><Button kind="plain" icon="refresh" label="Reload my data" onPress={() => setRefresh(n => n + 1)} /></View> : null}
    {player && mode === 'Nutrition' ? <Nutrition plan={snapshot?.data.meals} disabled={disabled} save={meals => save({ meals })} /> : <View style={{ gap: 16 }}>
      {player && <Segments options={filters} value={filter} onChange={setFilter} />}
      {choices.length === 0 && <Text style={type.body}>{filter === 'Saved' ? 'Drills you bookmark show up here.' : filter === 'Completed' ? 'Drills you mark complete show up here.' : 'No drills for this activity yet.'}</Text>}
      {choices.map(d => {
        const isSaved = saved.includes(d.id), isDone = completed.includes(d.id);
        return <Animated.View key={d.id} entering={FadeIn.duration(260)} layout={LinearTransition.duration(260)}><Pane style={{ gap: 14 }}>
          <View style={drill.top}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={type.small}>{d.level}, {d.duration.toLowerCase()}</Text>
              <Text accessibilityRole="header" style={type.title}>{d.title}</Text>
            </View>
            {player && <IconButton icon={isSaved ? 'bookmarked' : 'bookmark'} label={isSaved ? 'Remove from saved' : 'Save drill'} selected={isSaved} disabled={disabled} onPress={() => mark(d.id, 'saved')} />}
          </View>
          <Text style={type.body}>{d.description}</Text>
          <View style={drill.areas}>{d.areas.map(area => <Text key={area} style={[type.label, drill.area]}>{area}</Text>)}</View>
          <View style={drill.actions}>
            {player && <Button grow kind={isDone ? 'primary' : 'soft'} icon="check" label={isDone ? 'Completed' : 'Complete'} accessibilityLabel={isDone ? 'Completed. Tap to undo' : 'Mark complete'} disabled={disabled} onPress={() => mark(d.id, 'completed')} />}
            <Button grow kind="soft" icon="open" label="Guide" accessibilityLabel={'Open the guide from ' + d.publisher}
              onPress={() => { Linking.openURL(d.source).catch(() => Alert.alert('Couldn’t open this guide')); }} />
          </View>
        </Pane></Animated.View>;
      })}
    </View>}
  </>;
}

const drill = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  areas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  area: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, color: colors.muted },
  actions: { flexDirection: 'row', gap: 10 },
});

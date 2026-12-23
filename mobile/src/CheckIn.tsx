import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { localDate, regions, saveCheckIn, type CheckIn as Wellness } from '../training-api';
import { colors, type } from './theme';
import { Button, Notice, Segments, Slider, ui } from './ui/controls';
import Sheet from './ui/Sheet';
import Touch, { thud } from './ui/Touch';

const scores = [
  {key: 'sleep', label: 'Sleep quality', max: 5, low: 'Restless', high: 'Slept well'},
  {key: 'energy', label: 'Energy', max: 10, low: 'Drained', high: 'Full of energy'},
  {key: 'readiness', label: 'Readiness', max: 10, low: 'Need rest', high: 'Ready to train'},
] as const;
const ratings = ['None', 'Mild', 'Moderate', 'High'] as const;

export default function CheckIn({open, original, close}: {open: boolean; original: Wellness | null; close: () => void}) {
  const { getCredentials } = useAuth0();
  const [date] = useState(localDate);
  const [values, setValues] = useState(() => ({sleep: original?.sleep ?? 3, energy: original?.energy ?? 5, readiness: original?.readiness ?? 5}));
  const [soreness, setSoreness] = useState<Record<string, number>>({...original?.soreness});
  const [showRegions, setShowRegions] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  async function save() {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError('');
    try {
      await saveCheckIn(getCredentials, {date, ...values, soreness}, original);
      thud();
      close();
    } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t save check-in.'); }
    finally { saving.current = false; setBusy(false); }
  }
  const sore = Object.values(soreness).filter(Boolean).length;
  return <Sheet open={open} title="How do you feel?" busy={busy} onClose={close}>
    {scores.map(({key,label,max,low,high}) => <View key={key}>
      <View style={ui.between}><Text style={type.heading}>{label}</Text><Text style={type.title}>{values[key]}<Text style={type.small}> / {max}</Text></Text></View>
      <Slider label={label} min={1} max={max} value={values[key]} disabled={busy} onChange={value => setValues(prev => ({...prev, [key]: value}))} />
      <View style={ui.between}><Text style={type.small}>{low}</Text><Text style={type.small}>{high}</Text></View>
    </View>)}
    <View>
      <Touch accessibilityState={{expanded: showRegions}} onPress={() => setShowRegions(!showRegions)} style={check.row}>
        <Text style={type.strong}>Soreness{sore ? ' in ' + sore + (sore === 1 ? ' area' : ' areas') : ''}</Text>
        <Text style={[type.strong, {color: colors.primary}]}>{showRegions ? 'Hide' : sore ? 'Review' : 'Add'}</Text>
      </Touch>
      {showRegions && <View style={{gap: 16}}>{Object.entries(regions).map(([key,label]) => <View key={key} style={{gap: 7}}>
        <Text style={type.label}>{label}</Text>
        <Segments options={ratings} value={ratings[soreness[key] || 0]} disabled={busy} tone={{None: colors.faint, High: colors.warning}}
          onChange={rating => setSoreness(prev => ({...prev, [key]: ratings.indexOf(rating)}))} />
      </View>)}</View>}
    </View>
    {error ? <Notice>{error}</Notice> : null}
    <Button label={busy ? 'Saving…' : 'Save check-in'} disabled={busy} onPress={() => void save()} />
  </Sheet>;
}

const check = StyleSheet.create({
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.glassEdge },
});

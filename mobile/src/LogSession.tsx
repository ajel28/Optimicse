import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { localDate, metrics, persistSession, sports, type TrainingSession, type MetricKey } from '../training-api';
import Calendar from './Calendar';
import { dayTitle } from './dates';
import { colors, type } from './theme';
import { Button, Choices, Field, IconButton, Notice, Segments, Slider, ui } from './ui/controls';
import Sheet from './ui/Sheet';
import Touch, { thud } from './ui/Touch';

type Props = {
  open: boolean; shareNewSession: boolean; date?: string; sport: string; team?: {id: string; name: string}; original: TrainingSession | null;
  onSaved: () => void; onCancel: () => void;
};

export default function LogSession({ open, shareNewSession, date: initialDate, sport, team, original, onSaved, onCancel }: Props) {
  const { getCredentials } = useAuth0();
  const [id] = useState(() => original?.id || 'mobile-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
  const [selectedSport, setSport] = useState(original?.sport || sport);
  const [date, setDate] = useState(original?.date.slice(0, 10) || initialDate || localDate());
  const [minutes, setMinutes] = useState(original ? String(original.duration) : '45');
  const [notes, setNotes] = useState(original?.notes || '');
  const currentTeamShare = !!team && original?.visibility === 'shared' && (!original.sharedWithTeamId || team.id === original.sharedWithTeamId);
  const [shared, setShared] = useState(original ? currentTeamShare : shareNewSession);
  const [picking, setPicking] = useState(false);
  const [more, setMore] = useState(false);
  const [values, setValues] = useState<Partial<Record<MetricKey,string>>>(() =>
    Object.fromEntries(metrics.map(({key}) => [key, original?.[key] ? String(original[key]) : ''])));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  async function submit() {
    if (saving.current) return;
    const parsed = new Date(date + 'T12:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0,10) !== date || date > localDate()) {
      setMessage('Choose today or an earlier day.'); return;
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
      thud();
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Couldn’t save the session. Try again.');
    } finally {
      saving.current = false; setBusy(false);
    }
  }
  const amount = Number(minutes) || 0;
  const canShare = team && (!original?.sharedWithTeamId || original.sharedWithTeamId === team.id);
  const bump = (by: number) => setMinutes(String(Math.min(1440, Math.max(1, amount + by))));
  return <Sheet open={open} title={original ? 'Edit session' : 'Log a session'} busy={busy} onClose={onCancel}>
    <Choices options={sports} value={selectedSport} onChange={setSport} disabled={busy} />
    <View style={{ gap: 6 }}>
      <View style={ui.between}>
        <IconButton icon="minus" label="5 minutes less" disabled={busy} onPress={() => bump(-5)} />
        <View style={log.minutes}>
          <TextInput accessibilityLabel="Duration in minutes" value={minutes} onChangeText={setMinutes} editable={!busy} selectTextOnFocus
            keyboardType="number-pad" maxLength={4} selectionColor={colors.primary} style={[type.display, log.number]} />
          <Text style={type.body}>minutes</Text>
        </View>
        <IconButton icon="plus" label="5 minutes more" disabled={busy} onPress={() => bump(5)} />
      </View>
      <Slider label="Duration" min={5} max={180} step={5} value={amount} disabled={busy} onChange={value => setMinutes(String(value))} />
    </View>
    <View>
      <Touch accessibilityState={{ expanded: picking }} accessibilityLabel={'Date, ' + dayTitle(date, localDate())} disabled={busy} onPress={() => setPicking(!picking)} style={log.row}>
        <Text style={type.strong}>Date</Text><Text style={[type.strong, { color: colors.primary }]}>{dayTitle(date, localDate())}</Text>
      </Touch>
      {picking && <Calendar day={date} latest={localDate()} startOpen onChange={setDate} />}
      <Touch accessibilityState={{ expanded: more }} onPress={() => setMore(!more)} style={log.row}>
        <Text style={type.strong}>Distance, speed and heart rate</Text><Text style={[type.strong, { color: colors.primary }]}>{more ? 'Hide' : 'Add'}</Text>
      </Touch>
      {more && <View style={log.grid}>{metrics.map(({ key, label }) => <View key={key} style={log.cell}>
        <Field label={label} value={values[key]} onChangeText={value => setValues(old => ({ ...old, [key]: value }))} editable={!busy} keyboardType="decimal-pad" placeholder="0" />
      </View>)}</View>}
    </View>
    <Field label="Notes" value={notes} onChangeText={setNotes} maxLength={2000} editable={!busy} multiline placeholder="What did you work on?" />
    <View style={{ gap: 8 }}>
      {canShare && <Segments options={['private', 'shared'] as const} value={shared ? 'shared' : 'private'} disabled={busy}
        labels={{ private: 'Just me', shared: 'Me + coach' }} onChange={value => setShared(value === 'shared')} />}
      <Text style={type.small}>{shared ? 'The coach of ' + team?.name + ' will see this session.' : 'Only you can see this session.'}</Text>
    </View>
    {message ? <Notice>{message}</Notice> : null}
    <Button label={busy ? 'Saving…' : 'Save session'} disabled={busy} onPress={() => void submit()} />
  </Sheet>;
}

const log = StyleSheet.create({
  minutes: { flex: 1, alignItems: 'center' },
  number: { fontSize: 60, lineHeight: 66, minWidth: 140, textAlign: 'center', padding: 0 },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderColor: colors.glassEdge },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: 18 },
  cell: { flexGrow: 1, flexBasis: '45%', justifyContent: 'flex-end' },
});

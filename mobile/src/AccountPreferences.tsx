import { useRef, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { loadPreferences, request } from '../account-api';
import { sports } from '../training-api';
import { colors, type } from './theme';
import { Button, Choices, Field, Notice, Slider, ui } from './ui/controls';
import Sheet from './ui/Sheet';
import { thud } from './ui/Touch';

type Props = { credentials: Parameters<typeof loadPreferences>[0]; player: boolean; saved: () => void };
export default function AccountPreferences({ credentials, player, saved }: Props) {
  const [source, setSource] = useState<Awaited<ReturnType<typeof loadPreferences>> | null>(null);
  const [name, setName] = useState('');
  const [last,setLast] = useState('');
  const [bio,setBio] = useState('');
  const [position,setPosition] = useState('');
  const [sport, setSport] = useState('');
  const [minutes, setMinutes] = useState('');
  const [opto, setOpto] = useState(true);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setNote(''); setFailed(false);
    try { await action(); } catch (e) { setFailed(true); setNote(e instanceof Error ? e.message : 'Couldn’t connect. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function open() {
    void run(async () => {
      const next = await loadPreferences(credentials);
      setSource(next); setLast(next.data.profile?.lastName || ''); setBio(next.data.profile?.bio || ''); setPosition(next.data.profile?.position || ''); setName(next.data.profile?.firstName || ''); setSport(next.data.selectedSport || 'Soccer');
      setMinutes(String(next.data.trainingGoalMinutes ?? 180)); setOpto(next.data.settings?.optoEnabled !== false);
    });
  }
  function save() {
    void run(async () => {
      if (!source?.etag) throw new Error('Reload your profile before saving.');
      if (!/^\d+$/.test(minutes.trim()) || Number(minutes) > 10080) throw new Error('Enter weekly minutes from 0 to 10,080.');
      await request(credentials, '/api/state', {method:'PUT',headers:{'If-Match':source.etag},body:{
        selectedSport:sport, trainingGoalMinutes:Number(minutes),
        profile:{...source.data.profile,firstName:name.trim(),lastName:last.trim(),bio:bio.trim(),position:position.trim(),sport},
        ...(player && {settings:{...source.data.settings,optoEnabled:opto}}),
      }});
      setSource(null); thud(); setNote('Profile saved.'); saved();
    });
  }
  // The sheet keeps its last values while it slides away, so its fields never blank out on screen.
  const message = note ? <Notice tone={failed ? 'danger' : 'quiet'}>{note}</Notice> : null;
  return <View style={{ gap: 8 }}>
    <Button kind="soft" label={busy && !source ? 'Opening…' : 'Edit profile and goals'} disabled={busy} onPress={open} />
    {!source && message}
    <Sheet open={Boolean(source)} title="Profile and goals" busy={busy} onClose={() => { setSource(null); setNote(''); }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="First name" value={name} maxLength={100} onChangeText={setName} /></View>
        <View style={{ flex: 1 }}><Field label="Last name" value={last} maxLength={100} onChangeText={setLast} /></View>
      </View>
      {player && <Field label="Position" value={position} maxLength={100} onChangeText={setPosition} placeholder="Midfielder" />}
      <Field label="Bio" value={bio} maxLength={280} multiline onChangeText={setBio} />
      <View style={{ gap: 8 }}><Text style={type.label}>Main sport</Text><Choices wrap options={sports} value={sport} onChange={setSport} disabled={busy} /></View>
      <View style={{ gap: 4 }}>
        <Slider label="Weekly goal" min={0} max={900} step={15} value={Number(minutes) || 0} disabled={busy} onChange={value => setMinutes(String(value))} />
        <Field label="Weekly goal in minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" maxLength={5} />
      </View>
      {player && <View style={ui.between}>
        <View style={{ flex: 1 }}><Text style={type.strong}>Opto insights</Text><Text style={type.small}>Looks for patterns in the sessions you log</Text></View>
        <Switch accessibilityLabel="Opto insights" value={opto} onValueChange={setOpto} trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.text} />
      </View>}
      {message}
      <Button label={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} />
    </Sheet>
  </View>;
}

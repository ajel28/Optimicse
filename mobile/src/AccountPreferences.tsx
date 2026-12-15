import { useRef, useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import { loadPreferences, request } from '../account-api';
import { sports } from '../training-api';
import { styles } from '../App';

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
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setNote('');
    try { await action(); } catch (e) { setNote(e instanceof Error ? e.message : 'Couldn’t connect. Try again.'); }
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
      setSource(null); setNote('Preferences saved.'); saved();
    });
  }
  return <View style={styles.statusCard}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={open} style={styles.retry}><Text style={styles.retryLabel}>{source ? 'Reload saved preferences' : 'Edit profile & preferences'}</Text></Pressable>
    {source && <>
      <Text style={styles.description}>First name</Text><TextInput accessibilityLabel="First name" value={name} maxLength={100} onChangeText={setName} style={styles.input}/>
      <Text style={styles.description}>Last name</Text><TextInput accessibilityLabel="Last name" value={last} maxLength={100} onChangeText={setLast} style={styles.input}/>
      <Text style={styles.description}>Bio</Text><TextInput accessibilityLabel="Bio" value={bio} maxLength={280} multiline onChangeText={setBio} style={styles.input}/>
      {player && <><Text style={styles.description}>Position</Text><TextInput accessibilityLabel="Position" value={position} maxLength={100} onChangeText={setPosition} style={styles.input}/></>}
      <Text style={styles.description}>Main sport</Text><View style={styles.choiceRow}>{sports.map(s=><Pressable key={s} accessibilityRole="radio" accessibilityState={{checked:sport===s}} style={[styles.choice,sport===s && styles.selectedChoice]} onPress={()=>setSport(s)}><Text style={styles.choiceText}>{s}</Text></Pressable>)}</View>
      <Text style={styles.description}>Weekly training goal (minutes)</Text><TextInput accessibilityLabel="Weekly goal in minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" style={styles.input}/>
      {player && <View style={styles.statusRow}><Text style={styles.description}>Opto insights</Text><Switch accessibilityLabel="Opto insights" value={opto} onValueChange={setOpto}/></View>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={styles.accountButton}><Text style={styles.accountButtonLabel}>Save preferences</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{setSource(null);setNote('');}} style={styles.retry}><Text style={styles.retryLabel}>Cancel</Text></Pressable>
    </>}
    {note ? <Text accessibilityLiveRegion="polite" style={styles.description}>{note}</Text> : null}
  </View>;
}

import { useRef, useState } from 'react';
import { Alert, Text } from 'react-native';
import { router } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import { deleteAccount } from '../account-api';
import { errorText } from './plan-model';
import { type } from './theme';
import { Button, Field, Notice } from './ui/controls';
import Sheet from './ui/Sheet';

export default function DeleteAccount({ coach, team }: { coach: boolean; team?: string }) {
  const { getCredentials, clearCredentials } = useAuth0();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const lock = useRef(false);

  async function remove() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setNote('');
    try {
      await deleteAccount(getCredentials);
    } catch (error) {
      setNote(errorText(error, 'Couldn’t confirm the deletion. Check your connection and try again.'));
      lock.current = false; setBusy(false);
      return;
    }
    // The account is gone. A failure to clear this phone's copy of the sign-in must not look like a failed deletion.
    setOpen(false);
    router.navigate('/');
    await clearCredentials().catch(() => {});
    Alert.alert('Your account was deleted');
  }

  return <>
    <Button kind="danger" label="Delete account" onPress={() => { setTyped(''); setNote(''); setOpen(true); }} />
    <Sheet open={open} title="Delete your account?" busy={busy} onClose={() => setOpen(false)}>
      <Text style={type.body}>This permanently deletes your sign-in, profile, sessions, check-ins, meals and drill progress.</Text>
      {team ? <Text style={type.body}>{coach
        ? `It also deletes ${team} and its training plan. Your players keep their own accounts and sessions, but lose the team.`
        : `You’ll leave ${team}, and your coach will lose the sessions you shared.`}</Text> : null}
      <Text style={type.strong}>You can’t undo this.</Text>
      <Field label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} editable={!busy} maxLength={10} />
      {note ? <Notice>{note}</Notice> : null}
      <Button kind="danger" label={busy ? 'Deleting…' : 'Delete my account'} disabled={busy || typed.trim().toUpperCase() !== 'DELETE'} onPress={() => void remove()} />
    </Sheet>
  </>;
}

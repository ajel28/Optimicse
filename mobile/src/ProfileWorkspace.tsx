import { useCallback, useState } from 'react';
import { Alert, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import { apiUrl, authOptions, loadAccount, loadPreferences } from '../account-api';
import AccountPreferences from './AccountPreferences';
import DeleteAccount from './DeleteAccount';
import { duration } from './dates';
import { colors, type } from './theme';
import { Button, Loading, Notice, Prompt, ui } from './ui/controls';

const goHome = <Button label="Go to Home" onPress={() => router.navigate('/')} />;

export default function ProfileWorkspace() {
  const { user, isLoading } = useAuth0();
  if (isLoading) return <Loading />;
  if (!user?.sub) return <Prompt title="Sign in to see your profile" detail="Your name, sport and weekly goal are saved to your account.">{goHome}</Prompt>;
  return <SignedProfile key={user.sub} />;
}

type Profile = { name: string; photo?: string; bio?: string; position?: string; sport?: string; role: string | null; team?: string; goal?: number; sessions: { duration: number }[] };

function SignedProfile() {
  const { getCredentials } = useAuth0();
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setError(false);
    Promise.all([loadAccount(getCredentials), loadPreferences(getCredentials)]).then(([role, { data: d }]) => {
      if (!active) return;
      const p = d.profile || {};
      setData({
        name: [p.firstName, p.lastName].filter(Boolean).join(' ') || p.username || 'Your profile', photo: p.photo, bio: p.bio, position: p.position,
        sport: d.selectedSport, role, team: d.team?.name, goal: d.trainingGoalMinutes, sessions: d.sessions || [],
      });
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
    // Refresh the summary after a save or an explicit retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getCredentials, version]));
  const again = () => setVersion(v => v + 1);
  if (error) return <Prompt title="Your profile didn’t load" detail="Check your connection, then try again."><Button label="Try again" onPress={again} /><SignOut /></Prompt>;
  if (!data) return <Loading label="Loading profile" />;
  const player = data.role === 'player';
  const facts = [
    player && { label: 'Logged in total', value: duration(data.sessions.reduce((sum, session) => sum + session.duration, 0)) },
    player && { label: 'Sessions', value: String(data.sessions.length) },
    data.goal != null && { label: 'Weekly goal', value: duration(data.goal) },
  ].filter(fact => !!fact);
  return <>
    <View style={ui.row}>
      {data.photo ? <Image source={{ uri: data.photo }} style={profile.photo} accessibilityLabel="Profile photo" />
        : <View style={[profile.photo, profile.initial]}><Text style={[type.title, { color: colors.onPrimary }]}>{data.name[0].toUpperCase()}</Text></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text accessibilityRole="header" style={type.title}>{data.name}</Text>
        <Text style={type.body}>{[data.role && data.role[0].toUpperCase() + data.role.slice(1), data.position, data.sport].filter(Boolean).join(', ')}</Text>
        {data.team ? <Text style={type.body}>{data.team}</Text> : null}
      </View>
    </View>
    {data.bio ? <Text style={[type.body, { color: colors.text }]}>{data.bio}</Text> : null}
    {facts.length > 0 && <View style={profile.facts}>{facts.map(fact => <View key={fact.label} style={profile.fact}>
      <Text style={type.heading}>{fact.value}</Text><Text style={type.small}>{fact.label}</Text>
    </View>)}</View>}
    {data.role ? <AccountPreferences credentials={getCredentials} player={player} saved={again} />
      : <Prompt title="Finish setting up your account" detail="Choose your role and sport on Home.">{goHome}</Prompt>}
    <View>
      <Button kind="plain" label="Privacy policy" onPress={() => openPage('privacy')} />
      <Button kind="plain" label="Terms" onPress={() => openPage('terms')} />
      <SignOut />
      <DeleteAccount coach={data.role === 'coach'} team={data.team} />
    </View>
  </>;
}

/** The website and the API share one address. */
function openPage(name: string) {
  Linking.openURL(apiUrl + '/#/' + name).catch(() => Alert.alert('Couldn’t open this page', 'Try again.'));
}

function SignOut() {
  const { clearSession } = useAuth0();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function leave() {
    setBusy(true);
    setFailed(false);
    try {
      await clearSession({}, authOptions);
      router.navigate('/');
    } catch (error) {
      // Closing the browser sheet is a choice, not a failure.
      if (!(error instanceof Error && 'code' in error && /cancel/i.test(String(error.code)))) setFailed(true);
    } finally { setBusy(false); }
  }
  return <View>
    <Button kind="plain" label={busy ? 'Signing out…' : 'Sign out'} disabled={busy} onPress={() => void leave()} />
    {failed && <Notice>Sign-out didn’t finish. Try again.</Notice>}
  </View>;
}

const profile = StyleSheet.create({
  photo: { width: 84, height: 84, borderTopLeftRadius: 34, borderTopRightRadius: 48, borderBottomRightRadius: 38, borderBottomLeftRadius: 44 },
  initial: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  facts: { flexDirection: 'row', gap: 14, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.glassEdge },
  fact: { flex: 1, gap: 2 },
});

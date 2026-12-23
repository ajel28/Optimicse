import { useEffect, useState, useCallback } from 'react';
import { Text, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import HomeDashboard from './src/HomeDashboard';
import {
  authAudience, authOptions, completeSetup,
  enrollAccount, loadAccount, loadPreferences, loadTeam,
} from './account-api';
import { type } from './src/theme';
import { Button, Choices, Field, Loading, Notice, Prompt, Segments, Slider } from './src/ui/controls';

const sports = ['Soccer', 'Basketball', 'Football', 'Track', 'Swimming', 'Tennis'];

/** @typedef {{welcome: import('react').ReactNode}} AccountProps */
/** @typedef {'player' | 'coach'} Role */
/** @typedef {{name: string, joinCode?: string}} Team */

/** @param {AccountProps} props */
function AccountFlow({ welcome }) {
  const { authorize, clearSession, getCredentials, isLoading, user } = useAuth0();
  const [role, setRole] = useState(/** @type {Role | null} */ (null));
  const [selectedRole, setSelectedRole] = useState(/** @type {Role} */ ('player'));
  const [loadState, setLoadState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [sport, setSport] = useState('');
  const [goal, setGoal] = useState('');
  const [teamInput, setTeamInput] = useState('');
  const [team, setTeam] = useState(/** @type {Team | null} */ (null));
  const [finished, setFinished] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const subject = user?.sub;

  useEffect(() => {
    let active = true;
    if (!subject) return undefined;

    async function restore() {
      try {
        const savedRole = await loadAccount(getCredentials);
        if (!active) return;
        if (savedRole) {
          const [{ data }, existingTeam] = await Promise.all([
            loadPreferences(getCredentials), loadTeam(getCredentials),
          ]);
          if (!active) return;
          setRole(savedRole);
          setTeam(existingTeam);
          setSport(data.selectedSport || '');
          if (Number.isInteger(data.trainingGoalMinutes)) {
            setGoal(String(data.trainingGoalMinutes));
            setFinished(sports.includes(data.selectedSport) && data.trainingGoalMinutes > 0);
          }
        }
        setLoadState('ready');
      } catch {
        if (active) setLoadState('error');
      }
    }

    restore();
    return () => { active = false; };
  }, [getCredentials, refresh, subject]);

  const run = useCallback(async (/** @type {() => Promise<unknown>} */ action, /** @type {string} */ fallback) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await action();
    } catch (error) {
      const cancelled = error instanceof Error && 'code' in error && /cancel/i.test(String(error.code));
      if (!cancelled) setNotice(error instanceof Error && 'status' in error ? error.message : fallback);
    } finally {
      setBusy(false);
    }
  }, [busy]);

  /** @param {boolean} signUp */
  const login = (signUp) => run(
    () => authorize({
      audience: authAudience,
      scope: 'openid profile email offline_access',
      additionalParameters: signUp ? { screen_hint: 'signup' } : { prompt: 'login' },
    }, authOptions),
    'Sign-in could not be completed. Try again.',
  );

  const logout = () => run(
    () => clearSession({}, authOptions),
    'Sign-out could not be completed. Try again.',
  );

  function submitRole() {
    run(async () => {
      const confirmedRole = await enrollAccount(getCredentials, selectedRole);
      setRole(confirmedRole);
    }, 'Could not save your role. Try again.');
  }

  function submitSetup() {
    const minutes = Number(goal);
    if (!sports.includes(sport) || !/^\d+$/.test(goal) || minutes < 1 || minutes > 10080) {
      setNotice('Choose a sport and enter a weekly goal from 1 to 10,080 minutes.');
      return;
    }
    if (role === 'player' && teamInput.trim() && !/^[A-Z0-9]{6}$/i.test(teamInput.trim())) {
      setNotice('Enter a six-character team code, or leave it blank to join later.');
      return;
    }
    if (!role) return;
    run(async () => {
      const savedTeam = await completeSetup(getCredentials, { role, sport, minutes, teamInput: teamInput.trim() });
      setTeam(savedTeam);
      setTeamInput('');
      setFinished(true);
    }, 'Could not finish setup. Try again.');
  }

  const message = notice ? <Notice>{notice}</Notice> : null;
  const signOut = <Button kind="plain" label="Sign out" disabled={busy} onPress={logout} />;
  if (isLoading || (user && loadState === 'loading')) return <Loading label="Loading account" />;
  if (!user) {
    return <>
      {welcome}
      <View style={{ gap: 12 }}>
        <Button label="Create account" disabled={busy} onPress={() => login(true)} />
        <Button kind="soft" label="Sign in" disabled={busy} onPress={() => login(false)} />
        {message}
      </View>
    </>;
  }
  if (loadState === 'error') {
    return <Prompt title="Your account didn’t load" detail="Check your connection, then try again.">
      <Button label="Try again" disabled={busy} onPress={() => {
        setLoadState('loading');
        setRefresh((value) => value + 1);
      }} />
      {signOut}{message}
    </Prompt>;
  }
  if (!role) {
    return <View style={{ gap: 22, paddingTop: 90 }}>
      <Text accessibilityRole="header" style={type.display}>How will you use OPTIMICSE?</Text>
      <Segments options={/** @type {const} */ (['player', 'coach'])} value={selectedRole} onChange={setSelectedRole} disabled={busy}
        labels={{ player: 'I’m a player', coach: 'I’m a coach' }} />
      <Text style={type.body}>{selectedRole === 'player'
        ? 'Log sessions, check in each day, and follow the plan your coach sets. Your sessions stay private unless you share them.'
        : 'Build four-week training blocks, invite your team with a code, and see the sessions players share.'}</Text>
      <Button label={`Continue as a ${selectedRole}`} disabled={busy} onPress={submitRole} />
      <Text style={type.small}>Your role is saved to your account and can’t be switched in the app.</Text>
      {signOut}{message}
    </View>;
  }
  if (!finished) {
    const coach = role === 'coach';
    const minutes = Number(goal) || 0;
    return <View style={{ gap: 28, paddingTop: 40 }}>
      <Text accessibilityRole="header" style={type.display}>Set up your training</Text>
      <View style={{ gap: 10 }}>
        <Text style={type.heading}>Main sport</Text>
        <Choices wrap options={sports} value={sport} onChange={setSport} disabled={busy} />
      </View>
      <View style={{ gap: 6 }}>
        <Text style={type.heading}>Weekly goal</Text>
        <Slider label="Weekly training minutes" min={15} max={900} step={15} value={minutes} disabled={busy} onChange={(value) => setGoal(String(value))} />
        <Field label="Minutes each week" placeholder="180" value={goal} onChangeText={setGoal} keyboardType="number-pad" maxLength={5} editable={!busy} />
      </View>
      {team ? <Text style={type.body}>You’re on {team.name}.</Text>
        : <Field label={coach ? 'Team name (optional)' : 'Team code (optional)'} placeholder={coach ? 'Northside U18' : 'ABC123'}
          hint={coach ? 'You can also create a team later in Plan.' : 'Your coach has this code. You can also join later in Plan.'}
          value={teamInput} onChangeText={setTeamInput} autoCapitalize={coach ? 'words' : 'characters'} autoCorrect={coach}
          maxLength={coach ? 80 : 6} editable={!busy} />}
      {message}
      <Button label="Finish setup" disabled={busy} onPress={submitSetup} />
      {signOut}
    </View>;
  }
  return <HomeDashboard role={role} initialSport={sport} initialMinutes={Number(goal)} initialTeam={team} getCredentials={getCredentials} />;
}

/** @param {AccountProps} props */
export default function AccountEntry(props) {
  const { user } = useAuth0();
  return <AccountFlow key={user?.sub || 'signed-out'} {...props} />;
}

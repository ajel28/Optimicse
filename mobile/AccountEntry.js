import { useEffect, useState, useCallback } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import HomeDashboard from './src/HomeDashboard';
import {
  authAudience, authClientId, authDomain, authOptions, completeSetup,
  enrollAccount, loadAccount, loadPreferences, loadTeam,
} from './account-api';

const sports = ['Soccer', 'Basketball', 'Football', 'Track', 'Swimming', 'Tennis'];

/** @typedef {{styles: typeof import('./App').styles, colors: typeof import('./App').colors, welcome: import('react').ReactNode}} AccountProps */
/** @typedef {'player' | 'coach'} Role */
/** @typedef {{name: string, joinCode?: string}} Team */

/** @param {AccountProps} props */
function AccountFlow({ styles, colors, welcome }) {
  const { authorize, clearSession, getCredentials, isLoading, user } = useAuth0();
  const [role, setRole] = useState(/** @type {Role | null} */ (null));
  const [selectedRole, setSelectedRole] = useState(/** @type {Role | null} */ (null));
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
    if (!selectedRole) return;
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

  /** @param {string} label @param {() => void} action */
  const button = (label, action, disabled = busy) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={action} style={[styles.accountButton, disabled && styles.disabled]}>
      <Text style={styles.accountButtonLabel}>{label}</Text>
    </Pressable>
  );

  const signOut = user && button('Sign out', logout);
  let panel;
  if (isLoading || (user && loadState === 'loading')) {
    panel = <Text style={styles.description}>Loading account…</Text>;
  } else if (!user) {
    panel = <>
      <Text accessibilityRole="header" style={styles.featureTitle}>Your account</Text>
      <Text style={styles.description}>Sign in with your OptimiCSe account or create one to get started.</Text>
      {button('Sign in', () => login(false))}
      {button('Create account', () => login(true))}
    </>;
  } else if (loadState === 'error') {
    panel = <>
      <Text style={styles.description}>Could not load your OptimiCSe account.</Text>
      {button('Try again', () => {
        setLoadState('loading');
        setRefresh((value) => value + 1);
      })}
      {signOut}
    </>;
  } else if (!role) {
    panel = <>
      <Text accessibilityRole="header" style={styles.featureTitle}>How will you use OptimiCSe?</Text>
      <Text style={styles.description}>Choose your account role. It’s saved when you continue.</Text>
      <View style={styles.choiceRow}>
        {/** @type {Role[]} */ (['player', 'coach']).map((choice) => (
          <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ checked: selectedRole === choice }}
            onPress={() => setSelectedRole(choice)} disabled={busy}
            style={[styles.choice, selectedRole === choice && styles.selectedChoice]}>
            <Text style={styles.choiceText}>{choice === 'player' ? 'Player' : 'Coach'}</Text>
          </Pressable>
        ))}
      </View>
      {button('Continue', submitRole, busy || !selectedRole)}
      {signOut}
    </>;
  } else if (!finished) {
    const coach = role === 'coach';
    const teamLabel = coach ? 'Team name (optional)' : 'Team code (optional)';
    panel = <>
      <Text accessibilityRole="header" style={styles.featureTitle}>Set up your {role} account</Text>
      <Text style={styles.description}>Choose your main sport and a weekly training goal.</Text>
      <View style={styles.choiceRow}>
        {sports.map((name) => (
          <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: sport === name }}
            onPress={() => setSport(name)} disabled={busy} style={[styles.choice, sport === name && styles.selectedChoice]}>
            <Text style={styles.choiceText}>{name}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.description}>Weekly training minutes</Text>
      <TextInput accessibilityLabel="Weekly training minutes" placeholder="For example, 180"
        placeholderTextColor={colors.muted} value={goal} onChangeText={setGoal}
        keyboardType="number-pad" maxLength={5} editable={!busy} style={styles.input} />
      {team ? <Text style={styles.description}>Team: {team.name}</Text> : <>
        <Text style={styles.description}>{teamLabel}</Text>
        <TextInput accessibilityLabel={teamLabel} placeholder={coach ? 'Create a team now or later' : 'Join a team now or later'}
          placeholderTextColor={colors.muted} value={teamInput} onChangeText={setTeamInput}
          autoCapitalize={coach ? 'words' : 'characters'} autoCorrect={coach}
          maxLength={coach ? 80 : 6} editable={!busy} style={styles.input} />
      </>}
      {button('Finish setup', submitSetup)}
      {signOut}
    </>;
  } else {
    return <>
      <HomeDashboard
        styles={styles}
        colors={colors}
        role={role}
        initialSport={sport}
        initialMinutes={Number(goal)}
        initialTeam={team}
        getCredentials={getCredentials}
      />
      <View style={styles.statusCard}>
        {signOut}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.errorText}>{notice}</Text> : null}
      </View>
    </>;
  }

  return <>
    {!user && !isLoading && welcome}
    <View style={styles.statusCard}>
      {panel}
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.errorText}>{notice}</Text> : null}
    </View>
  </>;
}

/** @param {AccountProps} props */
function AccountSession(props) {
  const { user } = useAuth0();
  return <AccountFlow key={user?.sub || 'signed-out'} {...props} />;
}

/** @param {AccountProps} props */
export default function AccountEntry(props) {
  const { styles, welcome } = props;
  if (!authDomain || !authClientId || !authAudience) {
    return <>{welcome}<View style={styles.statusCard}>
      <Text accessibilityRole="header" style={styles.featureTitle}>Your account</Text>
      <Text style={styles.description}>Sign-in is unavailable in this build.</Text>
    </View></>;
  }
  return <AccountSession {...props} />;
}

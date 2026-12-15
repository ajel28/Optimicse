import { useState } from 'react';
import { Alert, Share, Text, TextInput, View } from 'react-native';
import { colors, styles } from '../App';
import { PlanAction } from './PlanControls';
import { memberName, sports, type Member, type Role, type SharedSession, type Team } from './plan-model';

export type TeamAction =
  | { type: 'create'; name: string; sport: string }
  | { type: 'join'; code: string }
  | { type: 'leave' }
  | { type: 'regenerate' }
  | { type: 'remove'; sub: string };

const confirm = (title: string, detail: string, label: string, onPress: () => void) =>
  Alert.alert(title, detail, [{ text: 'Cancel', style: 'cancel' }, { text: label, style: 'destructive', onPress }]);

export default function TeamPanel({ role, team, roster, shared, disabled, planDirty, onAction }: {
  role: Role;
  team: Team | null;
  roster: Member[];
  shared: SharedSession[] | null;
  disabled: boolean;
  planDirty: boolean;
  onAction: (action: TeamAction) => Promise<boolean>;
}) {
  const [name, setName] = useState('');
  const [sport, setSport] = useState(sports[0]);
  const [code, setCode] = useState('');

  if (!team) return <View style={styles.statusCard}>
    <Text accessibilityRole="header" style={styles.featureTitle}>{role === 'coach' ? 'Create your team' : 'Join your team'}</Text>
    {role === 'coach' ? <>
      <Text style={styles.description}>Team name</Text>
      <TextInput accessibilityLabel="Team name" editable={!disabled} value={name} onChangeText={setName}
        placeholder="Team name" placeholderTextColor={colors.muted} maxLength={80} style={styles.input} />
      <Text style={styles.description}>Team sport</Text>
      <View style={styles.choiceRow}>
        {sports.map(value => <PlanAction key={value} label={value} disabled={disabled} selected={sport === value}
          onPress={() => setSport(value)} />)}
      </View>
      <PlanAction primary label="Create team" disabled={disabled || !name.trim()}
        onPress={async () => { if (await onAction({ type: 'create', name: name.trim(), sport })) setName(''); }} />
    </> : <>
      <Text style={styles.description}>Enter the six-character code from your coach to see assigned sessions.</Text>
      <TextInput accessibilityLabel="Team code" placeholder="Team code" placeholderTextColor={colors.muted}
        editable={!disabled} value={code} onChangeText={value => setCode(value.toUpperCase())}
        autoCapitalize="characters" autoCorrect={false} maxLength={6} style={styles.input} />
      <PlanAction primary label="Join team" disabled={disabled || !/^[A-Z0-9]{6}$/.test(code)}
        onPress={async () => { if (await onAction({ type: 'join', code })) setCode(''); }} />
    </>}
  </View>;

  return <View style={styles.statusCard}>
    <Text accessibilityRole="header" style={styles.featureTitle}>{team.name}</Text>
    <Text style={styles.description}>{team.sport}</Text>
    {role === 'coach' ? <>
      {team.joinCode && <>
        <Text selectable style={styles.description}>Join code: {team.joinCode}</Text>
        <View style={styles.choiceRow}>
          <PlanAction label="Share join code" disabled={disabled} onPress={() => {
            void Share.share({ message: 'Join ' + team.name + ' in OptimiCSe with code ' + team.joinCode + '.' })
              .catch(() => Alert.alert('Couldn’t open sharing', 'Select the join code to copy it.'));
          }} />
          <PlanAction label="Regenerate code" disabled={disabled} onPress={() => confirm('Regenerate the join code?',
            'The current invite code will stop working.', 'Regenerate', () => { void onAction({ type: 'regenerate' }); })} />
        </View>
      </>}
      <Text accessibilityRole="header" style={styles.featureTitle}>Roster · {roster.length}</Text>
      {roster.map((member, index) => {
        const player = memberName(member, index);
        const sessions = shared?.filter(session => session.playerSub === member.sub);
        return <View key={member.sub} style={styles.feature}>
          <Text style={styles.featureTitle}>{player}</Text>
          {member.position ? <Text style={styles.description}>{member.position}</Text> : null}
          {sessions && <Text style={styles.description}>{sessions.length} shared sessions · {sessions.reduce((minutes, session) => minutes + session.duration, 0)} min</Text>}
          <PlanAction label="Remove player" accessibilityLabel={'Remove ' + player} disabled={disabled || planDirty}
            onPress={() => confirm('Remove ' + player + '?', 'This removes the player from your roster and deletes their individual plans for this team.',
              'Remove', () => { void onAction({ type: 'remove', sub: member.sub }); })} />
        </View>;
      })}
      {!roster.length && <Text style={styles.description}>Share the join code to add players.</Text>}
      {shared?.some(session => session.archived) && <>
        <Text accessibilityRole="header" style={styles.featureTitle}>Previously shared sessions</Text>
        {shared.filter(session => session.archived).map(session =>
          <Text key={JSON.stringify([session.playerSub, session.id])} style={styles.description}>
            {session.playerName} · {session.date} · {session.sport} · {session.duration} min
          </Text>)}
      </>}
      {planDirty && <Text style={styles.description}>Save or discard your plan changes before removing a player.</Text>}
    </> : <PlanAction label="Leave team" disabled={disabled} onPress={() => confirm('Leave ' + team.name + '?',
      'Your coach keeps sessions already shared with this team. Future sessions won’t be shared with this team after you leave.', 'Leave', () => { void onAction({ type: 'leave' }); })} />}
  </View>;
}

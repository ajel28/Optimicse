import { useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import { memberName, sports, type Member, type Role, type SharedSession, type Team } from './plan-model';
import { shortDate } from './dates';
import { colors, fonts, type } from './theme';
import { Button, Choices, Field, IconButton, Pane, ui } from './ui/controls';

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

  if (!team) return <Pane>
    <Text accessibilityRole="header" style={type.title}>{role === 'coach' ? 'Create your team' : 'Join your team'}</Text>
    {role === 'coach' ? <>
      <Text style={type.body}>You’ll get a code to share with players, then you can plan their training.</Text>
      <Field label="Team name" editable={!disabled} value={name} onChangeText={setName} placeholder="Northside U18" maxLength={80} />
      <Choices wrap options={sports} value={sport} onChange={setSport} disabled={disabled} />
      <Button label="Create team" disabled={disabled || !name.trim()}
        onPress={async () => { if (await onAction({ type: 'create', name: name.trim(), sport })) setName(''); }} />
    </> : <>
      <Text style={type.body}>Your coach has a six-character code. Joining lets you see the sessions they plan for you.</Text>
      <Field label="Team code" placeholder="ABC123" editable={!disabled} value={code} onChangeText={value => setCode(value.toUpperCase())}
        autoCapitalize="characters" autoCorrect={false} maxLength={6} style={panel.code} />
      <Button label="Join team" disabled={disabled || !/^[A-Z0-9]{6}$/.test(code)}
        onPress={async () => { if (await onAction({ type: 'join', code })) setCode(''); }} />
    </>}
  </Pane>;

  const archived = shared?.filter(session => session.archived) || [];
  return <View style={{ gap: 16 }}>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={type.title}>{team.name}</Text>
      <Text style={type.body}>{team.sport}{role === 'coach' ? `, ${roster.length} ${roster.length === 1 ? 'player' : 'players'}` : ''}</Text>
    </View>
    {role === 'coach' ? <>
      {team.joinCode && <Pane>
        <View style={ui.between}>
          <View style={{ flexShrink: 1 }}><Text style={type.small}>Join code</Text><Text selectable accessibilityLabel={'Join code ' + team.joinCode.split('').join(' ')} style={panel.joinCode}>{team.joinCode}</Text></View>
          <IconButton icon="share" label="Share join code" disabled={disabled} tint={colors.primary} onPress={() => {
            void Share.share({ message: 'Join ' + team.name + ' in OPTIMICSE with code ' + team.joinCode + '.' })
              .catch(() => Alert.alert('Couldn’t open sharing', 'Select the join code to copy it.'));
          }} />
        </View>
        <Button kind="plain" label="Get a new code" disabled={disabled} onPress={() => confirm('Replace the join code?',
          'The current code will stop working.', 'Replace', () => { void onAction({ type: 'regenerate' }); })} />
      </Pane>}
      <View>{roster.map((member, index) => {
        const player = memberName(member, index);
        const sessions = shared?.filter(session => session.playerSub === member.sub);
        return <View key={member.sub} style={panel.member}>
          <View style={panel.initial}><Text style={[type.strong, { color: colors.primary }]}>{player[0].toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={type.strong}>{player}</Text>
            <Text style={type.small}>{[member.position, sessions && `${sessions.length} shared, ${sessions.reduce((minutes, session) => minutes + session.duration, 0)} min`].filter(Boolean).join(', ')}</Text>
          </View>
          <IconButton icon="close" label={'Remove ' + player} disabled={disabled || planDirty} tint={colors.faint}
            onPress={() => confirm('Remove ' + player + '?', 'This removes the player from your roster and deletes their individual plans for this team.',
              'Remove', () => { void onAction({ type: 'remove', sub: member.sub }); })} />
        </View>;
      })}</View>
      {!roster.length && <Text style={type.body}>Share the join code to add players.</Text>}
      {planDirty && roster.length > 0 && <Text style={type.small}>Save or discard your plan changes before removing a player.</Text>}
      {archived.length > 0 && <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={type.heading}>From players who left</Text>
        {archived.map(session => <View key={JSON.stringify([session.playerSub, session.id])} style={ui.between}>
          <Text style={[type.body, { flexShrink: 1 }]}>{session.playerName}, {shortDate(session.date)}, {session.sport}</Text><Text style={type.strong}>{session.duration} min</Text>
        </View>)}
      </View>}
    </> : <Button kind="danger" label="Leave team" disabled={disabled} onPress={() => confirm('Leave ' + team.name + '?',
      'Your coach keeps sessions already shared with this team. Future sessions won’t be shared with this team after you leave.', 'Leave', () => { void onAction({ type: 'leave' }); })} />}
  </View>;
}

const panel = StyleSheet.create({
  code: { fontFamily: fonts.display, fontSize: 22, letterSpacing: 6 },
  joinCode: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 40, letterSpacing: 4 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderColor: colors.glassEdge },
  initial: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softStrong },
});

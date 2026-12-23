import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { localDate } from '../training-api';
import { addDays, fromKey, mondayOf, shortDate } from './dates';
import { colors, fonts, intensityColor, radius, type } from './theme';
import { Button, Choices, Field, IconButton, Notice, Segments, ui } from './ui/controls';
import Touch from './ui/Touch';
import { applyTemplate } from '../plan-templates';
import Templates from './Templates';
import {
  dateFor, days, formatDate, intensities, isMonday, memberName, newPlan, planItems, weeks,
  type BlockPlan, type Day, type Intensity, type Member, type SharedSession, type Week,
} from './plan-model';

const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
type Slot = { week: Week; day: Day };
const same = (a: Slot | null, b: Slot) => a?.week === b.week && a.day === b.day;

function slotFor(plan: BlockPlan, date: string): Slot | null {
  for (const week of weeks) for (const day of days) if (dateFor(plan.startDate, week, day) === date) return { week, day };
  return null;
}

/** The whole four-week block at once. Color is intensity, an outline is an open day. */
function Board({ plan, slot, onSlot, intensityAt, doneAt, moving, disabled }: {
  plan: BlockPlan; slot: Slot | null; onSlot: (slot: Slot) => void; intensityAt: (slot: Slot) => Intensity | undefined;
  doneAt?: (date: string) => number; moving?: Slot | null; disabled?: boolean;
}) {
  const today = localDate();
  return <View style={{ gap: 8 }}>
    <View style={board.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={board.week} />{letters.map((letter, index) => <Text key={index} style={[type.small, board.letter]}>{letter}</Text>)}
    </View>
    {weeks.map(week => <View key={week} style={board.row}>
      <View style={board.week}>
        <Text style={[type.strong, { color: week === plan.activeWeek ? colors.primary : colors.faint }]}>{week}</Text>
      </View>
      {days.map(day => {
        const at = { week, day };
        const intensity = intensityAt(at);
        const date = dateFor(plan.startDate, week, day);
        const chosen = same(slot, at);
        const done = date && doneAt ? doneAt(date) : 0;
        const target = Boolean(moving) && !intensity;
        return <Touch key={day} disabled={disabled || (Boolean(moving) && !target && !same(moving!, at))} onPress={() => onSlot(at)}
          accessibilityLabel={[`Week ${week}, ${formatDate(date) || day}`, intensity ? intensity + ' session' : 'no session', done ? done + ' completed' : '', target ? 'move here' : ''].filter(Boolean).join(', ')}
          accessibilityState={{ selected: chosen }}
          style={[board.cell, intensity && { backgroundColor: intensityColor[intensity], borderColor: 'transparent' }, target && board.target, chosen && board.chosen]}>
          <Text maxFontSizeMultiplier={1.2} style={[type.label, { color: intensity ? colors.onPrimary : date === today ? colors.primary : colors.faint, fontFamily: date === today ? fonts.bold : fonts.medium }]}>
            {date ? Number(date.slice(8)) : ''}</Text>
          {done > 0 && <View style={[board.done, { backgroundColor: intensity ? colors.onPrimary : colors.text }]} />}
        </Touch>;
      })}
    </View>)}
  </View>;
}

/** Which audience and day the coach has open. The workspace holds it, so saving doesn't lose their place. */
export type EditorFocus = { scope: string; slot: Slot | null };
type CoachEditorProps = {
  focus: EditorFocus;
  onFocus: (focus: EditorFocus) => void;
  initialPlan: BlockPlan | null;
  roster: Member[];
  shared: SharedSession[] | null;
  disabled: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (plan: BlockPlan, baseline?: string) => Promise<BlockPlan | null>;
};

export function CoachPlanEditor({ focus, onFocus, initialPlan, roster, shared, disabled, onDirty, onSave }: CoachEditorProps) {
  const [draft, setDraft] = useState(() => initialPlan || newPlan());
  const [baseline, setBaseline] = useState(initialPlan?.updatedAt);
  const [dirty, setDirty] = useState(false);
  const { scope } = focus;
  const slot = focus.slot || slotFor(draft, localDate()) || { week: draft.activeWeek, day: 'mon' as const };
  const [moving, setMoving] = useState<Slot | null>(null);
  const [validation, setValidation] = useState('');
  const { week, day } = slot;
  const selectedScope = roster.some(member => member.sub === scope) ? scope : '';
  const isScoped = (item: { playerSub?: string }) => (item.playerSub || '') === selectedScope;
  const scopedIn = (target: Week) => planItems(draft, target).filter(isScoped);
  const entryAt = (at: Slot) => scopedIn(at.week).find(item => item.day === at.day);
  const entry = entryAt(slot);
  const activeMember = roster.find(member => member.sub === selectedScope);
  const audience = activeMember ? memberName(activeMember, roster.indexOf(activeMember)) : 'the whole team';

  function edit(next: BlockPlan) {
    setDraft(next);
    setDirty(true);
    onDirty(true);
    setValidation('');
  }

  function setIntensity(intensity: Intensity) {
    const rest = planItems(draft, week).filter(item => item.day !== day || !isScoped(item));
    edit({ ...draft, sessions: { ...draft.sessions, [week]: [...rest, { day, intensity, ...(selectedScope && { playerSub: selectedScope }) }] } });
  }

  function removeSession() {
    edit({ ...draft, sessions: { ...draft.sessions, [week]: planItems(draft, week).filter(item => item.day !== day || !isScoped(item)) } });
  }

  function pick(target: Slot) {
    const item = moving && entryAt(moving);
    if (moving && item && !entryAt(target)) {
      const sessions = { ...draft.sessions, [moving.week]: planItems(draft, moving.week).filter(other => other.day !== moving.day || !isScoped(other)) };
      sessions[target.week] = [...planItems({ ...draft, sessions }, target.week), { ...item, day: target.day }];
      edit({ ...draft, sessions });
    }
    setMoving(null);
    onFocus({ scope, slot: target });
  }

  function copyWeek() {
    if (week === 1) return;
    const previous = scopedIn((week - 1) as Week);
    Alert.alert('Copy week ' + (week - 1) + ' into week ' + week + '?', 'This replaces the sessions for ' + audience + ' in week ' + week + '.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Copy', onPress: () => {
        edit({ ...draft, sessions: { ...draft.sessions, [week]: [...planItems(draft, week).filter(item => !isScoped(item)), ...previous] } });
        setMoving(null);
      } },
    ]);
  }

  async function save() {
    const title = draft.title.trim();
    if (!title || !isMonday(draft.startDate)) {
      setValidation(title ? 'Move the start date to a Monday.' : 'Give the block a name.');
      return;
    }
    const saved = await onSave({ ...draft, title }, baseline);
    if (saved) {
      setDraft(saved);
      setBaseline(saved.updatedAt);
      setDirty(false);
      onDirty(false);
      setValidation('');
    }
  }

  const date = dateFor(draft.startDate, week, day);
  const completedOn = (key: string) => shared?.filter(item => item.date.slice(0, 10) === key && (!selectedScope || item.playerSub === selectedScope)).length || 0;
  const completed = completedOn(date);
  const start = isMonday(draft.startDate) ? draft.startDate : mondayOf(draft.startDate || localDate());
  return <View style={{ gap: 22 }}>
    {roster.length > 0 && <Choices options={['', ...roster.map(member => member.sub)]} value={selectedScope} disabled={disabled}
      labels={{ '': 'Whole team', ...Object.fromEntries(roster.map((member, index) => [member.sub, memberName(member, index)])) }}
      onChange={value => { onFocus({ scope: value, slot }); setMoving(null); }} />}
    <Board plan={draft} slot={slot} onSlot={pick} moving={moving} disabled={disabled} intensityAt={at => entryAt(at)?.intensity} doneAt={completedOn} />

    <Animated.View key={week + day} entering={FadeIn.duration(200)} style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={type.heading}>{formatDate(date) || 'Week ' + week}</Text>
        <Text style={type.body}>{moving ? 'Tap an open day to move this session there.'
          : (entry ? 'Session for ' : 'No session for ') + audience + (completed ? `. ${completed} completed and shared.` : '.')}</Text>
      </View>
      {moving ? <Button kind="soft" label="Cancel move" onPress={() => setMoving(null)} /> : entry ? <>
        <Segments options={intensities} value={entry.intensity} disabled={disabled} tone={intensityColor}
          labels={{ light: 'Light', moderate: 'Moderate', hard: 'Hard' }} onChange={setIntensity} />
        <View style={ui.row}>
          <Button grow kind="soft" label="Move" accessibilityLabel="Move session" disabled={disabled} onPress={() => setMoving(slot)} />
          <Button grow kind="danger" label="Remove" accessibilityLabel="Remove session" disabled={disabled} onPress={removeSession} />
        </View>
      </> : <Button kind="soft" icon="plus" label="Add session" disabled={disabled} onPress={() => setIntensity('moderate')} />}
      {week > 1 && !moving && <Button kind="plain" label={`Copy week ${week - 1} into week ${week}`} disabled={disabled} onPress={copyWeek} />}
    </Animated.View>

    <Templates plan={draft} disabled={disabled} onUse={template => { edit(applyTemplate(draft, template)); setMoving(null); }} />

    <View style={{ gap: 18 }}>
      <Field label="Block name" editable={!disabled} value={draft.title} maxLength={100} onChangeText={title => edit({ ...draft, title })} />
      <View style={ui.between}>
        <View style={{ flex: 1 }}><Text style={type.label}>Starts</Text><Text style={type.heading}>{shortDate(draft.startDate)}</Text></View>
        <IconButton icon="back" label="Start one week earlier" disabled={disabled} onPress={() => edit({ ...draft, startDate: addDays(start, -7) })} />
        <IconButton icon="forward" label="Start one week later" disabled={disabled} onPress={() => edit({ ...draft, startDate: addDays(start, 7) })} />
      </View>
      <View style={{ gap: 7 }}>
        <Text style={type.label}>Current week for players</Text>
        <Segments options={['1', '2', '3', '4'] as const} value={String(draft.activeWeek) as '1' | '2' | '3' | '4'} disabled={disabled}
          labels={{ 1: 'Week 1', 2: 'Week 2', 3: 'Week 3', 4: 'Week 4' }}
          onChange={value => { if (Number(value) !== draft.activeWeek) edit({ ...draft, activeWeek: Number(value) as Week }); }} />
      </View>
    </View>
    {validation ? <Notice>{validation}</Notice> : null}
    <Button label={dirty || !initialPlan ? 'Save training block' : 'Saved'} disabled={disabled || (!dirty && Boolean(initialPlan))} onPress={() => void save()} />
  </View>;
}

export function PlayerPlan({ plan, day, onDay }: { plan: BlockPlan | null; day: string; onDay: (day: string) => void }) {
  if (!plan) return <View style={{ gap: 4 }}>
    <Text accessibilityRole="header" style={type.heading}>No training block yet</Text>
    <Text style={type.body}>It will show up here as soon as your coach publishes one.</Text>
  </View>;
  const end = dateFor(plan.startDate, 4, 'sun');
  const short = (key: string) => key ? fromKey(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
  return <View style={{ gap: 14 }}>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={type.title}>{plan.title}</Text>
      <Text style={type.body}>Week {plan.activeWeek} of 4, {short(plan.startDate)} to {short(end)}</Text>
    </View>
    <Board plan={plan} slot={slotFor(plan, day)} onSlot={at => onDay(dateFor(plan.startDate, at.week, at.day))}
      intensityAt={at => { const items = planItems(plan, at.week).filter(item => item.day === at.day); return items[items.length - 1]?.intensity; }} />
    <View style={board.key}>{intensities.map(intensity => <View key={intensity} style={board.keyItem}>
      <View style={[board.swatch, { backgroundColor: intensityColor[intensity] }]} /><Text style={type.small}>{intensity[0].toUpperCase() + intensity.slice(1)}</Text>
    </View>)}</View>
  </View>;
}

const board = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  week: { width: 18 },
  letter: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, height: 46, borderRadius: radius.control - 2, borderWidth: 2, borderColor: colors.glassEdge, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  target: { borderStyle: 'dashed', borderColor: colors.primary },
  chosen: { borderColor: colors.text },
  done: { width: 14, height: 3, borderRadius: 2, marginTop: 2 },
  key: { flexDirection: 'row', gap: 18 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  swatch: { width: 12, height: 12, borderRadius: 4 },
});

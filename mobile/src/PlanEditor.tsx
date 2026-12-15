import { useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { styles } from '../App';
import { PlanAction, WeekPicker } from './PlanControls';
import {
  dateFor, days, formatDate, intensities, isMonday, memberName, newPlan, planItems,
  type BlockPlan, type Day, type Intensity, type Member, type SharedSession, type Week,
} from './plan-model';

type CoachEditorProps = {
  initialPlan: BlockPlan | null;
  roster: Member[];
  shared: SharedSession[] | null;
  disabled: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (plan: BlockPlan, baseline?: string) => Promise<BlockPlan | null>;
};

export function CoachPlanEditor({ initialPlan, roster, shared, disabled, onDirty, onSave }: CoachEditorProps) {
  const [draft, setDraft] = useState(() => initialPlan || newPlan());
  const [baseline, setBaseline] = useState(initialPlan?.updatedAt);
  const [dirty, setDirty] = useState(false);
  const [scope, setScope] = useState('');
  const [moving, setMoving] = useState<Day | null>(null);
  const [validation, setValidation] = useState('');
  const week = draft.activeWeek;
  const selectedScope = roster.some(member => member.sub === scope) ? scope : '';
  const items = planItems(draft, week);
  const isScoped = (item: { playerSub?: string }) => (item.playerSub || '') === selectedScope;
  const scoped = items.filter(isScoped);
  const activeMember = roster.find(member => member.sub === selectedScope);

  function edit(next: BlockPlan) {
    setDraft(next);
    setDirty(true);
    onDirty(true);
    setValidation('');
  }

  function editItems(next: typeof items) {
    edit({ ...draft, sessions: { ...draft.sessions, [week]: next } });
  }

  function setIntensity(day: Day, intensity: Intensity) {
    const rest = items.filter(item => item.day !== day || !isScoped(item));
    editItems([...rest, { day, intensity, ...(selectedScope && { playerSub: selectedScope }) }]);
  }

  function moveSession(from: Day, to: Day) {
    if (scoped.some(item => item.day === to)) return;
    editItems(items.map(item => item.day === from && isScoped(item) ? { ...item, day: to } : item));
    setMoving(null);
  }

  function copyWeek() {
    if (week === 1) return;
    const previous = planItems(draft, (week - 1) as Week).filter(isScoped);
    Alert.alert('Copy the previous week?', 'This replaces the sessions for the selected audience in this week.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Copy', onPress: () => { editItems([...items.filter(item => !isScoped(item)), ...previous]); setMoving(null); } },
    ]);
  }

  async function save() {
    const title = draft.title.trim();
    if (!title || !isMonday(draft.startDate)) {
      setValidation('Enter a title and a Monday start date in YYYY-MM-DD format.');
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

  return <View style={styles.statusCard}>
    <Text accessibilityRole="header" style={styles.featureTitle}>Four-week training block</Text>
    <Text style={styles.description}>Schedule the whole team or one player. Save the block to share your changes.</Text>
    <Text style={styles.description}>Block title</Text>
    <TextInput accessibilityLabel="Block title" editable={!disabled} value={draft.title} maxLength={100}
      onChangeText={title => edit({ ...draft, title })} style={styles.input} />
    <Text style={styles.description}>Monday start date</Text>
    <TextInput accessibilityLabel="Monday start date in year-month-day format" editable={!disabled}
      value={draft.startDate} maxLength={10} autoCorrect={false} keyboardType="numbers-and-punctuation"
      onChangeText={startDate => edit({ ...draft, startDate })} style={styles.input} />
    <Text style={styles.description}>Planning week</Text>
    <WeekPicker week={week} disabled={disabled} onChange={activeWeek => {
      setMoving(null);
      if (activeWeek !== week) edit({ ...draft, activeWeek });
    }} />
    <Text style={styles.description}>Plan audience</Text>
    <View style={styles.choiceRow}>
      <PlanAction label="Whole team" selected={!selectedScope} disabled={disabled} onPress={() => { setScope(''); setMoving(null); }} />
      {roster.map((member, index) => <PlanAction key={member.sub} label={memberName(member, index)}
        selected={member.sub === selectedScope} disabled={disabled} onPress={() => { setScope(member.sub); setMoving(null); }} />)}
    </View>
    <PlanAction label="Copy previous week" disabled={disabled || week === 1} onPress={copyWeek} />
    {days.map(day => {
      const entry = scoped.find(item => item.day === day);
      const date = dateFor(draft.startDate, week, day);
      const completed = shared?.filter(item => item.date.slice(0, 10) === date
        && (!selectedScope || item.playerSub === selectedScope)).length;
      const dayLabel = formatDate(date) || day.toUpperCase();
      return <View key={day} style={styles.feature}>
        <Text accessibilityRole="header" style={styles.featureTitle}>{dayLabel}</Text>
        {entry ? <>
          <View style={styles.choiceRow}>
            {intensities.map(intensity => <PlanAction key={intensity} label={intensity}
              accessibilityLabel={dayLabel + ' ' + intensity + ' intensity'}
              selected={entry.intensity === intensity} disabled={disabled}
              onPress={() => setIntensity(day, intensity)} />)}
          </View>
          <View style={styles.choiceRow}>
            <PlanAction label={moving === day ? 'Cancel move' : 'Move session'} disabled={disabled}
              onPress={() => setMoving(moving === day ? null : day)} />
            <PlanAction label="Remove session" disabled={disabled} onPress={() => {
              editItems(items.filter(item => item.day !== day || !isScoped(item)));
              if (moving === day) setMoving(null);
            }} />
          </View>
          {moving === day && <View style={styles.choiceRow}>
            {days.filter(target => !scoped.some(item => item.day === target)).map(target =>
              <PlanAction key={target} label={'Move to ' + target} disabled={disabled}
                onPress={() => moveSession(day, target)} />)}
            {scoped.length === days.length && <Text style={styles.description}>Every day already has a session.</Text>}
          </View>}
        </> : <PlanAction label="Add session" accessibilityLabel={'Add session on ' + dayLabel}
          disabled={disabled} onPress={() => setIntensity(day, 'moderate')} />}
        {Boolean(completed) && <Text style={styles.description}>{completed} completed and shared</Text>}
      </View>;
    })}
    <Text style={styles.description}>{scoped.length} planned for {activeMember ? memberName(activeMember, roster.indexOf(activeMember)) : 'the whole team'}</Text>
    {validation ? <Text accessibilityLiveRegion="polite" style={styles.errorText}>{validation}</Text> : null}
    <PlanAction primary label="Save training block" disabled={disabled || (!dirty && Boolean(initialPlan))}
      onPress={() => void save()} />
  </View>;
}

export function PlayerPlan({ plan }: { plan: BlockPlan | null }) {
  const [selectedWeek, setSelectedWeek] = useState<Week | null>(null);
  if (!plan) return <View style={styles.statusCard}><Text style={styles.description}>Your coach hasn’t published a plan yet.</Text></View>;
  const week = selectedWeek ?? plan.activeWeek;
  const items = planItems(plan, week);
  return <View style={styles.statusCard}>
    <Text accessibilityRole="header" style={styles.featureTitle}>{plan.title}</Text>
    <WeekPicker week={week} onChange={setSelectedWeek} />
    {items.length ? days.filter(day => items.some(item => item.day === day)).map(day =>
      <View key={day} style={styles.feature}>
        <Text accessibilityRole="header" style={styles.featureTitle}>{formatDate(dateFor(plan.startDate, week, day)) || day.toUpperCase()}</Text>
        {items.filter(item => item.day === day).map((item, index) =>
          <Text key={index} style={styles.description}>{item.intensity} intensity</Text>)}
      </View>) : <Text style={styles.description}>No sessions scheduled for this week.</Text>}
  </View>;
}

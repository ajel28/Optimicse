import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, type } from './theme';
import { Button, Field, IconButton, Meter, Notice, Pane, Segments, ui } from './ui/controls';
import Sheet from './ui/Sheet';

const keys = ['calories', 'protein', 'carbs', 'fat'] as const;
const units = {calories:'kcal', protein:'g', carbs:'g', fat:'g'};
const names = {calories:'Calories', protein:'Protein', carbs:'Carbs', fat:'Fat'};
const mealSlots = ['Breakfast','Lunch','Dinner','Snacks'] as const;
type Metric = typeof keys[number];
type Numbers = Partial<Record<Metric, number>>;
type Item = Numbers & {name: string};
export type MealPlan = { targets?: Numbers; meals?: {slot: string; items: Item[]}[] };

export default function Nutrition({ plan, disabled, save }: {plan?: MealPlan; disabled: boolean; save: (p: MealPlan) => Promise<boolean>}) {
  const [slot, setSlot] = useState<typeof mealSlots[number]>('Breakfast');
  const [form,setForm] = useState<'item'|'targets'>('item');
  const [open,setOpen] = useState(false);
  const [name,setName] = useState('');
  const [values,setValues] = useState<Partial<Record<Metric,string>>>({});
  const [error,setError] = useState('');
  const slots = plan?.meals || [];
  const items = slots.find(s => s.slot === slot)?.items || [];
  const total = (key: Metric) => slots.reduce((sum,s) => sum + s.items.reduce((n,i) => n + Number(i[key] || 0),0),0);
  function start(next: 'item'|'targets') {
    setForm(next); setOpen(true); setError(''); setName('');
    setValues(next === 'targets' ? Object.fromEntries(keys.map(k => [k,String(plan?.targets?.[k] ?? '')])) : {});
  }
  function replaceItems(next: Item[]) {
    return {...plan, meals: slots.some(s => s.slot === slot) ? slots.map(s => s.slot === slot ? {...s, items: next} : s) : [...slots, {slot,items:next}]};
  }
  async function commit() {
    const numbers = Object.fromEntries(keys.map(k => [k, Number(values[k] || 0)]));
    if ((form === 'item' && (!name.trim() || !values.calories?.trim())) || Object.values(numbers).some(n => !Number.isFinite(n) || n < 0)) {
      setError('Enter a food name and calories for a meal. All quantities must be zero or greater.'); return;
    }
    const next = form === 'targets' ? {...plan, targets:numbers} : replaceItems([...items,{name:name.trim(),...numbers}]);
    if (await save(next)) setOpen(false);
    else setError('Couldn’t save this. Close the form and reload your data.');
  }
  return <View style={{gap: 26}}>
    <Pane style={{gap: 16}}>
      <View style={ui.between}><Text accessibilityRole="header" style={type.title}>Today’s targets</Text><Button kind="plain" label="Edit" accessibilityLabel="Edit targets" disabled={disabled} onPress={() => start('targets')} /></View>
      {keys.map(k => { const goal = plan?.targets?.[k]; return <View key={k} style={{gap: 7}}>
        <View style={ui.between}><Text style={type.strong}>{names[k]}</Text><Text style={type.body}>{total(k)}{goal ? ' of ' + goal : ''} {units[k]}</Text></View>
        <Meter label={names[k]} value={goal ? total(k) / goal : 0} />
      </View>; })}
    </Pane>
    <View style={{gap: 14}}>
      <Text accessibilityRole="header" style={type.title}>Meals</Text>
      <Segments options={mealSlots} value={slot} onChange={setSlot} />
      <View>{items.map((item,i) => <View key={slot+i} style={meal.item}>
        <Text style={[type.strong, {flex: 1}]}>{item.name}</Text><Text style={type.body}>{item.calories || 0} kcal</Text>
        <IconButton icon="close" label={'Remove ' + item.name} tint={colors.faint} disabled={disabled} onPress={() => void save(replaceItems(items.filter((_,j) => j !== i)))} />
      </View>)}</View>
      {items.length === 0 && <Text style={type.body}>Nothing added for {slot.toLowerCase()} yet.</Text>}
      <Button kind="soft" icon="plus" label={'Add to ' + slot.toLowerCase()} disabled={disabled} onPress={() => start('item')} />
    </View>
    <Sheet open={open} title={form === 'targets' ? 'Daily targets' : 'Add to ' + slot.toLowerCase()} onClose={() => setOpen(false)}>
      {form === 'item' && <Field label="Food name" maxLength={120} value={name} onChangeText={setName} placeholder="Oats with banana" />}
      <View style={meal.grid}>{keys.map(k => <View key={k} style={meal.cell}>
        <Field label={`${names[k]} (${units[k]})`} value={values[k] || ''} onChangeText={v => setValues(old => ({...old,[k]:v}))} keyboardType="decimal-pad" placeholder="0" />
      </View>)}</View>
      {error ? <Notice>{error}</Notice> : null}
      <Button label={form === 'targets' ? 'Save targets' : 'Add food'} disabled={disabled} onPress={() => void commit()} />
    </Sheet>
  </View>;
}

const meal = StyleSheet.create({
  item: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderColor: colors.glassEdge },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { flexGrow: 1, flexBasis: '45%' },
});

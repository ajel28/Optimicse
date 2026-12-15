import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { colors, styles } from '../App';

const keys = ['calories', 'protein', 'carbs', 'fat'] as const;
const units = {calories:'kcal', protein:'g', carbs:'g', fat:'g'};
type Metric = typeof keys[number];
type Numbers = Partial<Record<Metric, number>>;
type Item = Numbers & {name: string};
export type MealPlan = { targets?: Numbers; meals?: {slot: string; items: Item[]}[] };

export default function Nutrition({ plan, disabled, save }: {plan?: MealPlan; disabled: boolean; save: (p: MealPlan) => Promise<boolean>}) {
  const [slot, setSlot] = useState('Breakfast');
  const [form,setForm] = useState<'item'|'targets'|null>(null);
  const [name,setName] = useState('');
  const [values,setValues] = useState<Partial<Record<Metric,string>>>({});
  const [error,setError] = useState('');
  const slots = plan?.meals || [];
  const items = slots.find(s => s.slot === slot)?.items || [];
  const total = (key: Metric) => slots.reduce((sum,s) => sum + s.items.reduce((n,i) => n + Number(i[key] || 0),0),0);
  function open(next: 'item'|'targets') {
    setForm(next); setError(''); setName('');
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
    if (await save(next)) setForm(null);
  }
  function button(title:string, action:()=>void, selected=false, inactive=false) {
    return <Pressable key={title} accessibilityRole="button" disabled={inactive} onPress={action} style={[styles.choice,selected && styles.selectedChoice,inactive && styles.disabled]}>
      <Text style={styles.choiceText}>{title}</Text></Pressable>;
  }
  return <View>
    <View style={styles.statusCard}><Text accessibilityRole="header" style={styles.featureTitle}>Daily nutrition targets</Text>
      {keys.map(k => <Text key={k} style={styles.description}>{k[0].toUpperCase()+k.slice(1)} · {total(k)} / {plan?.targets?.[k] ?? '—'} {units[k]}</Text>)}
      {button('Edit targets',()=>open('targets'),false,disabled)}
    </View>
    <View style={styles.statusCard}><Text accessibilityRole="header" style={styles.featureTitle}>Meal schedule</Text>
      <View style={styles.choiceRow}>{['Breakfast','Lunch','Dinner','Snacks'].map(s => button(s,()=>{setSlot(s);setForm(null);},s===slot))}</View>
      {items.length === 0 && <Text style={styles.description}>No items for {slot.toLowerCase()} yet.</Text>}
      {items.map((item,i) => <View key={slot+i} style={styles.feature}><Text style={styles.featureTitle}>{item.name}</Text><Text style={styles.description}>{item.calories || 0} kcal</Text>
        {button('Remove '+item.name,()=>void save(replaceItems(items.filter((_,j)=>j!==i))),false,disabled)}</View>)}
      {button('Add food',()=>open('item'),false,disabled)}
    </View>
    {form && <View style={styles.statusCard}><Text style={styles.featureTitle}>{form==='targets'?'Edit daily targets':'Add to '+slot}</Text>
      {form==='item' && <><Text style={styles.description}>Food name</Text><TextInput accessibilityLabel="Food name" maxLength={120} value={name} onChangeText={setName} style={styles.input} /></>}
      {keys.map(k => <View key={k}><Text style={styles.description}>{k} ({units[k]})</Text><TextInput accessibilityLabel={k} value={values[k] || ''} onChangeText={v=>setValues(old=>({...old,[k]:v}))} keyboardType="decimal-pad" style={styles.input} placeholder="0" placeholderTextColor={colors.muted}/></View>)}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <View style={styles.choiceRow}>{button('Save',()=>void commit(),true,disabled)}{button('Cancel',()=>setForm(null))}</View>
    </View>}
  </View>;
}

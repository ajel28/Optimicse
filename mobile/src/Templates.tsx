import { useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { countSessions, loadTemplates, templateSessions, updateTemplates, type Template } from '../plan-templates';
import type { BlockPlan } from './plan-model';
import { colors, type } from './theme';
import { Button, Field, IconButton, Notice, ui } from './ui/controls';
import Sheet from './ui/Sheet';
import { thud } from './ui/Touch';

const sessionCount = (count: number) => count + (count === 1 ? ' session' : ' sessions');

/** Saves a block to reuse, or fills the open draft from a saved one. Nothing reaches players until the coach saves the block. */
export default function Templates({ plan, disabled, onUse }: { plan: BlockPlan; disabled: boolean; onUse: (template: Template) => void }) {
  const { getCredentials } = useAuth0();
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const lock = useRef(false);
  const count = countSessions({ sessions: templateSessions(plan) });

  async function run(action: () => Promise<Template[]>) {
    if (lock.current) return false;
    lock.current = true; setBusy(true); setNote('');
    try { setTemplates(await action()); return true; }
    catch (error) { setNote(error instanceof Error ? error.message : 'Couldn’t connect. Try again.'); return false; }
    finally { lock.current = false; setBusy(false); }
  }
  const load = () => void run(() => loadTemplates(getCredentials));
  function show() {
    setName(plan.title);
    setOpen(true);
    load();
  }
  async function save() {
    const template: Template = { id: 'template-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2), name: name.trim(), sessions: templateSessions(plan) };
    if (await run(() => updateTemplates(getCredentials, current => [template, ...current]))) { thud(); setName(''); }
  }
  function use(template: Template) {
    const apply = () => { onUse(template); setOpen(false); };
    if (!count) { apply(); return; }
    Alert.alert(`Use ${template.name}?`, 'This replaces the whole-team sessions in all four weeks of your draft. Sessions for individual players stay.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Replace', onPress: apply },
    ]);
  }
  function remove(template: Template) {
    Alert.alert(`Delete ${template.name}?`, 'Training blocks you already made from it stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void run(() => updateTemplates(getCredentials, current => current.filter(item => item.id !== template.id))) },
    ]);
  }

  return <>
    <Button kind="soft" label="Templates" disabled={disabled} onPress={show} />
    <Sheet open={open} title="Templates" busy={busy} onClose={() => setOpen(false)}>
      {!templates && busy && <Text style={type.body}>Loading templates…</Text>}
      {!templates && !busy && <Button kind="plain" icon="refresh" label="Try again" onPress={load} />}
      {templates?.length === 0 && <Text style={type.body}>Save a block you like, then start your next one from it.</Text>}
      {templates && templates.length > 0 && <View>{templates.map(template => <View key={template.id} style={[ui.row, ui.line, { paddingVertical: 10 }]}>
        <View style={{ flex: 1 }}><Text style={type.strong}>{template.name}</Text><Text style={type.small}>{sessionCount(countSessions(template))} over four weeks</Text></View>
        <Button kind="soft" label="Use" accessibilityLabel={'Use ' + template.name} disabled={busy} onPress={() => use(template)} />
        <IconButton icon="close" label={'Delete ' + template.name} tint={colors.faint} disabled={busy} onPress={() => remove(template)} />
      </View>)}</View>}
      {templates && <View style={{ gap: 12 }}>
        <Field label="Save this block as a template" value={name} maxLength={100} editable={!busy} onChangeText={setName} placeholder="Preseason build"
          hint={count ? `Keeps its ${sessionCount(count)} for the whole team, not dates or individual players.` : 'Add a session for the whole team first.'} />
        <Button label="Save template" disabled={busy || !count || !name.trim()} onPress={() => void save()} />
      </View>}
      {note ? <Notice>{note}</Notice> : null}
    </Sheet>
  </>;
}

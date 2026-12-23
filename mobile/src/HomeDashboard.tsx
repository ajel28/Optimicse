import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { loadPreferences, loadTeam, loadWeeklyPlan } from '../account-api';
import { loadSharedTraining, localDate, type CheckIn as Wellness, type TrainingSession } from '../training-api';
import CheckIn from './CheckIn';
import { addDays, dayTitle, duration, mondayOf } from './dates';
import DayAgenda from './DayAgenda';
import { dayMarks, markFor, nextPlanned } from './day-marks';
import LogSession from './LogSession';
import OptoPanel from './OptoPanel';
import { memberName, type BlockPlan, type Member } from './plan-model';
import { useScene } from './Scene';
import { colors, intensityColor, type } from './theme';
import { Button, Loading, Meter, Notice, Pane, ui } from './ui/controls';
import Icon from './ui/Icon';
import Touch from './ui/Touch';
import useLiveUpdates from './useLiveUpdates';
import WeeklyTrend from './WeeklyTrend';
import WeekRibbon from './WeekRibbon';

type Team = { id?: string; name: string; joinCode?: string };
type HomeData = {
  shareNewSession: boolean;
  history: TrainingSession[]; team: Team | null; membership?: { id: string; name: string }; roster: Member[];
  plan: BlockPlan | null; wellness: Wellness | null; sport: string; goal: number;
};
type Props = {
  role: 'player' | 'coach';
  initialSport: string;
  initialMinutes: number;
  initialTeam: Team | null;
  getCredentials: Parameters<typeof loadPreferences>[0];
};

export default function HomeDashboard({ role, initialSport, initialMinutes, initialTeam, getCredentials }: Props) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [logging, setLogging] = useState({ open: false, key: 0 });
  const [checking, setChecking] = useState({ open: false, key: 0 });
  // A form keeps the records it opened with, so refreshing waits until it closes.
  const editing = logging.open || checking.open;
  const liveVersion = useLiveUpdates(!editing);
  const [stale, setStale] = useState(false);
  const { day, setDay } = useScene();
  const coach = role === 'coach';

  useFocusEffect(useCallback(() => {
    if (editing) return;
    let active = true;
    async function refresh() {
      const [{ data: preferences }, team, plan] = await Promise.all([
        loadPreferences(getCredentials),
        loadTeam(getCredentials),
        // The plan and shared sessions add to this screen. Losing them shouldn't hide the rest.
        loadWeeklyPlan(getCredentials).catch(() => null),
      ]);
      const history = coach ? (team?.id ? await loadSharedTraining(getCredentials, team.id).catch(() => []) : []) : preferences.sessions ?? [];
      if (!active) return;
      setError(false);
      setStale(false);
      const membership = preferences.team;
      setData({
        shareNewSession: !!membership && preferences.defaultVisibility === 'shared' && preferences.settings?.sharingTeamId === membership.id,
        history, team, plan, membership, roster: preferences.roster ?? [],
        wellness: (preferences.wellness ?? []).find((row: Wellness) => row.date === localDate()) ?? null,
        sport: preferences.selectedSport || initialSport,
        goal: preferences.trainingGoalMinutes ?? initialMinutes,
      });
    }
    void refresh().catch(() => { if (active) setError(true); });
    return () => { active = false; };
  // `attempt` refetches after a save or an explicit retry, `liveVersion` when the server reports a change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, coach, editing, getCredentials, initialMinutes, initialSport, liveVersion]));

  const marks = useMemo(() => dayMarks(data?.plan, data?.history ?? []), [data]);
  const team = data ? data.team : initialTeam;
  const sport = data?.sport ?? initialSport;
  const again = () => { setError(false); setAttempt(value => value + 1); };
  const today = localDate();
  const monday = mondayOf(today);
  const minutes = Array.from({ length: 7 }, (_, index) => markFor(marks, addDays(monday, index)).minutes).reduce((sum, value) => sum + value, 0);
  const next = nextPlanned(marks, today);
  const nextItems = next ? markFor(marks, next).planned : [];
  const nextItem = nextItems[nextItems.length - 1];

  let headline = 'Your team';
  if (coach) headline = team?.name || 'Create your team';
  else if (data) headline = data.goal <= 0 ? duration(minutes) + ' this week' : minutes >= data.goal ? 'Weekly goal met' : duration(data.goal - minutes) + ' to go';
  const summary = coach
    ? (team ? (minutes ? `Players shared ${duration(minutes)} of training this week.` : 'No training shared yet this week.') : 'Start a team in Plan to share training blocks with players.')
    : data && data.goal > 0 ? `${duration(minutes)} of your ${duration(data.goal)} goal this week` : `${sport} this week`;
  const whoFor = (sub: string | undefined) => {
    if (!coach) return sub ? 'you' : 'the team';
    const index = data?.roster.findIndex(member => member.sub === sub) ?? -1;
    return !sub ? 'the whole team' : index < 0 ? 'one player' : memberName(data!.roster[index], index);
  };

  if (!data && !error) return <Loading label="Loading your training" />;
  return <>
    <View style={home.hero}>
      <Text accessibilityRole="header" style={type.display}>{headline}</Text>
      <Text style={[type.body, { color: colors.text }]}>{summary}</Text>
      {!coach && data && data.goal > 0 && <Meter label="Weekly training goal" value={minutes / data.goal} />}
    </View>
    {error && <View style={{ gap: 4 }}><Notice>{data ? 'Couldn’t refresh. Showing your last update.' : 'Your training didn’t load. Check your connection.'}</Notice><Button kind="plain" icon="refresh" label="Try again" onPress={again} /></View>}

    {data && (!coach || team) && <View style={{ gap: 20 }}>
      <WeekRibbon day={day} onChange={setDay} marks={marks} />
      <DayAgenda day={day} marks={marks} whoFor={whoFor} empty={coach ? 'Nothing planned or shared.' : day > today ? 'Nothing planned yet.' : 'Nothing logged.'}>
        {markFor(marks, day).sessions > 0 && <Text style={type.body}>
          {markFor(marks, day).sessions} {markFor(marks, day).sessions === 1 ? 'session' : 'sessions'} {coach ? 'shared' : 'logged'}
        </Text>}
      </DayAgenda>
    </View>}

    {coach ? <View style={home.actions}>
      <Button grow icon="plan" label={team ? 'Edit the plan' : 'Create a team'} onPress={() => router.navigate('/plan')} />
      {team && <Button grow kind="soft" icon="training" label="Sessions" onPress={() => router.navigate('/training')} />}
    </View> : data && <View style={home.actions}>
      <Button grow icon="plus" label="Log session" onPress={() => setLogging(value => ({ open: true, key: value.key + 1 }))} />
      <Button grow kind="soft" icon={data.wellness ? 'check' : 'heart'} disabled={stale} label={data.wellness ? 'Checked in' : 'Check in'} accessibilityLabel={data.wellness ? 'Update today’s check-in' : 'Check in today'}
        onPress={() => setChecking(value => ({ open: true, key: value.key + 1 }))} />
    </View>}

    {next && nextItem && <Touch accessibilityLabel={`Next planned session, ${dayTitle(next, today)}, ${nextItem.intensity}. Open the plan.`}
      onPress={() => { setDay(next); router.navigate('/plan'); }}>
      <Pane style={ui.row}>
        <View style={[home.next, { backgroundColor: intensityColor[nextItem.intensity] }]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.small}>Next planned session</Text>
          <Text style={type.heading}>{dayTitle(next, today)}, {nextItem.intensity}</Text>
        </View>
        <Icon name="forward" />
      </Pane>
    </Touch>}

    {data && (!coach || team) && <WeeklyTrend sessions={data.history} day={day} onChange={setDay} />}
    <OptoPanel key={`${attempt}:${role}:${team?.id || team?.name || ''}:${sport}`} coach={coach} hasTeam={Boolean(team)} getCredentials={getCredentials} />

    {data && !coach && <>
      <LogSession key={'log' + logging.key} open={logging.open} shareNewSession={data.shareNewSession} original={null} sport={sport} team={data.membership} date={day <= today ? day : today}
        onSaved={() => { setStale(true); setLogging(value => ({ ...value, open: false })); again(); }} onCancel={() => setLogging(value => ({ ...value, open: false }))} />
      <CheckIn key={'check' + checking.key} open={checking.open} original={data.wellness}
        close={() => { setStale(true); setChecking(value => ({ ...value, open: false })); again(); }} />
    </>}
  </>;
}

const home = StyleSheet.create({
  hero: { gap: 12, paddingTop: 150 },
  actions: { flexDirection: 'row', gap: 10 },
  next: { width: 8, alignSelf: 'stretch', borderRadius: 4 },
});

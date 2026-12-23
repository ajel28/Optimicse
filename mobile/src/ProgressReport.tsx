import { useState } from 'react';
import { Alert, Share, Text, View } from 'react-native';
import { comparison, personalBests, reportText, trainingReport } from '../progress';
import { localDate, type TrainingSession } from '../training-api';
import { duration, shortDate } from './dates';
import { type } from './theme';
import { Button, Meter, Segments, ui } from './ui/controls';
import Sheet from './ui/Sheet';

export default function ProgressReport({ sessions, goal }: { sessions: TrainingSession[]; goal: number }) {
  const [open, setOpen] = useState(false);
  const [weeks, setWeeks] = useState<'4' | '12'>('4');
  const today = localDate();
  const report = trainingReport(sessions, goal, Number(weeks), today);
  const main = report.sports[0]?.sport;
  const compared = comparison(report);
  function share() {
    const message = reportText(report, main ? personalBests(sessions, main, today) : [], main || '');
    Share.share({ message }).catch(() => Alert.alert('Couldn’t open sharing', 'Try again.'));
  }
  return <>
    <Button kind="soft" label="Progress report" onPress={() => setOpen(true)} />
    <Sheet open={open} title="Progress report" onClose={() => setOpen(false)}>
      <Segments options={['4', '12'] as const} value={weeks} onChange={setWeeks} labels={{ 4: '4 weeks', 12: '12 weeks' }} />
      <View style={{ gap: 4 }}>
        <Text style={type.small}>{shortDate(report.from)} to {shortDate(report.to)}</Text>
        <Text style={type.display}>{duration(report.minutes)}</Text>
        <Text style={type.body}>{report.sessions} {report.sessions === 1 ? 'session' : 'sessions'}{compared ? '. ' + compared + '.' : ''}</Text>
      </View>
      {goal > 0 && <View style={{ gap: 8 }}>
        <Text style={type.strong}>Weekly goal met in {report.goalWeeks} of {weeks} weeks</Text>
        <Meter label="Weeks that met your goal" value={report.goalWeeks / report.weeks} />
      </View>}
      {report.sports.length > 1 && <View style={{ gap: 8 }}>{report.sports.map(item => <View key={item.sport} style={ui.between}>
        <Text style={type.body}>{item.sport}</Text><Text style={type.strong}>{duration(item.minutes)}</Text>
      </View>)}</View>}
      <Button icon="share" label="Share report" disabled={!report.sessions} onPress={share} />
      <Text style={type.small}>Shares these totals and your {main ? main.toLowerCase() + ' ' : ''}bests as text. Notes and check-ins stay private.</Text>
    </Sheet>
  </>;
}

import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, styles } from '../App';
type Session = {date:string;duration:number};
export default function WeeklyTrend({sessions}: {sessions:Session[]}) {
  const [selected,setSelected]=useState(7);
  const monday=new Date();
  monday.setHours(0,0,0,0);
  monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  const weeks=Array.from({length:8},(_,i)=>{
    const start=new Date(monday);start.setDate(start.getDate()-(7-i)*7);
    const end=new Date(start);end.setDate(end.getDate()+7);
    const rows=sessions.filter(s=>{const day=new Date(s.date.slice(0,10)+'T00:00:00');return day>=start && day<end;});
    return {label:start.toLocaleDateString(undefined,{month:'short',day:'numeric'}),minutes:rows.reduce((n,s)=>n+s.duration,0),count:rows.length};
  });
  const peak=Math.max(1,...weeks.map(w=>w.minutes));
  const current=weeks[selected];
  return <View style={styles.statusCard}><Text accessibilityRole="header" style={styles.featureTitle}>Eight-week training trend</Text>
    <View style={{flexDirection:'row',gap:4,marginVertical:8}}>{weeks.map((w,i)=>
      <Pressable key={w.label} accessibilityRole="button" accessibilityLabel={'Week of '+w.label+', '+w.minutes+' minutes'} accessibilityState={{selected:selected===i}}
        onPress={()=>setSelected(i)} style={{flex:1,height:60,justifyContent:'flex-end'}}>
        <View style={{height:Math.max(3,Math.round(w.minutes/peak*60)),backgroundColor:selected===i?colors.primary:colors.border,borderRadius:4}}/>
      </Pressable>)}</View>
    <Text style={styles.description}>Week of {current.label} · {current.count} {current.count===1?'session':'sessions'} · {current.minutes} min</Text>
  </View>;
}

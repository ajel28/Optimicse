import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, styles } from '../App';
import { dateFor, planItems, weeks, type BlockPlan } from './plan-model';
import { PlanAction } from './PlanControls';

export type Logged = {date:string; duration:number; sport?:string};
function key(d:Date) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export default function Calendar({plan,logged}: {plan:BlockPlan|null;logged:Logged[]|null}) {
  const [day,setDay]=useState(()=>new Date());
  const year=day.getFullYear(), month=day.getMonth();
  const offset=(new Date(year,month,1).getDay()+6)%7;
  const length=new Date(year,month+1,0).getDate();
  const events=new Map<string,string[]>();
  function add(date:string,label:string){events.set(date,[...(events.get(date)||[]),label]);}
  if(plan) for(const week of weeks) for(const item of planItems(plan,week)) add(dateFor(plan.startDate,week,item.day),'Planned · '+item.intensity+' intensity');
  for(const s of logged||[]) add(s.date.slice(0,10),'Logged · '+(s.sport || 'Training')+' · '+s.duration+' min');
  const selected=key(day);
  function move(direction:number){setDay(new Date(year,month+direction,Math.min(day.getDate(),new Date(year,month+direction+1,0).getDate())));}
  return <View style={styles.statusCard}><Text accessibilityRole="header" style={styles.featureTitle}>Training calendar</Text>
    <Text accessibilityLiveRegion="polite" style={styles.featureTitle}>{day.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</Text>
    <View style={styles.choiceRow}><PlanAction label="Previous" accessibilityLabel="Previous month" onPress={()=>move(-1)}/><PlanAction label="Today" onPress={()=>setDay(new Date())}/><PlanAction label="Next" accessibilityLabel="Next month" onPress={()=>move(1)}/></View>
    <View style={{flexDirection:'row'}}>{['M','T','W','T','F','S','S'].map((w,i)=><Text key={i} style={[styles.description,{flex:1,textAlign:'center'}]}>{w}</Text>)}</View>
    {Array.from({length:Math.ceil((offset+length)/7)},(_,row)=><View key={row} style={{flexDirection:'row'}}>
      {Array.from({length:7},(_,col)=>{const n=row*7+col-offset+1;
        if(n<1||n>length)return <View key={col} style={{flex:1}}/>;
        const d=new Date(year,month,n),id=key(d),count=events.get(id)?.length||0;
        return <Pressable key={col} accessibilityRole="button" accessibilityLabel={id+', '+count+' events'} accessibilityState={{selected:selected===id}} onPress={()=>setDay(d)}
          style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:selected===id?colors.primary:'transparent'}}>
          <Text style={{color:selected===id?colors.base:colors.text,fontWeight:'600'}}>{n}</Text>
          <View style={{height:4,width:4,marginTop:2,borderRadius:2,backgroundColor:count?(selected===id?colors.base:colors.primary):'transparent'}}/>
        </Pressable>;})}</View>)}
    <Text accessibilityRole="header" style={styles.featureTitle}>{day.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</Text>
    {(events.get(selected)||[]).map((line,i)=><Text key={i} style={styles.description}>{line}</Text>)}
    {!events.has(selected)&&<Text style={styles.description}>No sessions for this day.</Text>}
    {logged===null&&<Text style={styles.description}>Logged sessions couldn’t be loaded. Refresh the plan to try again.</Text>}
  </View>;
}

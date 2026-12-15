import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';
import { loadAccount, loadPreferences } from '../account-api';
import AccountPreferences from './AccountPreferences';
import { colors, styles } from '../App';
import { PlanAction } from './PlanControls';

export default function ProfileWorkspace() {
  const {user,isLoading}=useAuth0();
  if(isLoading)return <ActivityIndicator color={colors.primary}/>;
  if(!user?.sub)return <Link href="/" style={styles.retryLabel}>Go to Home to sign in</Link>;
  return <SignedProfile key={user.sub}/>;
}
function SignedProfile() {
  const {getCredentials}=useAuth0();
  const [version,setVersion]=useState(0);
  const [data,setData]=useState<{name:string;photo:string;bio:string;position:string;sport:string;role:string;team:string;goal:number}|null>(null);
  const [error,setError]=useState(false);
  useFocusEffect(useCallback(()=>{
    let active=true;
    setError(false);
    Promise.all([loadAccount(getCredentials),loadPreferences(getCredentials)]).then(([role,{data:d}])=>{
      if(!active)return;
      const p=d.profile||{};
      setData({name:[p.firstName,p.lastName].filter(Boolean).join(' ') || p.username || 'Your profile',photo:p.photo,bio:p.bio,position:p.position,sport:d.selectedSport,role,team:d.team?.name,goal:d.trainingGoalMinutes});
    }).catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
    // Refresh the summary after a save or an explicit retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[getCredentials,version]));
  if(error)return <View><Text style={styles.description}>Couldn’t load your profile.</Text><PlanAction label="Retry" onPress={()=>setVersion(v=>v+1)}/></View>;
  if(!data)return <ActivityIndicator color={colors.primary}/>;
  return <><View style={styles.statusCard}>
    {data.photo ? <Image source={{uri:data.photo}} style={{width:68,height:68,borderRadius:34}} accessibilityLabel="Profile photo"/> : null}
    <Text style={styles.eyebrow}>{data.role || 'Account'}</Text><Text accessibilityRole="header" style={styles.featureTitle}>{data.name}</Text>
    <Text style={styles.description}>{[data.sport,data.position,data.team].filter(Boolean).join(' · ')}</Text>
    {!!data.bio&&<Text style={styles.description}>{data.bio}</Text>}
    {data.goal!=null&&<Text style={styles.description}>{data.goal} min weekly goal</Text>}
  </View>{data.role ? <AccountPreferences credentials={getCredentials} player={data.role==='player'} saved={()=>setVersion(v=>v+1)} /> : <Link href="/" style={styles.retryLabel}>Finish account setup on Home</Link>}</>;
}

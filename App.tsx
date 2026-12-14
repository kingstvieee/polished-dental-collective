import React,{useState} from 'react';
import {SafeAreaView,Text,Pressable,TextInput,ScrollView,StyleSheet} from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import Arrival from './mobile/src/startup/Arrival';
import {apiRequest} from './mobile/src/access/api';
WebBrowser.maybeCompleteAuthSession();
type Action='register'|'professional-signin'|'request-key'|'employer-signin';
const titles:Record<Action,string>={register:'Professional registration','professional-signin':'Professional sign in','request-key':'Employer access request','employer-signin':'Employer sign in'};
const base=process.env.EXPO_PUBLIC_API_URL||'';
const client=process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID||'';
function Entrance({entry,back}:{entry:Action;back:()=>void}){
 const [request,,promptAsync]=Google.useIdTokenAuthRequest({iosClientId:client,clientId:client});
 const [data,setData]=useState<Record<string,string>>({}),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const registration=entry==='register'||entry==='request-key';
 const fields=entry==='register'?['name','email','profession','jurisdiction','experience']:entry==='request-key'?['practice','address','name','email','authority']:entry==='employer-signin'?['key']:[];
 async function submit(){
 if(fields.some(f=>!data[f]?.trim())){setNotice('Complete all fields.');return}
 setBusy(true);setNotice('');
 try{const auth=await promptAsync();if(auth.type!=='success'||!auth.params.id_token){setNotice('Sign-in not completed.');return}
 const result=await apiRequest(base,'/entrance/'+entry,auth.params.id_token,registration?{profile:data}:{key:data.key});
 setNotice(result.status==='pending'?'Pending owner review. Network locked.':result.access===true?'Identity and membership verified. Portal integration pending.':'Network access locked: '+String(result.status));
 }catch{setNotice('Authentication or submission failed. No access granted.')}finally{setBusy(false)}
 }
 return <ScrollView contentContainerStyle={s.form}><Text style={s.title}>{titles[entry]}</Text>{fields.map(f=><TextInput key={f} accessibilityLabel={f} placeholder={f} placeholderTextColor="#C4CBD2" secureTextEntry={f==='key'} autoCapitalize="none" value={data[f]||''} onChangeText={v=>setData(d=>({...d,[f]:v}))} style={s.input}/>)}<Pressable disabled={!request||busy} style={s.button} onPress={submit}><Text style={s.text}>{busy?'Verifying…':'Continue with Google'}</Text></Pressable><Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text><Pressable style={s.button} onPress={back}><Text style={s.text}>Return to entrance</Text></Pressable></ScrollView>
}
export default function App(){const [entry,setEntry]=useState<Action|null>(null);return <SafeAreaView style={s.root}>{entry?(client&&base.startsWith('https://')?<Entrance key={entry} entry={entry} back={()=>setEntry(null)}/>:<ScrollView contentContainerStyle={s.form}><Text style={s.title}>{titles[entry]}</Text><Text style={s.text}>Secure identity configuration required. Network locked.</Text><Pressable style={s.button} onPress={()=>setEntry(null)}><Text style={s.text}>Return to entrance</Text></Pressable></ScrollView>):<Arrival onAction={setEntry}/>}</SafeAreaView>}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#1A1A1A'},form:{flexGrow:1,justifyContent:'center',padding:24,gap:16},title:{fontSize:28,color:'#C6867B',fontWeight:'700'},text:{color:'#FFFFFF'},input:{borderWidth:1,borderColor:'#B99A56',borderRadius:12,padding:16,color:'#FFFFFF'},button:{backgroundColor:'#665951',padding:16,borderRadius:20,alignItems:'center'}});

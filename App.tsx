import React,{useState} from 'react';
import {SafeAreaView,Text,Pressable,TextInput,View,StyleSheet} from 'react-native';
import Arrival from './mobile/src/startup/Arrival';
type Action='register'|'professional-signin'|'request-key'|'employer-signin';
const titles:Record<Action,string>={register:'Professional registration','professional-signin':'Professional sign in','request-key':'Employer access request','employer-signin':'Employer sign in'};
export default function App(){
 const [entry,setEntry]=useState<Action|null>(null);
 const [email,setEmail]=useState('');
 const [notice,setNotice]=useState('');
 const reset=()=>{setEntry(null);setEmail('');setNotice('')};
 return <SafeAreaView style={s.root}>{entry?<View style={s.form}>
 <Text accessibilityRole="header" style={s.title}>{titles[entry]}</Text>
 <Text style={s.text}>Access is free after approval. Secure account services are not yet configured.</Text>
 <TextInput accessibilityLabel="Email address" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} placeholder="Email address" placeholderTextColor="#C4CBD2" style={s.input}/>
 <Pressable accessibilityRole="button" style={s.button} onPress={()=>setNotice('Account service unavailable. No information has been submitted.')}><Text style={s.text}>Continue</Text></Pressable>
 <Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text>
 <Pressable accessibilityRole="button" onPress={reset} style={s.button}><Text style={s.text}>Return to entrance</Text></Pressable>
 </View>:<Arrival onAction={setEntry}/>}</SafeAreaView>
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#1A1A1A'},form:{flex:1,justifyContent:'center',padding:24,gap:16},title:{fontSize:28,color:'#C6867B',fontWeight:'700'},text:{color:'#FFFFFF'},input:{borderWidth:1,borderColor:'#B99A56',borderRadius:12,padding:16,color:'#FFFFFF'},button:{backgroundColor:'#665951',padding:16,borderRadius:20,alignItems:'center'}});

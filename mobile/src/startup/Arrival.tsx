import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,StyleSheet,AccessibilityInfo,AppState} from 'react-native';
import {startupState} from './sequence';
type Action='register'|'professional-signin'|'request-key'|'employer-signin';
export default function Arrival({onAction}:{onAction:(a:Action)=>void}){
 const [elapsed,setElapsed]=useState(0),[skip,setSkip]=useState(false),[muted,setMuted]=useState(false),[reduced,setReduced]=useState(false);
 useEffect(()=>{AccessibilityInfo.isReduceMotionEnabled().then(setReduced);const a=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced);return()=>a.remove()},[]);
 useEffect(()=>{let start=Date.now();const timer=setInterval(()=>setElapsed(Date.now()-start),100);const sub=AppState.addEventListener('change',s=>{if(s==='active'){start=Date.now();setElapsed(0);setSkip(false)}});return()=>{clearInterval(timer);sub.remove()}},[]);
 const state=startupState(elapsed,{skip,muted,reducedMotion:reduced});
 const button=(label:string,action:Action)=><Pressable accessibilityRole="button" style={s.button} onPress={()=>onAction(action)}><Text style={s.text}>{label}</Text></Pressable>;
 return <View style={[s.root,{backgroundColor:'#1A1A1A'}]}>
 <View pointerEvents="none" style={s.arch}/><View pointerEvents="none" style={s.orbit}/>
 <Text accessibilityLabel="CYNDENTÉ" style={s.brand}><Text style={{color:'#C6867B'}}>CYN</Text><Text style={{color:'#FFFFFF'}}>DENT</Text><Text style={{color:'#C6867B'}}>É</Text></Text><Text style={s.text}>Elite Dental Sourcing Network</Text>
 <Text accessibilityLiveRegion="polite" style={s.stage}>{state.entrancesVisible?'Choose your entrance':state.scene.replace(/-/g,' ')}</Text>
 {state.entrancesVisible&&<><Text style={s.text}>Access is free after approval.</Text><View style={s.row}><View style={s.portal}><Text style={s.gold}>LOCKED</Text><Text style={s.text}>Dental Professionals</Text>{button('Sign Up / Register','register')}{button('Sign In','professional-signin')}</View><View style={s.portal}><Text style={s.gold}>LOCKED</Text><Text style={s.text}>Employers</Text>{button('Request Access Code','request-key')}{button('Sign In / Code','employer-signin')}</View></View></>}
 <View style={s.row}><Pressable accessibilityRole="button" style={s.button} onPress={()=>setSkip(true)}><Text>Skip introduction</Text></Pressable><Pressable accessibilityRole="button" style={s.button} onPress={()=>setMuted(v=>!v)}><Text>{muted?'Unmute':'Mute'}</Text></Pressable></View>
 </View>
}
const s=StyleSheet.create({root:{flex:1,justifyContent:'center',alignItems:'center',padding:16},arch:{position:'absolute',width:'90%',height:'85%',borderWidth:4,borderColor:'#c4cbd2',borderRadius:180},orbit:{position:'absolute',width:'95%',height:100,borderWidth:2,borderColor:'#b99a56',borderRadius:100,transform:[{rotate:'-12deg'}]},brand:{fontSize:38,fontWeight:'900',color:'#101d2c'},gold:{color:'#C6867B',fontWeight:'700'},text:{color:'#FFFFFF',textAlign:'center'},stage:{fontSize:22,margin:24,color:'#FFFFFF'},row:{flexDirection:'row',gap:8,marginTop:16},portal:{flex:1,padding:10,borderRadius:24,borderWidth:2,borderColor:'#b99a56',backgroundColor:'#26201D'},button:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8,marginTop:8,backgroundColor:'#9C8E85',borderRadius:20}});

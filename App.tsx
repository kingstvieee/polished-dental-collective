import React,{useState} from 'react';
import {SafeAreaView,Text,Pressable} from 'react-native';
import Arrival from './mobile/src/startup/Arrival';
export default function App(){const [entry,setEntry]=useState<string|null>(null);return <SafeAreaView style={{flex:1,backgroundColor:'#f5f2eb'}}>{entry?<><Text accessibilityRole="header">{entry}</Text><Text>Network access remains locked until server authentication and approval are configured.</Text><Pressable accessibilityRole="button" onPress={()=>setEntry(null)}><Text>Return to entrance</Text></Pressable></>:<Arrival onAction={setEntry}/>}</SafeAreaView>}

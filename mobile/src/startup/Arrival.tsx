import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Platform, View, Text, Pressable, StyleSheet } from 'react-native';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Asset } from 'expo-asset';
import { introAsset } from './master';

const remote = process.env.EXPO_PUBLIC_CYNDENTE_CINEMATIC_URL;
const source = introAsset === null ? (remote?.startsWith('https://') ? remote : null)
  : Platform.OS === 'web' ? Asset.fromModule(introAsset).uri : introAsset;
export type Action = 'register' | 'professional-signin' | 'request-key' | 'employer-signin';

function Cinematic({ muted, onFinish }: { muted: boolean; onFinish: () => void }) {
  const player = useVideoPlayer(source, instance => {
    instance.loop = false;
    instance.muted = muted;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  useEffect(() => { player.muted = muted; }, [player, muted]);
  useEffect(() => {
    const end = player.addListener('playToEnd', onFinish);
    if (AppState.currentState !== 'background') player.play();
    const app = AppState.addEventListener('change', state => {
      if (state === 'active') player.play();
      else player.pause();
    });
    return () => { end.remove(); app.remove(); };
  }, [player, onFinish]);
  useEffect(() => {
    if (status === 'error') onFinish();
    if (status === 'readyToPlay') return;
    const timeout = setTimeout(onFinish, 8000);
    return () => clearTimeout(timeout);
  }, [status, onFinish]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />;
}

export default function Arrival({ onAction }: { onAction: (action: Action) => void }) {
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [muted, setMuted] = useState(Platform.OS === 'web');
  const [finished, setFinished] = useState(!source);
  const [opacity] = useState(() => new Animated.Value(0));
  const finish = React.useCallback(() => setFinished(true), []);
  useEffect(() => {
    let current = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (current) setReduced(value); },
      () => { if (current) setReduced(true); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      setReduced(value);
      if (value) finish();
    });
    return () => { current = false; subscription?.remove(); };
  }, [finish]);
  useEffect(() => {
    if (reduced) finish();
    if (!finished && !reduced) return;
    if (reduced || reduced === null) {
      opacity.setValue(1);
      return;
    }
    const animation = Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [finished, reduced, opacity, finish]);

  const button = (label: string, action: Action) =>
    <Pressable accessibilityRole="button" style={s.button} onPress={() => onAction(action)}>
      <Text style={s.text}>{label}</Text>
    </Pressable>;
  if (!finished && reduced !== true) {
    return <View style={[s.root, { backgroundColor: '#1A1A1A' }]}>
      {reduced === false && <Cinematic muted={muted} onFinish={finish} />}
      <View style={[s.row, { position: 'absolute', bottom: 24, right: 16 }]}>
        <Pressable accessibilityRole="button" style={s.button} onPress={finish}><Text>Skip introduction</Text></Pressable>
        <Pressable accessibilityRole="button" style={s.button} onPress={() => setMuted(value => !value)}>
          <Text>{muted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
      </View>
    </View>;
  }
  return <View style={[s.root, { backgroundColor: '#1A1A1A' }]}>
    <View pointerEvents="none" style={s.arch} />
    <View pointerEvents="none" style={s.orbit} />
    <Animated.View style={{ opacity, width: '100%', alignItems: 'center' }}>
      <Text accessibilityLabel="CYNDENTÉ" style={s.brand}>
        <Text style={{ color: '#C6867B' }}>CYN</Text><Text style={{ color: '#FFFFFF' }}>DENTE</Text><Text style={{ color: '#C6867B' }}>\u0301</Text>
      </Text>
      <Text style={s.text}>Elite Dental Sourcing Network</Text>
      <Text accessibilityRole="header" style={s.stage}>Choose your entrance</Text>
      <Text style={s.text}>Access is free after approval.</Text>
      <View style={s.row}>
        <View style={s.portal}><Text style={s.gold}>LOCKED</Text><Text style={s.text}>Dental Professionals</Text>
          {button('Sign Up / Register', 'register')}{button('Sign In', 'professional-signin')}</View>
        <View style={s.portal}><Text style={s.gold}>LOCKED</Text><Text style={s.text}>Employers</Text>
          {button('Request Access Code', 'request-key')}{button('Sign In / Code', 'employer-signin')}</View>
      </View>
    </Animated.View>
  </View>;
}
const s = StyleSheet.create({root:{flex:1,justifyContent:'center',alignItems:'center',padding:16},arch:{position:'absolute',width:'90%',height:'85%',borderWidth:4,borderColor:'#c4cbd2',borderRadius:180},orbit:{position:'absolute',width:'95%',height:100,borderWidth:2,borderColor:'#b99a56',borderRadius:100,transform:[{rotate:'-12deg'}]},brand:{fontSize:38,fontWeight:'900',color:'#101d2c'},gold:{color:'#C6867B',fontWeight:'700'},text:{color:'#FFFFFF',textAlign:'center'},stage:{fontSize:22,margin:24,color:'#FFFFFF'},row:{flexDirection:'row',gap:8,marginTop:16},portal:{flex:1,padding:10,borderRadius:24,borderWidth:2,borderColor:'#b99a56',backgroundColor:'#26201D'},button:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8,marginTop:8,backgroundColor:'#9C8E85',borderRadius:20}});

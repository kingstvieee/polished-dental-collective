import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Image, ImageBackground, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Asset } from 'expo-asset';
import { introAsset } from './master';

const ending = require('./assets/CYNDENTE_Entrance.jpg');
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
    const timeout = setTimeout(onFinish, 12000);
    return () => clearTimeout(timeout);
  }, [status, onFinish]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />;
}

function DoorScene({ onAction }: { onAction: (action: Action) => void }) {
  const { width } = useWindowDimensions();
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  // The complete unaltered ending is visible in the foreground, while the same
  // architecture fills the unused portrait space. No letterbox bars or new menu.
  return <View style={s.root}>
    <Image source={ending} resizeMode="cover" blurRadius={14} style={StyleSheet.absoluteFill} />
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.ambient]} />
    <Animated.View style={[s.stage, { width, opacity }]}>
      <ImageBackground source={ending} resizeMode="contain" style={s.stageImage}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enter dental professionals"
          accessibilityHint="Open professional registration and sign in"
          testID="entrance-professionals"
          style={[s.door, s.leftDoor]}
          onPress={() => onAction('register')}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enter employers"
          accessibilityHint="Open employer access request and sign in"
          testID="entrance-employers"
          style={[s.door, s.rightDoor]}
          onPress={() => onAction('request-key')}
        />
      </ImageBackground>
    </Animated.View>
  </View>;
}

export default function Arrival({ onAction }: { onAction: (action: Action) => void }) {
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [muted, setMuted] = useState(Platform.OS === 'web');
  const [finished, setFinished] = useState(!source);
  const finish = React.useCallback(() => setFinished(true), []);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      value => { if (mounted) setReduced(value); },
      () => { if (mounted) setReduced(true); },
    );
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      setReduced(value);
      if (value) finish();
    });
    return () => { mounted = false; subscription?.remove(); };
  }, [finish]);
  useEffect(() => { if (reduced) finish(); }, [reduced, finish]);

  if (!finished && reduced !== true) {
    return <View style={[s.root, { backgroundColor: '#211B19' }]}>
      {reduced === false && <Cinematic muted={muted} onFinish={finish} />}
      <View style={s.playerControls}>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip introduction" onPress={finish} style={s.playerButton}>
          <Text style={s.playerText}>Skip</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Unmute introduction' : 'Mute introduction'} onPress={() => setMuted(value => !value)} style={s.playerButton}>
          <Text style={s.playerText}>{muted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
      </View>
    </View>;
  }
  return <DoorScene onAction={onAction} />;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#D9C5AF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ambient: { backgroundColor: 'rgba(218,190,162,0.12)' },
  stage: { aspectRatio: 1274 / 766, alignSelf: 'center', justifyContent: 'center' },
  stageImage: { width: '100%', height: '100%' },
  door: { position: 'absolute', top: '42%', height: '49%', width: '19%', minWidth: 48, minHeight: 52 },
  leftDoor: { left: '5%' },
  rightDoor: { right: '5%' },
  playerControls: { position: 'absolute', bottom: 38, right: 20, flexDirection: 'row', gap: 12 },
  playerButton: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(26,20,18,0.62)', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,236,211,0.45)' },
  playerText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});

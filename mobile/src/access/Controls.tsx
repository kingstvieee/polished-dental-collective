import React from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, type TextInputProps } from 'react-native';

export function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.button}><Text>{label}</Text></Pressable>;
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor="#655852" {...props} style={styles.input} />;
}

export function Header({ children }: { children: React.ReactNode }) {
  return <Text accessibilityRole="header" style={styles.header}>{children}</Text>;
}

export async function openHttps(url: string) {
  if (new URL(url).protocol !== 'https:') throw Error('Invalid link');
  await Linking.openURL(url);
}

export const styles = StyleSheet.create({
  screen: { padding: 20, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' },
  card: { padding: 16, gap: 8, backgroundColor: '#ffffffdd', borderRadius: 24 },
  input: { backgroundColor: '#ffffffdd', padding: 14, borderRadius: 18, color: '#26201D' },
  button: { backgroundColor: '#9C8E85', minHeight: 44, justifyContent: 'center', padding: 12, borderRadius: 18 },
  header: { color: '#26201D', fontSize: 22, fontWeight: '700' },
});

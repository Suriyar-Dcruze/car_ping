import React from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PressableScale } from './motion';
import { colors, font, gradient } from '../theme';

type Props = { title: string; onPress: () => void; disabled?: boolean; loading?: boolean };

/** Primary action: sky-blue gradient capsule with a glossy top edge. */
export function Button({ title, onPress, disabled, loading }: Props) {
  const off = disabled || loading;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityLabel={title}
      onPress={off ? undefined : onPress}
      disabled={!!off}
      haptic={!off}
      scaleTo={0.97}
      style={[s.wrap, off && { opacity: loading ? 1 : 0.5 }]}
    >
      <LinearGradient colors={gradient.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.btn}>
        <LinearGradient colors={['rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']} style={s.gloss} pointerEvents="none" />
        {loading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={s.text}>{title}</Text>}
      </LinearGradient>
    </PressableScale>
  );
}

const s = StyleSheet.create({
  wrap: { borderRadius: 26, shadowColor: '#0284C7', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  btn: { height: 54, borderRadius: 26, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)' },
  gloss: { position: 'absolute', top: 0, left: 0, right: 0, height: 26 },
  text: { color: colors.onPrimary, fontSize: font.body + 1, fontWeight: '700', letterSpacing: 0.3 },
});

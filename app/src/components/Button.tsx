import React from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { PressableScale } from './motion';
import { colors, font } from '../theme';

type Props = { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; variant?: 'dark' | 'light' | 'soft' };

/** Primary action: full-width white pill with an ink label. `soft` is a translucent glass pill with a white label. */
export function Button({ title, onPress, disabled, loading, variant = 'dark' }: Props) {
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
      style={[s.btn, variant === 'light' && s.light, variant === 'soft' && s.soft, off && { opacity: loading ? 1 : 0.45 }]}
    >
      {loading ? <ActivityIndicator color={variant === 'soft' ? colors.text : colors.ink} /> : <Text style={[s.text, variant === 'soft' && { color: colors.text }]}>{title}</Text>}
    </PressableScale>
  );
}

const s = StyleSheet.create({
  btn: {
    height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary,
    shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5,
  },
  light: { backgroundColor: '#FFFFFF', shadowOpacity: 0 },
  soft: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, shadowOpacity: 0, elevation: 0 },
  text: { color: colors.onPrimary, fontSize: font.body + 1, fontWeight: '600', letterSpacing: 0.2 },
});

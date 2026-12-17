import React from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { PressableScale } from './motion';
import { font, makeStyles, useTheme } from '../theme';

type Props = { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; variant?: 'dark' | 'light' | 'soft' | 'accent' };

/** Primary action: full-width pill (white with an ink label on dark, ink with a white label on light). `soft` is a translucent pill. */
export function Button({ title, onPress, disabled, loading, variant = 'dark' }: Props) {
  const { colors } = useTheme();
  const s = useS();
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
      style={[s.btn, variant === 'light' && s.light, variant === 'soft' && s.soft, variant === 'accent' && s.accent, off && { opacity: loading ? 1 : 0.45 }]}
    >
      {loading ? <ActivityIndicator color={variant === 'soft' ? colors.text : variant === 'accent' ? colors.onAccent : colors.onPrimary} /> : <Text style={[s.text, variant === 'soft' && { color: colors.text }, variant === 'accent' && { color: colors.onAccent }]}>{title}</Text>}
    </PressableScale>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  btn: {
    height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary,
    shadowColor: '#000000', shadowOpacity: glass.shadowOpacity * 0.85, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5,
  },
  light: { backgroundColor: colors.primary, shadowOpacity: 0 },
  accent: { backgroundColor: colors.accentSolid, shadowOpacity: 0, elevation: 0 },
  soft: { backgroundColor: colors.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, shadowOpacity: 0, elevation: 0 },
  text: { color: colors.onPrimary, fontSize: font.body + 1, fontWeight: '600', letterSpacing: 0.2 },
}));

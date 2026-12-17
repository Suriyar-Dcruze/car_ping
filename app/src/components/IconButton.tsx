import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { PressableScale } from './motion';
import { makeStyles, useTheme } from '../theme';

type Tone = 'light' | 'dark' | 'ghost';
// light = glass circle (default), dark = emphasised primary circle (white on the dark theme, ink on light), ghost = faint circle

type Props = { icon: IconName; label: string; onPress: () => void; tone?: Tone; size?: number; iconSize?: number; rotate?: string; badge?: number };

/** Round icon button: glass (default), solid primary for the key action, or a faint ghost. `badge` shows a champagne count. */
export function IconButton({ icon, label, onPress, tone = 'light', size = 46, iconSize = 22, rotate, badge }: Props) {
  const { colors, glass } = useTheme();
  const s = useS();
  const bg = { light: glass.fill, dark: colors.primary, ghost: colors.fillStrong }[tone];
  const fg = tone === 'dark' ? colors.onPrimary : colors.text;
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} unread` : label}
      style={[s.base, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }, tone === 'light' && s.rim]}
    >
      <View style={rotate ? { transform: [{ rotate }] } : undefined}><Icon name={icon} size={iconSize} color={fg} /></View>
      {badge ? <View style={s.badge}><Text style={s.badgeText}>{badge > 99 ? '99+' : badge}</Text></View> : null}
    </PressableScale>
  );
}

const useS = makeStyles(({ colors }) => ({
  base: { alignItems: 'center', justifyContent: 'center' },
  rim: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.accentSolid, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
  badgeText: { color: colors.onAccent, fontSize: 11, fontWeight: '800' },
}));

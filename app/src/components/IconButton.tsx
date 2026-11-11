import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { PressableScale } from './motion';
import { colors } from '../theme';

type Tone = 'light' | 'dark' | 'ghost';
// light = glass circle (default), dark = emphasised white circle with an ink icon, ghost = faint circle
const BG: Record<Tone, string> = { light: 'rgba(255,255,255,0.08)', dark: '#FFFFFF', ghost: 'rgba(255,255,255,0.12)' };
const FG: Record<Tone, string> = { light: colors.text, dark: colors.ink, ghost: '#FFFFFF' };

type Props = { icon: IconName; label: string; onPress: () => void; tone?: Tone; size?: number; iconSize?: number; rotate?: string };

/** Round icon button: glass (default), solid white for the key action, or a faint ghost. */
export function IconButton({ icon, label, onPress, tone = 'light', size = 46, iconSize = 22, rotate }: Props) {
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[s.base, { width: size, height: size, borderRadius: size / 2, backgroundColor: BG[tone] }, tone === 'light' && s.rim]}
    >
      <View style={rotate ? { transform: [{ rotate }] } : undefined}><Icon name={icon} size={iconSize} color={FG[tone]} /></View>
    </PressableScale>
  );
}

const s = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  rim: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});

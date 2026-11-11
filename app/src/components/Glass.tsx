import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { glass } from '../theme';

type Props = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  /** Unused since the flat redesign; kept so existing call sites keep compiling. */
  intensity?: number;
  /**
   * 'default' / 'strong' = translucent glass, 'tint' = champagne-tinted, 'danger' = red-tinted,
   * 'dark' = opaque raised panel, 'solid' = white card (put ink-coloured content on it).
   */
  tone?: 'default' | 'strong' | 'tint' | 'danger' | 'dark' | 'solid';
  shadow?: boolean;
  /** Unused since the flat redesign; kept so existing call sites keep compiling. */
  interactive?: boolean;
};

const FILL = { default: glass.fill, strong: glass.fillStrong, tint: glass.fillTint, danger: glass.fillDanger, dark: glass.fillDark, solid: glass.fillSolid } as const;

/** Card surface on the dark canvas: translucent fill with a hairline border (opaque tones get a soft drop shadow). */
export function Glass({ children, style, radius = 24, tone = 'default', shadow = true }: Props) {
  const opaque = tone === 'dark' || tone === 'solid';
  return (
    <View style={[shadow && opaque && s.shadow, { borderRadius: radius, backgroundColor: FILL[tone] }, tone !== 'solid' && s.rim, style]}>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  rim: { borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border },
  shadow: { shadowColor: '#000000', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
});

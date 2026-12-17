import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { makeStyles, useTheme } from '../theme';

type Props = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  /** Unused since the flat redesign; kept so existing call sites keep compiling. */
  intensity?: number;
  /**
   * 'default' / 'strong' = translucent glass, 'tint' = champagne-tinted, 'danger' = red-tinted,
   * 'dark' = opaque raised panel, 'solid' = emphasis card: white on dark, ink on light (put onPrimary content on it).
   */
  tone?: 'default' | 'strong' | 'tint' | 'danger' | 'dark' | 'solid';
  shadow?: boolean;
  /** Unused since the flat redesign; kept so existing call sites keep compiling. */
  interactive?: boolean;
};

/** Card surface: translucent glass with a hairline border on dark, white card on light (opaque tones get a soft drop shadow). */
export function Glass({ children, style, radius = 24, tone = 'default', shadow = true }: Props) {
  const { glass } = useTheme();
  const s = useS();
  const fill = { default: glass.fill, strong: glass.fillStrong, tint: glass.fillTint, danger: glass.fillDanger, dark: glass.fillDark, solid: glass.fillSolid }[tone];
  const opaque = tone === 'dark' || tone === 'solid';
  return (
    <View style={[shadow && opaque && s.shadow, { borderRadius: radius, backgroundColor: fill }, tone !== 'solid' && s.rim, style]}>
      {children}
    </View>
  );
}

const useS = makeStyles(({ glass }) => ({
  rim: { borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border },
  shadow: { shadowColor: '#000000', shadowOpacity: glass.shadowOpacity, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
}));

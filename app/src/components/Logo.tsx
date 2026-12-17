import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors, createStyles, fonts } from '../theme';

/**
 * Carping mark: a rounded tile holding an open "C" ring (a radar/scan sweep) around a dot (the vehicle being found).
 * `tone="light"` = white tile with a dark mark (for dark canvases), `"dark"` = the reverse.
 */
export function LogoMark({ size = 40, tone = 'light' }: { size?: number; tone?: 'light' | 'dark' }) {
  const bg = tone === 'light' ? '#FFFFFF' : colors.primary;
  const fg = tone === 'light' ? colors.dark : '#FFFFFF';
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Carping logo">
      <Rect x="0" y="0" width="48" height="48" rx="15" fill={bg} />
      <Path d="M32.4 16.9 A11 11 0 1 0 32.4 31.1" stroke={fg} strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <Circle cx="24" cy="24" r="3.8" fill={fg} />
      <Circle cx="36.2" cy="24" r="2.2" fill={fg} opacity={0.45} />
    </Svg>
  );
}

/**
 * "Carping" in Plus Jakarta Sans Bold, the same face as the welcome headline ("Scan. Connect. Move on."), set tight in white.
 * `stacked` breaks it into "Car" / "ping" with the lines pulled close together, poster style.
 */
export function BrandName({ size = 24, tone = 'light', stacked }: { size?: number; tone?: 'light' | 'dark'; stacked?: boolean }) {
  const color = tone === 'light' ? '#FFFFFF' : colors.text;
  const text = { fontSize: size, lineHeight: stacked ? size * 0.95 : size * 1.2, color };
  return (
    <View accessible accessibilityRole="text" accessibilityLabel="Carping">
      {stacked ? (
        <>
          <Text style={[s.word, text]}>Car</Text>
          <Text style={[s.word, text]}>ping</Text>
        </>
      ) : <Text style={[s.word, text]}>Carping</Text>}
    </View>
  );
}

/** Mark + Carping wordmark. */
export function Wordmark({ size = 36, tone = 'light' }: { size?: number; tone?: 'light' | 'dark' }) {
  return (
    <View style={[s.row, { gap: 10 }]}>
      <LogoMark size={size} tone={tone} />
      <BrandName size={size * 0.7} tone={tone} />
    </View>
  );
}

const s = createStyles({
  row: { flexDirection: 'row', alignItems: 'center' },
  word: { fontFamily: fonts.brand, letterSpacing: -0.8, includeFontPadding: false },
});

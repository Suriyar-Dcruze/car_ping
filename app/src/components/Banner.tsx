import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Glass } from './Glass';
import { Reveal } from './motion';
import { font, fonts, useTheme } from '../theme';

export function Banner({ kind, text }: { kind: 'error' | 'success'; text: string }) {
  const { colors } = useTheme();
  const err = kind === 'error';
  return (
    <Reveal from={8}>
      <Glass radius={16} tone={err ? 'danger' : 'tint'} style={s.box}>
        <Text style={{ color: err ? colors.error : colors.success, fontSize: font.small, lineHeight: 20, fontFamily: fonts.medium }} accessibilityRole="alert" accessibilityLiveRegion="polite">{text}</Text>
      </Glass>
    </Reveal>
  );
}
const s = StyleSheet.create({ box: { padding: 14 } });

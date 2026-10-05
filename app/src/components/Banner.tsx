import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, font } from '../theme';

export function Banner({ kind, text }: { kind: 'error' | 'success'; text: string }) {
  const err = kind === 'error';
  return (
    <View style={[s.box, { backgroundColor: err ? colors.errorBg : colors.successBg }]} accessibilityLiveRegion="polite">
      <Text style={{ color: err ? colors.error : colors.success, fontSize: font.small }} accessibilityRole="alert">{text}</Text>
    </View>
  );
}
const s = StyleSheet.create({ box: { padding: 12, borderRadius: radius } });

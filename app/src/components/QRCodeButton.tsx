import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon } from './Icon';
import { colors } from '../theme';

/** Elevated centre button of the bottom navigation. */
export function QRCodeButton({ onPress, size = 64 }: { onPress: () => void; size?: number }) {
  return (
    <Pressable
      onPress={onPress}
      style={[s.b, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityRole="button"
      accessibilityLabel="Scan QR"
    >
      <Icon name="qr-code-outline" size={size * 0.46} color={colors.text} />
    </Pressable>
  );
}
const s = StyleSheet.create({
  b: {
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.cardBorder,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
});

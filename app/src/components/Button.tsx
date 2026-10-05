import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, font } from '../theme';

type Props = { title: string; onPress: () => void; disabled?: boolean; loading?: boolean };

export function Button({ title, onPress, disabled, loading }: Props) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityLabel={title}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [s.btn, off && s.off, pressed && !off && { opacity: 0.85 }]}
    >
      {loading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={s.text}>{title}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: { backgroundColor: colors.primary, height: 52, borderRadius: radius, alignItems: 'center', justifyContent: 'center' },
  off: { backgroundColor: colors.primaryDisabled },
  text: { color: colors.onPrimary, fontSize: font.body, fontWeight: '600' },
});

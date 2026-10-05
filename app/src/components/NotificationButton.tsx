import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon } from './Icon';
import { colors } from '../theme';

export function NotificationButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={s.b} accessibilityRole="button" accessibilityLabel="Notifications" hitSlop={8}>
      <Icon name="megaphone-outline" size={26} color={colors.text} />
    </Pressable>
  );
}
const s = StyleSheet.create({ b: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' } });

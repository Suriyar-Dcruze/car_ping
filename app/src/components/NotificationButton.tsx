import React from 'react';
import { StyleSheet } from 'react-native';
import { Icon } from './Icon';
import { Glass } from './Glass';
import { PressableScale } from './motion';
import { colors } from '../theme';

export function NotificationButton({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel="Notifications" hitSlop={8}>
      <Glass radius={24} style={s.b}><Icon name="megaphone-outline" size={24} color={colors.text} /></Glass>
    </PressableScale>
  );
}
const s = StyleSheet.create({ b: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' } });

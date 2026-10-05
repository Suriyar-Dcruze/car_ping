import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { Skeleton } from './LoadingState';
import { colors, shadow } from '../theme';

type Props = { label: string; icon: IconName; onPress: () => void; badge?: string; badgeLoading?: boolean };

export function QuickActionCard({ label, icon, onPress, badge, badgeLoading }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
    >
      {badgeLoading ? <Skeleton width={30} height={16} radius={8} style={s.badgePos} /> : badge ? (
        <View style={[s.badge, s.badgePos]}><Text style={s.badgeT}>{badge}</Text></View>
      ) : null}
      <Icon name={icon} size={32} color={colors.text} />
      <Text style={s.label} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  card: {
    flex: 1, aspectRatio: 1, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder,
    alignItems: 'center', justifyContent: 'center', gap: 10, padding: 8, ...shadow,
  },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, textAlign: 'center' },
  badge: { backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  badgePos: { position: 'absolute', top: 8, right: 8 },
  badgeT: { fontSize: 11, fontWeight: '700', color: colors.onPrimary },
});

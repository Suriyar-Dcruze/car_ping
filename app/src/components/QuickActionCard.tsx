import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon, IconName } from './Icon';
import { Glass } from './Glass';
import { PressableScale, Reveal } from './motion';
import { Skeleton } from './LoadingState';
import { colors, gradient } from '../theme';

type Props = { label: string; icon: IconName; onPress: () => void; badge?: string; badgeLoading?: boolean; index?: number };

export function QuickActionCard({ label, icon, onPress, badge, badgeLoading, index = 0 }: Props) {
  return (
    <Reveal index={index} style={{ flex: 1 }}>
      <PressableScale
        onPress={onPress}
        style={{ flex: 1 }}
        accessibilityRole="button"
        accessibilityLabel={badge ? `${label}, ${badge}` : label}
      >
        <Glass radius={26} style={s.card}>
          {badgeLoading ? <Skeleton width={30} height={16} radius={8} style={s.badgePos} /> : badge ? (
            <LinearGradient colors={gradient.primary} style={[s.badge, s.badgePos]}><Text style={s.badgeT}>{badge}</Text></LinearGradient>
          ) : null}
          <View style={s.iconWrap}><Icon name={icon} size={26} color={colors.link} /></View>
          <Text style={s.label} numberOfLines={2}>{label}</Text>
        </Glass>
      </PressableScale>
    </Reveal>
  );
}
const s = StyleSheet.create({
  card: { aspectRatio: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 8 },
  iconWrap: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '700', color: colors.text, textAlign: 'center' },
  badge: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  badgePos: { position: 'absolute', top: 10, right: 10 },
  badgeT: { fontSize: 11, fontWeight: '800', color: colors.onPrimary },
});

import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Skeleton } from './LoadingState';
import { makeStyles } from '../theme';

/** Small grey tile: muted label over a bold value (the "Full day / Hourly / Engine" tiles in the reference). */
export function StatTile({ label, value, loading, style }: { label: string; value: string; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useS();
  return (
    <View style={[s.tile, style]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={s.label} numberOfLines={1}>{label}</Text>
      {loading ? <Skeleton width={36} height={20} radius={6} style={{ marginTop: 4 }} /> : <Text style={s.value} numberOfLines={1}>{value}</Text>}
    </View>
  );
}

const useS = makeStyles(({ colors }) => ({
  tile: { backgroundColor: colors.tile, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  label: { fontSize: 12.5, color: colors.muted, fontWeight: '500' },
  value: { fontSize: 19, color: colors.text, fontWeight: '600', marginTop: 2 },
}));

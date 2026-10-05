import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { colors, shadow, spacing } from '../theme';
import { getCalls, CallLog } from '../api/home';
import { useAsync } from '../hooks/useAsync';

type Filter = 'all' | 'missed';

function CallRow({ c }: { c: CallLog }) {
  const missed = c.status === 'missed';
  const when = new Date(c.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <View style={s.row}>
      <View style={[s.icon, missed && { backgroundColor: '#FEE2E2' }]}>
        <Icon name={missed ? 'call-outline' : c.direction === 'outgoing' ? 'call-outline' : 'call-outline'} size={22} color={missed ? '#DC2626' : colors.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.name, missed && { color: '#DC2626' }]}>{c.caller || 'Unknown caller'}</Text>
        <Text style={s.sub}>{[c.vehicle, missed ? 'Missed' : c.direction === 'outgoing' ? 'Outgoing' : 'Incoming'].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={s.sub}>{when}</Text>
    </View>
  );
}

function CallList({ filter }: { filter: Filter }) {
  const { data, loading, error, retry } = useAsync(() => getCalls(filter), [filter]);
  if (loading) return <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={64} radius={16} />)}</View>;
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (!data || data.length === 0) {
    return <EmptyState icon="call-outline" title={filter === 'missed' ? 'No missed calls' : 'No calls yet'} message={filter === 'missed' ? 'Calls you miss will show up here.' : 'Your call history will appear here.'} />;
  }
  return <View style={{ gap: 12 }}>{data.map((c) => <CallRow key={c.id} c={c} />)}</View>;
}

export function CallsScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  return (
    <ScreenShell title="Calls" back={false}>
      <View style={s.tabs}>
        {(['all', 'missed'] as const).map((f) => (
          <Pressable key={f} onPress={() => setFilter(f)} accessibilityRole="tab" accessibilityState={{ selected: filter === f }} style={[s.tab, filter === f && s.tabOn]}>
            <Text style={[s.tabText, filter === f && s.tabTextOn]}>{f === 'all' ? 'All' : 'Missed'}</Text>
          </Pressable>
        ))}
      </View>
      <CallList key={filter} filter={filter} />
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: '#E0F2FE', borderRadius: 14, padding: 4, marginBottom: spacing.lg },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12 },
  tabOn: { backgroundColor: colors.primary },
  tabText: { fontSize: 15, fontWeight: '600', color: '#0369A1' },
  tabTextOn: { color: '#0F172A' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F0F9FF', borderRadius: 16, padding: 14, ...shadow },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E0F2FE', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12, color: colors.muted, marginTop: 2 },
});

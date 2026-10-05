import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Glass } from '../components/Glass';
import { Segmented } from '../components/Segmented';
import { FadeSwap, Reveal } from '../components/motion';
import { colors } from '../theme';
import { getCalls, CallLog } from '../api/home';
import { useAsync } from '../hooks/useAsync';

type Filter = 'all' | 'missed';

function CallRow({ c, index }: { c: CallLog; index: number }) {
  const missed = c.status === 'missed';
  const when = new Date(c.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <Reveal index={index}><Glass radius={22} tone={missed ? 'danger' : 'default'} style={s.row}>
      <View style={[s.icon, missed && { backgroundColor: 'rgba(254,202,202,0.8)' }]}>
        <Icon name={missed ? 'call-outline' : c.direction === 'outgoing' ? 'arrow-up-outline' : 'arrow-down-outline'} size={22} color={missed ? '#DC2626' : colors.link} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.name, missed && { color: '#DC2626' }]}>{c.caller || 'Unknown caller'}</Text>
        <Text style={s.sub}>{[c.vehicle, missed ? 'Missed' : c.direction === 'outgoing' ? 'Outgoing' : 'Incoming'].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={s.sub}>{when}</Text>
    </Glass></Reveal>
  );
}

function CallList({ filter }: { filter: Filter }) {
  const { data, loading, error, retry } = useAsync(() => getCalls(filter), [filter]);
  if (loading) return <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={64} radius={16} />)}</View>;
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (!data || data.length === 0) {
    return <EmptyState icon="call-outline" title={filter === 'missed' ? 'No missed calls' : 'No calls yet'} message={filter === 'missed' ? 'Calls you miss will show up here.' : 'Your call history will appear here.'} />;
  }
  return <View style={{ gap: 12 }}>{data.map((c, i) => <CallRow key={c.id} c={c} index={i} />)}</View>;
}

export function CallsScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  return (
    <ScreenShell title="Calls" tab>
      <Segmented options={[{ value: 'all', label: 'All' }, { value: 'missed', label: 'Missed' }]} value={filter} onChange={setFilter} />
      <FadeSwap k={filter}><CallList key={filter} filter={filter} /></FadeSwap>
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(224,242,254,0.9)', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12, color: colors.muted, marginTop: 2 },
});

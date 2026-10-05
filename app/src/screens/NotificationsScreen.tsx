import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { colors, shadow, spacing } from '../theme';
import { getNotifications, NotificationItem } from '../api/home';
import { onNotification } from '../api/socket';
import { useAsync } from '../hooks/useAsync';

type Kind = NotificationItem['kind'];

function Row({ n }: { n: NotificationItem }) {
  const alert = n.kind === 'alert';
  const when = new Date(n.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <View style={s.row}>
      <View style={[s.icon, alert && { backgroundColor: '#FEE2E2' }]}>
        <Icon name={alert ? 'warning-outline' : 'notifications-outline'} size={22} color={alert ? '#DC2626' : colors.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{n.title}</Text>
        {n.body ? <Text style={s.body}>{n.body}</Text> : null}
        <Text style={s.when}>{when}</Text>
      </View>
    </View>
  );
}

function List({ kind }: { kind: Kind }) {
  const { data, loading, error, retry } = useAsync(() => getNotifications(kind), [kind]);
  // New items arrive over socket.io; reload the list when one of this tab's kind lands.
  useEffect(() => onNotification((n) => { if (n.kind === kind) void retry(); }), [kind, retry]);
  if (loading && !data) return <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={72} radius={16} />)}</View>;
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (!data || data.length === 0) {
    return <EmptyState icon={kind === 'alert' ? 'warning-outline' : 'notifications-outline'} title={kind === 'alert' ? 'No alerts' : 'No notifications'} message={kind === 'alert' ? 'Important alerts about your vehicles will show up here.' : 'You have no notifications yet.'} />;
  }
  return <View style={{ gap: 12 }}>{data.map((n) => <Row key={n.id} n={n} />)}</View>;
}

export function NotificationsScreen() {
  const [kind, setKind] = useState<Kind>('alert');
  return (
    <ScreenShell title="Notifications">
      <View style={s.tabs}>
        {(['alert', 'notification'] as const).map((k) => (
          <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="tab" accessibilityState={{ selected: kind === k }} style={[s.tab, kind === k && s.tabOn]}>
            <Text style={[s.tabText, kind === k && s.tabTextOn]}>{k === 'alert' ? 'Alerts' : 'Notifications'}</Text>
          </Pressable>
        ))}
      </View>
      <List key={kind} kind={kind} />
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: '#E0F2FE', borderRadius: 14, padding: 4, marginBottom: spacing.lg },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12 },
  tabOn: { backgroundColor: colors.primary },
  tabText: { fontSize: 15, fontWeight: '600', color: '#0369A1' },
  tabTextOn: { color: '#0F172A' },
  row: { flexDirection: 'row', gap: 12, backgroundColor: '#F0F9FF', borderRadius: 16, padding: 14, ...shadow },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E0F2FE', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, color: colors.text, marginTop: 2 },
  when: { fontSize: 12, color: colors.muted, marginTop: 4 },
});

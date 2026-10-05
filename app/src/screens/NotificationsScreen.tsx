import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Glass } from '../components/Glass';
import { Segmented } from '../components/Segmented';
import { FadeSwap, Reveal } from '../components/motion';
import { colors } from '../theme';
import { getNotifications, NotificationItem } from '../api/home';
import { onNotification } from '../api/socket';
import { useAsync } from '../hooks/useAsync';

type Kind = NotificationItem['kind'];

function Row({ n, index }: { n: NotificationItem; index: number }) {
  const alert = n.kind === 'alert';
  const when = new Date(n.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <Reveal index={index}><Glass radius={22} tone={alert ? 'danger' : 'default'} style={s.row}>
      <View style={[s.icon, alert && { backgroundColor: 'rgba(254,202,202,0.8)' }]}>
        <Icon name={alert ? 'warning-outline' : 'notifications-outline'} size={22} color={alert ? '#DC2626' : colors.link} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{n.title}</Text>
        {n.body ? <Text style={s.body}>{n.body}</Text> : null}
        <Text style={s.when}>{when}</Text>
      </View>
    </Glass></Reveal>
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
  return <View style={{ gap: 12 }}>{data.map((n, i) => <Row key={n.id} n={n} index={i} />)}</View>;
}

export function NotificationsScreen() {
  const [kind, setKind] = useState<Kind>('alert');
  return (
    <ScreenShell title="Notifications">
      <Segmented options={[{ value: 'alert', label: 'Alerts' }, { value: 'notification', label: 'Notifications' }]} value={kind} onChange={setKind} />
      <FadeSwap k={kind}><List key={kind} kind={kind} /></FadeSwap>
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, padding: 14 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(224,242,254,0.9)', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, color: colors.text, marginTop: 2 },
  when: { fontSize: 12, color: colors.muted, marginTop: 4 },
});

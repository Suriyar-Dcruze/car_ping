import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon, IconName } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Segmented } from '../components/Segmented';
import { FadeSwap, PressableScale, Reveal } from '../components/motion';
import { fonts, makeStyles, Theme, useTheme } from '../theme';
import {
  getNotificationCounts, getNotifications, markAllNotificationsRead, markNotificationRead, NotificationCounts, NotificationItem,
} from '../api/home';
import { ApiError } from '../api/client';
import { onNotification } from '../api/socket';
import type { AppStackParams } from '../navigation';

type Kind = NotificationItem['kind'];
type Nav = NativeStackNavigationProp<AppStackParams>;

const PLATE = /\b[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{3,4}\b/;

/**
 * Turns a stored notification into a card: short title, the plate pulled out as a chip, a body that says
 * "your vehicle" instead of repeating the plate, an icon and colour for its type, and where tapping it goes.
 */
function describe(n: NotificationItem, t: Theme) {
  const plate = (n.title.match(PLATE) ?? n.body?.match(PLATE))?.[0] ?? null;
  const body = plate && n.body ? n.body.replace(plate, 'your vehicle').replace(/^your vehicle/, 'Your vehicle') : n.body;
  const title = n.title.replace(/\s+about\s+[A-Z0-9]+$/, '');
  const { colors } = t;
  const red = { fg: colors.error, bg: colors.errorBg };
  const terra = { fg: colors.accent, bg: colors.accentSoft };
  const plain = { fg: colors.text, bg: colors.tile };
  if (/^Missed call/.test(n.title)) return { title, body, plate, icon: 'phone-missed' as const, mci: true, tone: red, go: (nav: Nav) => nav.navigate('Tabs', { screen: 'Calls' }) };
  if (/scanned/i.test(n.title)) return { title, body, plate, icon: 'qrcode-scan' as const, mci: true, tone: terra, go: (nav: Nav) => nav.navigate('ViewETag') };
  if (/^New message/.test(n.title)) return { title, body, plate, icon: 'chatbubble-ellipses-outline' as IconName, mci: false, tone: plain, go: (nav: Nav) => nav.navigate('Tabs', { screen: 'Messages' }) };
  if (/eTag activated/i.test(n.title)) return { title, body, plate, icon: 'qrcode' as const, mci: true, tone: terra, go: (nav: Nav) => nav.navigate('ViewETag') };
  if (/trying to reach/i.test(n.title)) return { title, body, plate, icon: 'warning-outline' as IconName, mci: false, tone: red, go: (nav: Nav) => nav.navigate('Tabs', { screen: 'Messages' }) };
  if (/^Welcome/.test(n.title)) return { title, body, plate, icon: 'sparkles-outline' as IconName, mci: false, tone: terra, go: (nav: Nav) => nav.navigate('MyVehicles') };
  if (/^Vehicle added/.test(n.title)) return { title, body, plate, icon: 'car-outline' as IconName, mci: false, tone: plain, go: (nav: Nav) => nav.navigate('MyVehicles') };
  return { title, body, plate, icon: (n.kind === 'alert' ? 'warning-outline' : 'notifications-outline') as IconName, mci: false, tone: n.kind === 'alert' ? red : plain, go: null };
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function section(iso: string) {
  const d = dayStart(new Date(iso));
  const today = dayStart(new Date());
  return d === today ? 'Today' : d === today - 864e5 ? 'Yesterday' : 'Earlier';
}
const hm = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const when = (iso: string) => {
  const d = new Date(iso);
  return section(iso) === 'Today' ? hm(d) : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${hm(d)}`;
};

function Card({ n, index, onOpen }: { n: NotificationItem; index: number; onOpen: (n: NotificationItem, go: ((nav: Nav) => void) | null) => void }) {
  const t = useTheme();
  const s = useS();
  const d = describe(n, t);
  const unread = !n.read;
  const isAlert = n.kind === 'alert';
  return (
    <Reveal index={index}>
      <PressableScale onPress={() => onOpen(n, d.go)} scaleTo={0.98} accessibilityRole="button"
        accessibilityLabel={`${unread ? 'Unread. ' : ''}${d.title}${d.plate ? `, ${d.plate}` : ''}. ${d.body ?? ''} ${when(n.at)}`}
        style={[s.card, unread && (isAlert ? s.cardAlert : s.cardUnread)]}>
        <View style={[s.icon, { backgroundColor: d.tone.bg }]}>
          {d.mci
            ? <MaterialCommunityIcons name={d.icon as 'phone-missed'} size={18} color={d.tone.fg} />
            : <Icon name={d.icon as IconName} size={18} color={d.tone.fg} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={s.topRow}>
            {/* The unread dot is part of the text so it stays after the last word when the title wraps. */}
            <Text style={s.title}>
              {d.title}
              {unread ? <Text style={[s.dot, { color: isAlert ? t.colors.error : t.colors.accentSolid }]}>{'\u00A0\u00A0●'}</Text> : null}
            </Text>
            <Text style={s.time}>{when(n.at)}</Text>
          </View>
          {d.plate ? <View style={s.plate}><Text style={s.plateText}>{d.plate}</Text></View> : null}
          {d.body ? <Text style={s.body}>{d.body}</Text> : null}
        </View>
        {d.go ? <Icon name="chevron-forward" size={16} color={t.colors.muted} style={{ alignSelf: 'center' }} /> : null}
      </PressableScale>
    </Reveal>
  );
}

/** Notifications: Alerts / Notifications with unread counts, grouped by day, unread dots and "Mark all as read". */
export function NotificationsScreen() {
  const nav = useNavigation<Nav>();
  const { colors } = useTheme();
  const s = useS();
  const [kind, setKind] = useState<Kind>('alert');
  const [lists, setLists] = useState<Partial<Record<Kind, NotificationItem[]>>>({});
  const [counts, setCounts] = useState<NotificationCounts>({ alert: 0, notification: 0, total: 0 });
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(async (k: Kind) => {
    try {
      const [items, c] = await Promise.all([getNotifications(k), getNotificationCounts()]);
      setLists((p) => ({ ...p, [k]: items }));
      setCounts(c);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(500, 'Something went wrong. Please try again.'));
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(kind); }, [load, kind]));
  useEffect(() => onNotification(() => void load(kind)), [load, kind]);

  const items = lists[kind];
  const groups = useMemo(() => {
    const out: { title: string; items: NotificationItem[] }[] = [];
    for (const n of items ?? []) {
      const t = section(n.at);
      if (out[out.length - 1]?.title !== t) out.push({ title: t, items: [] });
      out[out.length - 1].items.push(n);
    }
    return out;
  }, [items]);

  const markRead = (pred: (n: NotificationItem) => boolean) =>
    setLists((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v?.map((n) => (pred(n) ? { ...n, read: true } : n))])));

  const open = (n: NotificationItem, go: ((nav: Nav) => void) | null) => {
    if (!n.read) {
      markRead((x) => x.id === n.id);
      setCounts((c) => ({ ...c, [n.kind]: Math.max(0, c[n.kind] - 1), total: Math.max(0, c.total - 1) }));
      void markNotificationRead(n.id).catch(() => {});
    }
    go?.(nav);
  };

  const markAll = () => {
    markRead(() => true);
    setCounts({ alert: 0, notification: 0, total: 0 });
    void markAllNotificationsRead().catch(() => void load(kind));
  };

  const accessory = counts.total ? (
    <PressableScale onPress={markAll} scaleTo={0.95} hitSlop={8} accessibilityRole="button" accessibilityLabel="Mark all as read">
      <Text style={s.markAll}>Mark all as read</Text>
    </PressableScale>
  ) : null;

  let body: React.ReactNode;
  if (!items && error) body = <ErrorState error={error} onRetry={() => void load(kind)} />;
  else if (!items) body = <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={96} radius={18} />)}</View>;
  else if (!items.length) {
    body = <EmptyState icon={kind === 'alert' ? 'warning-outline' : 'notifications-outline'} title={kind === 'alert' ? 'No alerts' : 'No notifications'}
      message={kind === 'alert' ? 'Missed calls and eTag scans will show up here.' : 'Messages and updates about your vehicles will show up here.'} />;
  } else {
    let i = 0;
    body = groups.map((g) => (
      <View key={g.title} style={s.group}>
        <Text style={s.groupTitle} accessibilityRole="header">{g.title}</Text>
        <View style={{ gap: 10 }}>{g.items.map((n) => <Card key={n.id} n={n} index={i++} onOpen={open} />)}</View>
      </View>
    ));
  }

  const label = (name: string, n: number) => (n ? `${name} (${n})` : name);
  return (
    <ScreenShell title="Notifications" accessory={accessory}>
      <Segmented options={[{ value: 'alert', label: label('Alerts', counts.alert) }, { value: 'notification', label: label('Notifications', counts.notification) }]}
        value={kind} onChange={setKind} />
      <FadeSwap k={kind}><View>{body}</View></FadeSwap>
      {error && items ? <Text style={[s.groupTitle, { color: colors.error }]}>{error.message}</Text> : null}
    </ScreenShell>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  markAll: { fontSize: 13, fontWeight: '600', color: colors.text },
  group: { marginBottom: 18 },
  groupTitle: { fontSize: 13, fontWeight: '600', color: colors.muted, marginBottom: 8, marginLeft: 2 },
  card: {
    flexDirection: 'row', gap: 12, padding: 14, borderRadius: 18,
    backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border,
  },
  cardAlert: { borderWidth: 1, borderColor: colors.errorLine },
  cardUnread: { borderWidth: 1, borderColor: colors.accentLine },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  dot: { fontSize: 9 },
  time: { fontFamily: fonts.mono, fontSize: 12, color: colors.text, marginTop: 2 },
  plate: {
    alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6,
    backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  plateText: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.5, color: colors.text },
  body: { fontSize: 12.5, lineHeight: 18, color: colors.muted, marginTop: 6 },
}));

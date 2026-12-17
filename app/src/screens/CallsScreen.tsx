import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState, errorText } from '../components/ErrorState';
import { Banner } from '../components/Banner';
import { Segmented } from '../components/Segmented';
import { FadeSwap, PressableScale, Reveal } from '../components/motion';
import { fonts, makeStyles, useTheme } from '../theme';
import { getCallLimit, getCalls, searchVehicle, CallLog, CallLimit } from '../api/home';
import { ApiError } from '../api/client';
import { onEvent } from '../api/socket';
import type { AppStackParams } from '../navigation';

type Filter = 'all' | 'missed';

/** A call someone made to you that nobody picked up (your own unanswered calls read "No answer" instead). */
const isMissed = (c: CallLog) => c.status === 'missed' && c.direction === 'incoming';

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function section(iso: string) {
  const d = dayStart(new Date(iso));
  const today = dayStart(new Date());
  return d === today ? 'Today' : d === today - 864e5 ? 'Yesterday' : 'Earlier';
}
const hm = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
/** "17:13" today, otherwise "14 Dec, 19:42". */
function when(iso: string) {
  const d = new Date(iso);
  return section(iso) === 'Today' ? hm(d) : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${hm(d)}`;
}

/**
 * One call as a card: direction icon (red missed-call glyph, ↗ outgoing, ↙ incoming), the other person's masked
 * name, the plate chip and what happened, and the time. Calls you made open the owner's ticket again so you can
 * call back or message; calls to your vehicles can't be returned (the caller stays anonymous).
 */
function CallRow({ c, index, busy, onPress }: { c: CallLog; index: number; busy: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  const s = useS();
  const missed = isMissed(c);
  const outgoing = c.direction === 'outgoing';
  const what = missed ? 'Missed' : outgoing ? (c.status === 'missed' ? 'No answer' : 'Outgoing') : 'Incoming';
  return (
    <Reveal index={index}>
      <PressableScale disabled={!onPress || busy} onPress={onPress} scaleTo={0.98}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`${c.caller || 'Unknown caller'}, ${c.vehicle ?? ''}, ${what}, ${when(c.at)}${onPress ? '. Opens the owner to call or message again' : ''}`}
        style={[s.card, missed && s.cardMissed]}>
        <View style={[s.icon, missed && s.iconMissed]}>
          {missed
            ? <MaterialCommunityIcons name="phone-missed" size={18} color={colors.error} />
            : <Icon name={outgoing ? 'arrow-up' : 'arrow-down'} size={17} color={colors.text} style={{ transform: [{ rotate: '45deg' }] }} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.name, missed && { color: colors.error }]} numberOfLines={1}>{c.caller || 'Unknown caller'}</Text>
          <View style={s.metaRow}>
            {c.vehicle ? <View style={s.plate}><Text style={s.plateText}>{c.vehicle}</Text></View> : null}
            <Text style={[s.what, missed && { color: colors.error }]}>· {what}</Text>
          </View>
        </View>
        <Text style={s.time}>{when(c.at)}</Text>
        {busy ? <ActivityIndicator size="small" color={colors.muted} />
          : onPress ? <Icon name="chevron-forward" size={16} color={colors.muted} /> : <View style={{ width: 16 }} />}
      </PressableScale>
    </Reveal>
  );
}

/** Calls ("Call Log"): your call history grouped by day, with missed calls and your remaining allowance up top. */
export function CallsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const { colors } = useTheme();
  const s = useS();
  const [filter, setFilter] = useState<Filter>('all');
  const [calls, setCalls] = useState<CallLog[] | null>(null);
  const [limit, setLimit] = useState<CallLimit | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Loads quietly on every visit (and after a call ends) without blanking what's already on screen.
  const load = useCallback(async () => {
    try {
      const [list, lim] = await Promise.all([getCalls('all'), getCallLimit().catch(() => null)]);
      setCalls(list);
      if (lim) setLimit(lim);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(500, 'Something went wrong. Please try again.'));
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const loadRef = useRef(load);
  loadRef.current = load;
  React.useEffect(() => onEvent('call:ended', () => setTimeout(() => void loadRef.current(), 600)), []);

  const missedCount = calls?.filter(isMissed).length ?? 0;
  const shown = useMemo(() => (calls ?? []).filter((c) => filter === 'all' || isMissed(c)), [calls, filter]);
  const groups = useMemo(() => {
    const out: { title: string; items: CallLog[] }[] = [];
    for (const c of shown) {
      const t = section(c.at);
      if (out[out.length - 1]?.title !== t) out.push({ title: t, items: [] });
      out[out.length - 1].items.push(c);
    }
    return out;
  }, [shown]);

  // Reopen the owner's ticket (Call Owner / Send Message) for a call you made.
  const reopen = async (c: CallLog) => {
    if (!c.vehicle || opening) return;
    setNotice(null);
    setOpening(c.id);
    try {
      nav.navigate('VehicleSheet', { vehicle: await searchVehicle(c.vehicle) });
    } catch (e) {
      setNotice(e instanceof ApiError ? errorText(e) : 'Something went wrong. Please try again.');
    } finally {
      setOpening(null);
    }
  };

  const left = limit ? Math.max(limit.limit - limit.used, 0) : null;
  const accessory = (
    <View style={s.accessory}>
      {missedCount ? (
        <View style={s.missedPill} accessibilityLabel={`${missedCount} missed ${missedCount === 1 ? 'call' : 'calls'}`}>
          <View style={s.missedDot} />
          <Text style={s.missedText}>{missedCount} missed</Text>
        </View>
      ) : null}
      {limit ? (
        <PressableScale onPress={() => nav.navigate('CallLimit')} scaleTo={0.95} hitSlop={8} accessibilityRole="link"
          accessibilityLabel={`${left} of ${limit.limit} calls left. Open call limit`} style={s.leftLink}>
          <Text style={s.leftText}>{left} of {limit.limit} left</Text>
          <Icon name="arrow-forward" size={12} color={colors.text} />
        </PressableScale>
      ) : null}
    </View>
  );

  let body: React.ReactNode;
  if (!calls && !error) body = <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={74} radius={18} />)}</View>;
  else if (!calls) body = <ErrorState error={error!} onRetry={load} />;
  else if (!shown.length) {
    body = <EmptyState icon="call-outline" title={filter === 'missed' ? 'No missed calls' : 'No calls yet'}
      message={filter === 'missed' ? 'Calls you miss will show up here.' : 'Calls you make and get through Carping will appear here.'} />;
  } else {
    let i = 0;
    body = groups.map((g) => (
      <View key={g.title} style={s.group}>
        <Text style={s.groupTitle} accessibilityRole="header">{g.title}</Text>
        <View style={{ gap: 10 }}>
          {g.items.map((c) => (
            <CallRow key={c.id} c={c} index={i++} busy={opening === c.id}
              onPress={c.direction === 'outgoing' && c.vehicle ? () => void reopen(c) : undefined} />
          ))}
        </View>
      </View>
    ));
  }

  return (
    <ScreenShell title="Calls" tab accessory={accessory}>
      <View style={s.lockRow}>
        <Icon name="lock-closed-outline" size={12} color={colors.muted} />
        <Text style={s.lockText}>Private calls · numbers stay hidden</Text>
      </View>
      <Segmented
        options={[{ value: 'all', label: 'All' }, { value: 'missed', label: missedCount ? `Missed (${missedCount})` : 'Missed' }]}
        value={filter} onChange={setFilter} />
      {notice ? <View style={{ marginBottom: 12 }}><Banner kind="error" text={notice} /></View> : null}
      <FadeSwap k={filter}><View>{body}</View></FadeSwap>
    </ScreenShell>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  accessory: { alignItems: 'flex-end', gap: 6 },
  missedPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.errorBg },
  missedDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error },
  missedText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.error },
  leftLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  leftText: { fontFamily: fonts.mono, fontSize: 12, color: colors.text },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -10, marginBottom: 16 },
  lockText: { color: colors.muted, fontSize: 12.5 },
  group: { marginBottom: 18 },
  groupTitle: { fontSize: 13, fontWeight: '600', color: colors.muted, marginBottom: 8, marginLeft: 2 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14, borderRadius: 18,
    backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border,
  },
  cardMissed: { borderWidth: 1, borderColor: colors.errorLine },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  iconMissed: { backgroundColor: colors.errorBg },
  name: { fontSize: 15.5, fontWeight: '600', color: colors.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  plate: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  plateText: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.5, color: colors.text },
  what: { fontSize: 12.5, color: colors.muted },
  time: { fontFamily: fonts.mono, fontSize: 12, color: colors.text },
}));

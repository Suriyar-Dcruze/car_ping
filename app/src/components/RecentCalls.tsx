import React from 'react';
import { Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Glass } from './Glass';
import { Icon } from './Icon';
import { Skeleton } from './LoadingState';
import { ErrorState } from './ErrorState';
import { PressableScale } from './motion';
import { fonts, makeStyles, useTheme } from '../theme';
import type { CallLog } from '../api/home';
import type { ApiError } from '../api/client';

const SHOW = 3;

/** "Just now", "14m ago", "3h ago", then "Yesterday", a weekday this week, otherwise "12 Nov". */
export const ago = (iso: string) => {
  const d = new Date(iso);
  const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `${Math.floor(mins / 60)}h ago`;
  if (new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString() === d.toDateString()) return 'Yesterday';
  if (mins < 6 * 1440) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

function CallIcon({ c }: { c: CallLog }) {
  const { colors } = useTheme();
  const s = useS();
  if (c.status === 'missed') {
    return <View style={[s.icon, { backgroundColor: colors.errorBg }]}><MaterialCommunityIcons name="phone-missed" size={17} color={colors.error} /></View>;
  }
  // ↙ came in, ↗ went out
  return (
    <View style={[s.icon, { backgroundColor: colors.successBg }]}>
      <Icon name={c.direction === 'outgoing' ? 'arrow-up' : 'arrow-down'} size={17} color={colors.success} style={{ transform: [{ rotate: '45deg' }] }} />
    </View>
  );
}

type Props = { data: CallLog[] | null; loading: boolean; error: ApiError | null; onRetry: () => void; onViewLog: () => void };

/** Home card with the last few in-app calls: vehicle, masked person, answered/missed and when. */
export function RecentCalls({ data, loading, error, onRetry, onViewLog }: Props) {
  const s = useS();
  const list = data?.slice(0, SHOW) ?? [];
  return (
    <Glass radius={22} style={s.card}>
      <View style={s.head}>
        <Text style={s.title} accessibilityRole="header">Recent calls</Text>
        <PressableScale onPress={onViewLog} hitSlop={8} accessibilityRole="button" accessibilityLabel="View call log">
          <Text style={s.link}>View log</Text>
        </PressableScale>
      </View>
      {loading && !data ? (
        <View style={{ gap: 14 }}>{[0, 1].map((i) => <Skeleton key={i} height={38} radius={12} />)}</View>
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : list.length === 0 ? (
        <Text style={s.empty}>No calls yet. Calls you make or get through Carping show up here.</Text>
      ) : (
        <View style={{ gap: 14 }}>
          {list.map((c) => {
            const status = c.status === 'missed' ? 'Missed' : 'Answered';
            return (
              <View key={c.id} style={s.row} accessible accessibilityLabel={`${c.vehicle ?? 'Unknown vehicle'}, ${c.caller ?? 'Unknown'}, ${status}, ${ago(c.at)}`}>
                <CallIcon c={c} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.reg} numberOfLines={1}>{c.vehicle ?? 'Unknown vehicle'}</Text>
                  <Text style={s.sub} numberOfLines={1}>{c.caller ?? 'Unknown'} · {status}</Text>
                </View>
                <Text style={s.when}>{ago(c.at)}</Text>
              </View>
            );
          })}
        </View>
      )}
    </Glass>
  );
}

const useS = makeStyles(({ colors }) => ({
  card: { padding: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  link: { color: colors.text, fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  reg: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.text, letterSpacing: 0.5 },
  sub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  when: { fontSize: 12.5, color: colors.muted },
  empty: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));

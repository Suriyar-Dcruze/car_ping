import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Glass } from './Glass';
import { Icon } from './Icon';
import { Skeleton } from './LoadingState';
import { ErrorState } from './ErrorState';
import { PressableScale } from './motion';
import { colors, fonts } from '../theme';
import type { Vehicle, VehicleETags } from '../api/home';
import type { ApiError } from '../api/client';

const SHOW = 3;

type Props = {
  data: VehicleETags[] | null;
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  onOpen: (v: Vehicle) => void;
  onActivate: () => void;
  onAdd: () => void;
  onSeeAll: () => void;
};

/** eTag state for one vehicle: active sticker (champagne chip), sticker not yet activated, or none (with an Activate shortcut). */
function TagState({ etags, onActivate }: { etags: VehicleETags['etags']; onActivate: () => void }) {
  const active = etags.find((t) => t.status === 'active');
  if (active) {
    return (
      <View style={[s.chip, s.chipOn]}>
        <Icon name="qr-code" size={13} color={colors.accent} />
        <Text style={[s.chipText, { color: colors.accent }]} numberOfLines={1}>{active.code}</Text>
      </View>
    );
  }
  if (etags.length) {
    return <View style={s.chip}><Text style={s.chipText}>Not activated</Text></View>;
  }
  return (
    <PressableScale onPress={onActivate} hitSlop={8} scaleTo={0.92} accessibilityRole="button" accessibilityLabel="Activate a QR for this vehicle" style={s.activate}>
      <Icon name="scan" size={13} color={colors.ink} />
      <Text style={s.activateText}>Activate</Text>
    </PressableScale>
  );
}

/** Home card listing the most recently added vehicles (newest first) with each one's eTag status. */
export function RecentVehicles({ data, loading, error, onRetry, onOpen, onActivate, onAdd, onSeeAll }: Props) {
  const list = data?.slice(0, SHOW) ?? [];
  return (
    <Glass radius={32} style={s.card}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Recent vehicles</Text>
          <Text style={s.sub}>Newest first, with their eTag</Text>
        </View>
        {data && data.length ? (
          <PressableScale onPress={onSeeAll} hitSlop={8} accessibilityRole="button" accessibilityLabel="See all vehicles">
            <Text style={s.seeAll}>See all</Text>
          </PressableScale>
        ) : null}
      </View>

      {loading && !data ? (
        <View style={{ gap: 10 }}>{[0, 1].map((i) => <Skeleton key={i} height={64} radius={20} />)}</View>
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : list.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyText}>No vehicles yet. Add your first one to get its eTag.</Text>
          <PressableScale onPress={onAdd} scaleTo={0.95} accessibilityRole="button" style={s.addBtn}>
            <Icon name="add" size={18} color={colors.ink} />
            <Text style={s.addText}>Add vehicle</Text>
          </PressableScale>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {list.map(({ vehicle, etags }) => (
            <PressableScale key={vehicle.id} onPress={() => onOpen(vehicle)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${vehicle.registrationNumber}, open details`}>
              <View style={s.row}>
                <View style={s.icon}><Icon name="car-sport-outline" size={22} color={colors.text} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.reg} numberOfLines={1}>{vehicle.registrationNumber}</Text>
                  <Text style={s.model} numberOfLines={1}>{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Vehicle'}</Text>
                </View>
                <TagState etags={etags} onActivate={onActivate} />
              </View>
            </PressableScale>
          ))}
        </View>
      )}
    </Glass>
  );
}

const s = StyleSheet.create({
  card: { padding: 18 },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14, paddingHorizontal: 4 },
  title: { fontFamily: fonts.display, fontSize: 19, lineHeight: 26, color: colors.text, letterSpacing: -0.5 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2 },
  seeAll: { color: colors.accent, fontSize: 14, fontWeight: '600', paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: colors.tile },
  icon: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  reg: { fontSize: 16, fontWeight: '700', color: colors.text, letterSpacing: 0.6 },
  model: { fontSize: 13, color: colors.muted, marginTop: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 130, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  chipOn: { backgroundColor: 'rgba(212,180,131,0.14)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(212,180,131,0.45)' },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.muted, flexShrink: 1 },
  activate: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.accent },
  activateText: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  empty: { alignItems: 'flex-start', gap: 12, paddingHorizontal: 4 },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: '#FFFFFF' },
  addText: { fontSize: 14, fontWeight: '600', color: colors.ink },
});

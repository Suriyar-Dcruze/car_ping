import React from 'react';
import { Text, View } from 'react-native';
import { Glass } from './Glass';
import { Icon } from './Icon';
import { Skeleton } from './LoadingState';
import { ErrorState } from './ErrorState';
import { PressableScale } from './motion';
import { fonts, makeStyles, useTheme } from '../theme';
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

/** eTag state for one vehicle: active code (terracotta chip), sticker not yet activated (slate chip), or none (cobalt Activate). */
function TagState({ etags, onActivate }: { etags: VehicleETags['etags']; onActivate: () => void }) {
  const s = useS();
  const active = etags.find((t) => t.status === 'active');
  if (active) {
    return <View style={[s.chip, s.chipOn]}><Text style={s.chipCode} numberOfLines={1}>{active.code}</Text></View>;
  }
  if (etags.length) {
    return <View style={s.chip}><Text style={s.chipText}>Not activated</Text></View>;
  }
  return (
    <PressableScale onPress={onActivate} hitSlop={8} scaleTo={0.92} accessibilityRole="button" accessibilityLabel="Activate a QR for this vehicle" style={s.activate}>
      <Text style={s.activateText}>Activate</Text>
    </PressableScale>
  );
}

/** Home card listing the most recently added vehicles (newest first) with each one's eTag status. */
export function RecentVehicles({ data, loading, error, onRetry, onOpen, onActivate, onAdd, onSeeAll }: Props) {
  const { colors } = useTheme();
  const s = useS();
  const list = data?.slice(0, SHOW) ?? [];
  return (
    <Glass radius={22} style={s.card}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={s.title} accessibilityRole="header">Recent vehicles</Text>
          <Text style={s.sub}>Newest first, with their eTag</Text>
        </View>
        {data && data.length ? (
          <PressableScale onPress={onSeeAll} hitSlop={8} accessibilityRole="button" accessibilityLabel="See all vehicles">
            <Text style={s.seeAll}>See all</Text>
          </PressableScale>
        ) : null}
      </View>

      {loading && !data ? (
        <View style={{ gap: 14 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={44} radius={12} />)}</View>
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : list.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyText}>No vehicles yet. Add your first one to get its eTag.</Text>
          <PressableScale onPress={onAdd} scaleTo={0.95} accessibilityRole="button" style={s.addBtn}>
            <Icon name="add" size={18} color={colors.onPrimary} />
            <Text style={s.addText}>Add vehicle</Text>
          </PressableScale>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          {list.map(({ vehicle, etags }) => (
            <PressableScale key={vehicle.id} onPress={() => onOpen(vehicle)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${vehicle.registrationNumber}, open details`}>
              <View style={s.row}>
                <View style={s.icon}><Icon name="car-outline" size={19} color={colors.link} /></View>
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

const useS = makeStyles(({ colors }) => ({
  card: { padding: 18 },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  sub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  seeAll: { color: colors.text, fontSize: 14, fontWeight: '700', paddingTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  reg: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.text, letterSpacing: 0.6 },
  model: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  chip: { maxWidth: 132, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.fillStrong },
  chipOn: { backgroundColor: colors.accentSoft },
  chipText: { fontSize: 11.5, fontWeight: '600', color: colors.muted },
  chipCode: { fontFamily: fonts.monoBold, fontSize: 11.5, color: colors.accent, letterSpacing: 0.4 },
  activate: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.primary },
  activateText: { fontSize: 12.5, fontWeight: '700', color: colors.onPrimary },
  empty: { alignItems: 'flex-start', gap: 12 },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: colors.primary },
  addText: { fontSize: 14, fontWeight: '600', color: colors.onPrimary },
}));

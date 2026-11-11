import React, { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Glass } from '../components/Glass';
import { FormField } from '../components/FormField';
import { PressableScale, Reveal } from '../components/motion';
import { colors, font, fonts, spacing } from '../theme';
import { addVehicle, removeVehicle, getETagsByVehicle, getMyVehicles, Vehicle } from '../api/home';
import QRCode from 'react-native-qrcode-svg';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { isValidVehicleNumber, normalizeVehicleNumber } from '../utils/vehicle';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

function VehicleRow({ v, onPress, onRemove, index }: { v: Vehicle; onPress: () => void; onRemove: () => void; index: number }) {
  return (
    <Reveal index={index}>
      <PressableScale accessibilityRole="button" onPress={onPress} scaleTo={0.98}>
        <Glass radius={24} style={s.row}>
          <View style={s.rowIcon}><Icon name="car-outline" size={26} color={colors.link} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.reg}>{v.registrationNumber}</Text>
            <Text style={s.sub}>{[v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'}</Text>
          </View>
          <PressableScale onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${v.registrationNumber}`} style={s.trash}>
            <Icon name="trash-outline" size={20} color={colors.error} />
          </PressableScale>
        </Glass>
      </PressableScale>
    </Reveal>
  );
}

export function MyVehiclesScreen() {
  const nav = useNavigation<Nav>();
  const { data, loading, error, retry } = useAsync(getMyVehicles);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const doRemove = async (v: Vehicle) => {
    try { await removeVehicle(v.id); setRemoveError(null); retry(); }
    catch (e) { setRemoveError(e instanceof ApiError ? e.message : 'Could not remove the vehicle. Please try again.'); }
  };
  const askRemove = (v: Vehicle) => {
    const msg = `Remove ${v.registrationNumber}? Any eTag linked to it will stay in your account but be unlinked from this vehicle.`;
    if (Platform.OS === 'web') { if (globalThis.confirm?.(msg)) void doRemove(v); return; }
    Alert.alert('Remove vehicle', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void doRemove(v) },
    ]);
  };
  return (
    <ScreenShell title="My Vehicles">
      {loading ? (
        <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={72} radius={16} />)}</View>
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : data && data.length === 0 ? (
        <EmptyState icon="car-outline" title="No vehicles added yet">
          <Button title="Add Vehicle" onPress={() => nav.navigate('AddVehicle')} />
        </EmptyState>
      ) : (
        <View style={{ gap: 12 }}>
          {removeError ? <Banner kind="error" text={removeError} /> : null}
          {data!.map((v, i) => <VehicleRow key={v.id} index={i} v={v} onPress={() => nav.navigate('VehicleDetails', { vehicle: v })} onRemove={() => askRemove(v)} />)}
        </View>
      )}
    </ScreenShell>
  );
}

export function VehicleDetailsScreen() {
  const { params } = useRoute<RouteProp<AppStackParams, 'VehicleDetails'>>();
  const v = params.vehicle;
  const etags = useAsync(getETagsByVehicle);
  const tags = etags.data?.find((x) => x.vehicle.id === v.id)?.etags ?? [];
  const rows: [string, string | null | undefined][] = [
    ['Registration number', v.registrationNumber],
    ['Make', v.make], ['Model', v.model],
    ['Owner', v.ownerName],
  ];
  // One card: the eTag (QR, number, status) on top when the vehicle has one, the vehicle's details underneath.
  return (
    <ScreenShell title="Vehicle Details">
      <Reveal><Glass radius={26} tone="strong" style={s.card}>
        {etags.loading ? (
          <Skeleton height={220} radius={22} style={{ marginBottom: spacing.md }} />
        ) : tags.length ? (
          <>
            <Text style={s.tagTitle}>Vehicle eTag</Text>
            {tags.map((t, i) => {
              const active = t.status === 'active';
              return (
                <View key={t.code} style={[s.tag, i > 0 && s.tagSep]}>
                  <View style={s.qr}><QRCode value={t.code} size={150} /></View>
                  <Text style={s.k}>eTag number</Text>
                  <Text style={s.tagCode} selectable>{t.code}</Text>
                  <View style={[s.status, active && s.statusOn]}>
                    <Icon name={active ? 'checkmark-circle' : 'time-outline'} size={14} color={active ? colors.accent : colors.muted} />
                    <Text style={[s.statusText, active && { color: colors.accent }]}>
                      {active ? 'Active' : 'Not activated'}{t.assignedAt ? ` · since ${new Date(t.assignedAt).toLocaleDateString()}` : ''}
                    </Text>
                  </View>
                </View>
              );
            })}
            <View style={s.divider} />
          </>
        ) : null}

        <Text style={s.tagTitle}>Vehicle details</Text>
        {rows.filter(([, val]) => val).map(([k, val]) => (
          <View key={k} style={s.kv}><Text style={s.k}>{k}</Text><Text style={s.v}>{val}</Text></View>
        ))}
      </Glass></Reveal>

      <Text style={[s.sub, { marginTop: spacing.md }]}>Owner contact details are private.</Text>
    </ScreenShell>
  );
}

export function AddVehicleScreen() {
  const nav = useNavigation<Nav>();
  const [reg, setReg] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!isValidVehicleNumber(reg)) { setError('Please enter a valid vehicle number, e.g. TN01AB1234.'); return; }
    setLoading(true);
    setError(null);
    try {
      await addVehicle({ registrationNumber: reg, make: make.trim() || undefined, model: model.trim() || undefined });
      nav.replace('ViewETag'); // new vehicle comes with its QR eTag
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally { setLoading(false); }
  };

  return (
    <ScreenShell title="Add Vehicle">
      <Reveal index={0}><FormField label="Vehicle number" value={reg} onChangeText={(t) => { setReg(normalizeVehicleNumber(t).slice(0, 12)); setError(null); }} placeholder="e.g. TN01AB1234" autoCapitalize="characters" autoCorrect={false} /></Reveal>
      <Reveal index={1}><FormField label="Make (optional)" value={make} onChangeText={setMake} placeholder="e.g. Honda, Maruti Suzuki, Hyundai" autoCapitalize="words" autoCorrect={false} /></Reveal>
      <Reveal index={2}><FormField label="Model (optional)" value={model} onChangeText={setModel} placeholder="e.g. City, Swift, Creta" autoCapitalize="words" autoCorrect={false} /></Reveal>
      {error ? <View style={{ marginBottom: spacing.md }}><Banner kind="error" text={error} /></View> : null}
      <Button title="Add Vehicle" onPress={submit} loading={loading} disabled={!reg} />
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  rowIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  trash: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.errorBg },
  reg: { fontSize: 17, fontWeight: '600', color: colors.text, letterSpacing: 0.5 },
  sub: { fontSize: font.small, color: colors.muted },
  card: { padding: 20 },
  kv: { paddingVertical: 10 },
  k: { fontSize: 12, color: colors.muted, marginBottom: 2, fontWeight: '600' },
  v: { fontSize: 18, fontWeight: '700', color: colors.text },
  tagTitle: { fontFamily: fonts.display, fontSize: 19, color: colors.text, letterSpacing: -0.5, marginBottom: 4 },
  tag: { alignItems: 'center', paddingTop: spacing.md, gap: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.lg },
  tagSep: { marginTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  qr: { padding: 14, backgroundColor: '#FFFFFF', borderRadius: 22, marginBottom: spacing.md },
  tagCode: { fontSize: 20, fontWeight: '700', letterSpacing: 1.2, color: colors.text },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.tile },
  statusOn: { backgroundColor: 'rgba(212,180,131,0.14)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(212,180,131,0.45)' },
  statusText: { fontSize: 12.5, fontWeight: '600', color: colors.muted },
});

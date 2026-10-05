import React, { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { colors, font, radius, shadow, spacing } from '../theme';
import { addVehicle, removeVehicle, getMyVehicles, Vehicle } from '../api/home';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { isValidVehicleNumber, normalizeVehicleNumber } from '../utils/vehicle';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

function VehicleRow({ v, onPress, onRemove }: { v: Vehicle; onPress: () => void; onRemove: () => void }) {
  return (
    <Pressable style={s.row} accessibilityRole="button" onPress={onPress}>
      <View style={s.rowIcon}><Icon name="car-outline" size={26} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.reg}>{v.registrationNumber}</Text>
        <Text style={s.sub}>{[v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'}</Text>
      </View>
      <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${v.registrationNumber}`} style={s.trash}>
        <Icon name="trash-outline" size={20} color="#DC2626" />
      </Pressable>
    </Pressable>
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
          {data!.map((v) => <VehicleRow key={v.id} v={v} onPress={() => nav.navigate('VehicleDetails', { vehicle: v })} onRemove={() => askRemove(v)} />)}
        </View>
      )}
    </ScreenShell>
  );
}

export function VehicleDetailsScreen() {
  const { params } = useRoute<RouteProp<AppStackParams, 'VehicleDetails'>>();
  const v = params.vehicle;
  const rows: [string, string | null | undefined][] = [
    ['Registration number', v.registrationNumber],
    ['Make', v.make], ['Model', v.model],
    ['Owner', v.ownerName],
  ];
  return (
    <ScreenShell title="Vehicle Details">
      <View style={s.card}>
        {rows.filter(([, val]) => val).map(([k, val]) => (
          <View key={k} style={s.kv}><Text style={s.k}>{k}</Text><Text style={s.v}>{val}</Text></View>
        ))}
      </View>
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
      <Field label="Vehicle number" value={reg} onChange={(t) => { setReg(normalizeVehicleNumber(t).slice(0, 12)); setError(null); }} placeholder="e.g. TN01AB1234" caps />
      <Field label="Make (optional)" value={make} onChange={setMake} placeholder="e.g. Honda, Maruti Suzuki, Hyundai" />
      <Field label="Model (optional)" value={model} onChange={setModel} placeholder="e.g. City, Swift, Creta" />
      {error ? <View style={{ marginBottom: spacing.md }}><Banner kind="error" text={error} /></View> : null}
      <Button title="Add Vehicle" onPress={submit} loading={loading} disabled={!reg} />
    </ScreenShell>
  );
}

function Field({ label, value, onChange, placeholder, caps }: { label: string; value: string; onChange: (t: string) => void; placeholder: string; caps?: boolean }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        style={s.input} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.muted}
        autoCapitalize={caps ? 'characters' : 'words'} autoCorrect={false} accessibilityLabel={label}
      />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, ...shadow },
  rowIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E0F2FE', alignItems: 'center', justifyContent: 'center' },
  trash: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEF2F2' },
  reg: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: 0.5 },
  sub: { fontSize: font.small, color: colors.muted },
  card: { borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, padding: 16, ...shadow },
  kv: { paddingVertical: 10 },
  k: { fontSize: 12, color: colors.muted, marginBottom: 2 },
  v: { fontSize: 17, fontWeight: '600', color: colors.text },
  label: { fontSize: font.small, fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: { height: 52, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius, paddingHorizontal: 14, fontSize: font.body, color: colors.text },
});

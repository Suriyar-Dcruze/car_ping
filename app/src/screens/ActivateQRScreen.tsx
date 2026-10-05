import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { FormField } from '../components/FormField';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Glass } from '../components/Glass';
import { PressableScale, Reveal } from '../components/motion';
import { colors, font, spacing } from '../theme';
import { activateEtag, ETag, getMyVehicles } from '../api/home';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

// Accepts a raw code or a scanned URL; the server re-validates everything.
const extractCode = (raw: string) => {
  const t = raw.trim();
  try { const u = new URL(t); return (u.searchParams.get('code') || u.pathname.split('/').filter(Boolean).pop() || '').toUpperCase(); } catch { return t.toUpperCase(); }
};
const isCode = (c: string) => /^[A-Z0-9-]{6,64}$/.test(c);

export function ActivateQRScreen() {
  const nav = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<AppStackParams, 'ActivateQR'>>();
  const vehicles = useAsync(getMyVehicles);
  const [code, setCode] = useState('');
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ETag | null>(null);

  // A code arriving from the scanner fills the field.
  useEffect(() => { if (params?.code) { setCode(extractCode(params.code)); setError(null); } }, [params?.code]);
  // Pre-select when there is only one vehicle.
  useEffect(() => { if (vehicles.data?.length === 1) setVehicleId(vehicles.data[0].id); }, [vehicles.data]);

  const submit = async () => {
    const c = extractCode(code);
    if (!isCode(c)) { setError('Please enter a valid QR code.'); return; }
    if (!vehicleId) { setError('Please select a vehicle.'); return; }
    setLoading(true);
    setError(null);
    try {
      setDone(await activateEtag(c, vehicleId));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally { setLoading(false); }
  };

  if (done) {
    return (
      <ScreenShell title="Activate QR">
        <EmptyState icon="checkmark-circle-outline" title="QR activated" message={`${done.code} is now linked to ${done.vehicle}.`}>
          <View style={{ gap: 12, alignSelf: 'stretch' }}>
            <Button title="View eTag" onPress={() => nav.replace('ViewETag')} />
            <Button title="Done" onPress={() => nav.goBack()} />
          </View>
        </EmptyState>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title="Activate QR">
      <Text style={s.intro}>Enter the code printed on your Carping QR sticker, or scan it, and choose the vehicle it belongs to.</Text>

      <FormField
        label="QR code" required value={code} placeholder="CRP-XXXXXXXX"
        onChangeText={(t) => { setCode(t.toUpperCase()); setError(null); }}
        autoCapitalize="characters" autoCorrect={false}
      />
      <PressableScale style={s.scan} accessibilityRole="button" onPress={() => nav.navigate('QRScanner', { purpose: 'activate' })}>
        <Icon name="scan-outline" size={20} color={colors.link} />
        <Text style={s.scanText}>Scan QR instead</Text>
      </PressableScale>

      <Text style={s.label}>Vehicle<Text style={{ color: '#EF4444' }}>*</Text></Text>
      {vehicles.loading ? <Skeleton height={64} radius={16} /> : vehicles.error ? <ErrorState error={vehicles.error} onRetry={vehicles.retry} /> :
        vehicles.data && vehicles.data.length === 0 ? (
          <View style={s.none}>
            <Text style={s.noneText}>Add a vehicle first to link your QR.</Text>
            <Button title="Add Vehicle" onPress={() => nav.navigate('AddVehicle')} />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {vehicles.data!.map((v) => {
              const on = v.id === vehicleId;
              return (
                <PressableScale key={v.id} scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { setVehicleId(v.id); setError(null); }}>
                  <Glass radius={22} tone={on ? 'tint' : 'default'} style={[s.veh, on && s.vehOn]}>
                    <Icon name="car-outline" size={24} color={colors.link} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.reg}>{v.registrationNumber}</Text>
                      <Text style={s.sub}>{[v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'}</Text>
                    </View>
                    <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.primaryDeep : colors.inactive} />
                  </Glass>
                </PressableScale>
              );
            })}
          </View>
        )}

      {error ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}
      <View style={{ marginTop: spacing.lg }}>
        <Button title="Activate QR" onPress={submit} loading={loading} disabled={!code || !vehicleId} />
      </View>
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  intro: { fontSize: font.body, color: colors.muted, marginBottom: spacing.lg, lineHeight: 22 },
  scan: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: -6, marginBottom: spacing.lg, paddingVertical: 6 },
  scanText: { color: colors.link, fontWeight: '600', fontSize: font.body },
  label: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 10, marginLeft: 6 },
  veh: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  vehOn: { shadowColor: '#0EA5E9', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
  reg: { fontSize: 16, fontWeight: '700', color: colors.text, letterSpacing: 0.5 },
  sub: { fontSize: font.small, color: colors.muted },
  none: { gap: 12 },
  noneText: { color: colors.muted, fontSize: font.body },
});

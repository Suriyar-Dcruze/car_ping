import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell } from '../components/ScreenShell';
import { TagStatus } from './InfoScreens';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { PressableScale, Reveal } from '../components/motion';
import { fonts, makeStyles, spacing, useTheme } from '../theme';
import { activateEtag, ETag, getMyVehicles } from '../api/home';
import { ApiError } from '../api/client';
import { etagLink } from '../utils/etag';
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
  const { colors } = useTheme();
  const s = useS();
  const { params } = useRoute<RouteProp<AppStackParams, 'ActivateQR'>>();
  const vehicles = useAsync(getMyVehicles);
  const [code, setCode] = useState('');
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ETag | null>(null);
  const [focused, setFocused] = useState(false);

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

  const ready = !!code && !!vehicleId;

  if (done) {
    return (
      <ScreenShell title="Activate QR" inline>
        <Reveal><View style={[s.card, s.doneCard]}>
          <View style={s.doneIcon}><Icon name="checkmark" size={26} color={colors.accent} /></View>
          <Text style={s.doneTitle}>QR activated</Text>
          <Text style={s.doneText}>
            <Text style={s.mono}>{done.code}</Text> is now linked to <Text style={s.mono}>{done.vehicle}</Text>.
          </Text>
          <View style={s.qr}><QRCode value={etagLink(done.code)} size={130} /></View>
          <TagStatus status={done.status} at={done.assignedAt} />
        </View></Reveal>
        <View style={{ gap: 12, marginTop: 18 }}>
          <Button title="View eTag" variant="accent" onPress={() => nav.replace('ViewETag')} />
          <Button title="Done" variant="soft" onPress={() => nav.goBack()} />
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title="Activate QR" inline>
      <Text style={s.intro}>Enter the code printed on your Carping QR sticker, or scan it, and choose the vehicle it belongs to.</Text>

      <Reveal index={0}><View style={s.card}>
        <View style={s.stepHead}>
          <Text style={s.step}>1. QR code <Text style={s.star}>*</Text></Text>
          <PressableScale onPress={() => nav.navigate('QRScanner', { purpose: 'activate' })} hitSlop={8} scaleTo={0.94} accessibilityRole="button" accessibilityLabel="Scan QR instead" style={s.scan}>
            <MaterialCommunityIcons name="qrcode-scan" size={13} color={colors.text} />
            <Text style={s.scanText}>Scan QR instead</Text>
          </PressableScale>
        </View>
        <TextInput
          value={code}
          onChangeText={(t) => { setCode(t.toUpperCase()); setError(null); }}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          placeholder="CRP-XXXXXXXX" placeholderTextColor={colors.muted}
          autoCapitalize="characters" autoCorrect={false}
          accessibilityLabel="QR code"
          style={[s.codeInput, focused && s.codeFocus]}
        />
      </View></Reveal>

      <Text style={[s.step, s.stepOut]}>2. Pick vehicle <Text style={s.star}>*</Text></Text>
      {vehicles.loading ? <View style={{ gap: 10 }}>{[0, 1].map((i) => <Skeleton key={i} height={64} radius={16} />)}</View> : vehicles.error ? <ErrorState error={vehicles.error} onRetry={vehicles.retry} /> :
        vehicles.data && vehicles.data.length === 0 ? (
          <View style={[s.card, { gap: 12 }]}>
            <Text style={s.noneText}>Add a vehicle first to link your QR.</Text>
            <Button title="Add Vehicle" onPress={() => nav.navigate('AddVehicle')} />
          </View>
        ) : (
          <View style={{ gap: 10 }} accessibilityRole="radiogroup">
            {vehicles.data!.map((v, i) => {
              const on = v.id === vehicleId;
              return (
                <Reveal key={v.id} index={i + 1}>
                  <PressableScale scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={v.registrationNumber} onPress={() => { setVehicleId(v.id); setError(null); }}>
                    <View style={[s.veh, on && s.vehOn]}>
                      <View style={s.vehIcon}><Icon name="car-outline" size={17} color={colors.link} /></View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.reg} numberOfLines={1}>{v.registrationNumber}</Text>
                        <Text style={s.sub} numberOfLines={1}>{[v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'}</Text>
                      </View>
                      <View style={[s.radio, on && s.radioOn]}>{on ? <Icon name="checkmark" size={12} color={colors.onPrimary} /> : null}</View>
                    </View>
                  </PressableScale>
                </Reveal>
              );
            })}
          </View>
        )}

      {error ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}
      <PressableScale
        onPress={ready && !loading ? submit : undefined} disabled={!ready || loading} scaleTo={0.97}
        accessibilityRole="button" accessibilityLabel="Activate QR" accessibilityState={{ disabled: !ready, busy: loading }}
        style={[s.cta, !ready && { opacity: 0.45 }]}
      >
        {loading ? <ActivityIndicator color={colors.onAccent} /> : (
          <><MaterialCommunityIcons name="qrcode-scan" size={17} color={colors.onAccent} /><Text style={s.ctaText}>Activate QR</Text></>
        )}
      </PressableScale>
    </ScreenShell>
  );
}

const useS = makeStyles(({ colors, glass, scheme }) => ({
  intro: { fontSize: 13.5, color: colors.muted, marginBottom: 16, lineHeight: 20 },
  card: {
    padding: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardBorder,
    shadowColor: '#000000', shadowOpacity: glass.shadowOpacity * 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  stepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  step: { fontSize: 13.5, fontWeight: '600', color: colors.text },
  stepOut: { marginTop: 22, marginBottom: 10, marginLeft: 2 },
  star: { color: colors.error },
  scan: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  scanText: { fontSize: 12, fontWeight: '500', color: colors.text },
  codeInput: {
    height: 48, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.tile, borderWidth: 1, borderColor: 'transparent',
    fontFamily: fonts.monoBold, fontSize: 15, letterSpacing: 1, color: colors.text,
  },
  codeFocus: { borderColor: colors.accent },
  veh: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  vehOn: { borderColor: colors.link, borderWidth: 1.5 },
  vehIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  reg: { fontFamily: fonts.monoBold, fontSize: 14.5, color: colors.text, letterSpacing: 0.6 },
  sub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.inactive, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  noneText: { color: colors.muted, fontSize: 14 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, borderRadius: 27, marginTop: 22, backgroundColor: colors.accentSolid },
  ctaText: { fontSize: 16, fontWeight: '600', color: colors.onAccent },
  doneCard: { alignItems: 'center', paddingVertical: 24 },
  doneIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { marginTop: 12, fontSize: 20, fontWeight: '700', color: colors.text },
  doneText: { marginTop: 6, fontSize: 13.5, lineHeight: 20, color: colors.muted, textAlign: 'center' },
  mono: { fontFamily: fonts.monoBold, color: colors.text },
  qr: { marginTop: 18, marginBottom: 6, padding: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: scheme === 'dark' ? 0 : 1, borderColor: 'rgba(27,47,91,0.1)' },
}));

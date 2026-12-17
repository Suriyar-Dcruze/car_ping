import React, { useCallback, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { PressableScale, Reveal } from '../components/motion';
import { fonts, makeStyles, spacing, useTheme } from '../theme';
import { addVehicle, removeVehicle, getETagsByVehicle, Vehicle, VehicleETags } from '../api/home';
import { TagStatus } from './InfoScreens';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { isValidVehicleNumber, normalizeVehicleNumber } from '../utils/vehicle';
import { etagLink } from '../utils/etag';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

/** eTag state under the model: active code (terracotta chip), sticker not activated (slate), or none (terracotta Activate). */
function TagChip({ etags, onActivate }: { etags: VehicleETags['etags']; onActivate: () => void }) {
  const s = useS();
  const active = etags.find((t) => t.status === 'active');
  if (active) return <View style={[s.chip, s.chipOn]}><Text style={s.chipCode} numberOfLines={1}>{active.code}</Text></View>;
  if (etags.length) return <View style={[s.chip, s.chipOff]}><Text style={s.chipText}>Not activated</Text></View>;
  return (
    <PressableScale onPress={onActivate} hitSlop={8} scaleTo={0.92} accessibilityRole="button" accessibilityLabel="Activate a QR for this vehicle" style={[s.chip, s.chipGo]}>
      <Text style={s.chipGoText}>Activate</Text>
    </PressableScale>
  );
}

function VehicleRow({ item, onPress, onRemove, onActivate, index }: { item: VehicleETags; onPress: () => void; onRemove: () => void; onActivate: () => void; index: number }) {
  const { colors } = useTheme();
  const s = useS();
  const v = item.vehicle;
  return (
    <Reveal index={index}>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${v.registrationNumber}, open details`} onPress={onPress} scaleTo={0.98}>
        <View style={s.row}>
          <View style={s.rowIcon}><Icon name="car-outline" size={19} color={colors.link} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.reg} numberOfLines={1}>{v.registrationNumber}</Text>
            <Text style={s.sub} numberOfLines={1}>{[v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'}</Text>
            <TagChip etags={item.etags} onActivate={onActivate} />
          </View>
          <PressableScale onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${v.registrationNumber}`} style={s.trash}>
            <Icon name="trash-outline" size={17} color={colors.error} />
          </PressableScale>
        </View>
      </PressableScale>
    </Reveal>
  );
}

/** My Vehicles: newest first, each with its eTag state; "+ Add" in the header. Refreshes on focus. */
export function MyVehiclesScreen() {
  const nav = useNavigation<Nav>();
  const { colors } = useTheme();
  const s = useS();
  const { data, loading, error, retry } = useAsync(getETagsByVehicle);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const first = useRef(true);
  useFocusEffect(useCallback(() => { if (first.current) { first.current = false; return; } retry(); }, [retry]));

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
  const add = (
    <PressableScale onPress={() => nav.navigate('AddVehicle')} scaleTo={0.94} hitSlop={6} accessibilityRole="button" accessibilityLabel="Add vehicle" style={s.addPill}>
      <Icon name="add" size={15} color={colors.onPrimary} />
      <Text style={s.addPillText}>Add</Text>
    </PressableScale>
  );
  return (
    <ScreenShell title="My Vehicles" inline accessory={add}>
      {loading && !data ? (
        <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={84} radius={18} />)}</View>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : data && data.length === 0 ? (
        <EmptyState icon="car-outline" title="No vehicles added yet" message="Add your vehicle and it gets its own Carping eTag.">
          <Button title="Add Vehicle" onPress={() => nav.navigate('AddVehicle')} />
        </EmptyState>
      ) : (
        <View style={{ gap: 12 }}>
          {removeError ? <Banner kind="error" text={removeError} /> : null}
          {data!.map((item, i) => (
            <VehicleRow
              key={item.vehicle.id} index={i} item={item}
              onPress={() => nav.navigate('VehicleDetails', { vehicle: item.vehicle })}
              onRemove={() => askRemove(item.vehicle)}
              onActivate={() => nav.navigate('ActivateQR')}
            />
          ))}
        </View>
      )}
    </ScreenShell>
  );
}

/** Copies the eTag code; the icon turns into a tick for a moment. */
function CopyButton({ text }: { text: string }) {
  const { colors } = useTheme();
  const s = useS();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await Clipboard.setStringAsync(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard unavailable */ }
  };
  return (
    <PressableScale onPress={copy} hitSlop={8} scaleTo={0.9} accessibilityRole="button" accessibilityLabel={copied ? 'Copied' : `Copy ${text}`} style={s.copy}>
      <Icon name={copied ? 'checkmark' : 'copy-outline'} size={14} color={copied ? colors.accent : colors.link} />
    </PressableScale>
  );
}

/** Vehicle Details: one card with the eTag (QR, copyable number, status) on top and the vehicle's details as rows below. */
export function VehicleDetailsScreen() {
  const s = useS();
  const { colors } = useTheme();
  const { params } = useRoute<RouteProp<AppStackParams, 'VehicleDetails'>>();
  const v = params.vehicle;
  const etags = useAsync(getETagsByVehicle);
  const tags = etags.data?.find((x) => x.vehicle.id === v.id)?.etags ?? [];
  const rows: [string, string | null | undefined, boolean][] = [
    ['Registration number', v.registrationNumber, true],
    ['Make', v.make, false],
    ['Model', v.model, false],
  ];
  return (
    <ScreenShell title="Vehicle Details" inline>
      <Reveal><View style={s.detail}>
        {etags.loading ? (
          <View style={{ padding: 18 }}><Skeleton height={230} radius={16} /></View>
        ) : tags.map((t, i) => (
          <View key={t.code} style={[s.tag, i > 0 && s.tagSep]}>
            <View style={s.qr}><QRCode value={etagLink(t.code)} size={140} /></View>
            <Text style={s.k}>eTag number</Text>
            <View style={s.codeRow}>
              <Text style={s.tagCode} selectable>{t.code}</Text>
              <CopyButton text={t.code} />
            </View>
            <TagStatus status={t.status} at={t.assignedAt} since />
          </View>
        ))}
        {rows.filter(([, val]) => val).map(([k, val, mono], i) => (
          <View key={k} style={[s.kv, (i > 0 || tags.length > 0 || etags.loading) && s.kvLine]}>
            <Text style={s.kLabel}>{k}</Text>
            <Text style={[s.v, mono && s.vMono]} numberOfLines={1}>{val}</Text>
          </View>
        ))}
      </View></Reveal>

      <View style={s.private}>
        <Icon name="lock-closed-outline" size={12} color={colors.muted} />
        <Text style={s.privateText}>Owner contact details are private.</Text>
      </View>
    </ScreenShell>
  );
}

export function AddVehicleScreen() {
  const { colors } = useTheme();
  const s = useS();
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

  const [focus, setFocus] = useState<'reg' | 'make' | 'model' | null>(null);
  return (
    <ScreenShell title="Add Vehicle" inline>
      <Reveal index={0}><View style={s.formCard}>
        <Text style={s.label}>Vehicle number <Text style={s.star}>*</Text></Text>
        <View style={[s.plate, focus === 'reg' && s.plateFocus, !!error && s.plateErr]}>
          <View style={s.ind}><Text style={s.indText}>IND</Text></View>
          <TextInput
            value={reg}
            onChangeText={(t) => { setReg(normalizeVehicleNumber(t).slice(0, 12)); setError(null); }}
            onFocus={() => setFocus('reg')} onBlur={() => setFocus(null)}
            placeholder="E.G. TN01AB1234" placeholderTextColor={colors.muted}
            autoCapitalize="characters" autoCorrect={false} maxLength={12}
            accessibilityLabel="Vehicle number"
            style={s.plateInput}
          />
        </View>
        <Text style={s.help}>Standard Indian plates and BH-series plates are accepted.</Text>

        <Text style={[s.label, { marginTop: 18 }]}>Make <Text style={s.opt}>(optional)</Text></Text>
        <TextInput
          value={make} onChangeText={setMake} maxLength={60}
          onFocus={() => setFocus('make')} onBlur={() => setFocus(null)}
          placeholder="e.g. Honda, Maruti Suzuki, Hyundai" placeholderTextColor={colors.muted}
          autoCapitalize="words" autoCorrect={false} accessibilityLabel="Make, optional"
          style={[s.input, focus === 'make' && s.inputFocus]}
        />

        <Text style={[s.label, { marginTop: 18 }]}>Model <Text style={s.opt}>(optional)</Text></Text>
        <TextInput
          value={model} onChangeText={setModel} maxLength={60}
          onFocus={() => setFocus('model')} onBlur={() => setFocus(null)}
          placeholder="e.g. City, Swift, Creta" placeholderTextColor={colors.muted}
          autoCapitalize="words" autoCorrect={false} accessibilityLabel="Model, optional"
          onSubmitEditing={submit} returnKeyType="done"
          style={[s.input, focus === 'model' && s.inputFocus]}
        />

        {error ? <View style={{ marginTop: 16 }}><Banner kind="error" text={error} /></View> : null}
        <View style={{ marginTop: 22 }}><Button title="Add Vehicle" variant="accent" onPress={submit} loading={loading} disabled={!reg} /></View>
      </View></Reveal>

      <Reveal index={1}><View style={s.note}>
        <MaterialCommunityIcons name="qrcode" size={16} color={colors.link} />
        <Text style={s.noteText}>Your vehicle is given its own active Carping eTag automatically as soon as you save.</Text>
      </View></Reveal>
    </ScreenShell>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  // My Vehicles
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.primary },
  addPillText: { fontSize: 13, fontWeight: '700', color: colors.onPrimary },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardBorder,
    shadowColor: '#000000', shadowOpacity: glass.shadowOpacity * 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  rowIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  trash: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.errorBg },
  reg: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.text, letterSpacing: 0.6 },
  sub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  chip: { alignSelf: 'flex-start', maxWidth: 160, marginTop: 7, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7 },
  chipOn: { backgroundColor: colors.accentSoft },
  chipOff: { backgroundColor: colors.fillStrong },
  chipGo: { backgroundColor: colors.accentSolid },
  chipCode: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.accent, letterSpacing: 0.4 },
  chipText: { fontSize: 11, fontWeight: '600', color: colors.muted },
  chipGoText: { fontSize: 11, fontWeight: '700', color: colors.onAccent },
  // Vehicle details
  detail: {
    borderRadius: 20, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardBorder, overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: glass.shadowOpacity * 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  tag: { alignItems: 'center', paddingTop: 22, paddingBottom: 18, paddingHorizontal: 16 },
  tagSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  qr: { padding: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(27,47,91,0.1)', marginBottom: 14 },
  k: { fontSize: 11.5, color: colors.muted },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  tagCode: { fontFamily: fonts.monoBold, fontSize: 15, letterSpacing: 1, color: colors.text },
  copy: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  kv: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 15 },
  kvLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  kLabel: { fontSize: 12.5, color: colors.muted },
  v: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: colors.text, textAlign: 'right' },
  vMono: { fontFamily: fonts.monoBold, fontSize: 14.5, letterSpacing: 0.8 },
  private: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14 },
  privateText: { fontSize: 12, color: colors.muted },
  // Add vehicle
  formCard: {
    padding: 18, borderRadius: 20, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardBorder,
    shadowColor: '#000000', shadowOpacity: glass.shadowOpacity * 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  label: { fontSize: 13.5, fontWeight: '600', color: colors.text, marginBottom: 8 },
  star: { color: colors.error },
  opt: { fontSize: 12, fontWeight: '400', color: colors.muted },
  plate: { flexDirection: 'row', alignItems: 'stretch', height: 50, borderRadius: 12, borderWidth: 1.5, borderColor: colors.link, overflow: 'hidden', backgroundColor: colors.card },
  plateFocus: { borderColor: colors.accent },
  plateErr: { borderColor: colors.error },
  ind: { width: 46, backgroundColor: '#1B2F5B', alignItems: 'center', justifyContent: 'center' },
  indText: { fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF', letterSpacing: 0.8 },
  plateInput: { flex: 1, paddingHorizontal: 14, fontFamily: fonts.mono, fontSize: 16, letterSpacing: 1, color: colors.text },
  help: { fontSize: 11.5, lineHeight: 16, color: colors.muted, marginTop: 7 },
  input: { height: 46, borderRadius: 12, paddingHorizontal: 14, fontSize: 14.5, color: colors.text, backgroundColor: colors.tile, borderWidth: 1, borderColor: 'transparent' },
  inputFocus: { borderColor: colors.accent },
  note: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, paddingHorizontal: 16, paddingVertical: 13, borderRadius: 16,
    backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.muted },
}));

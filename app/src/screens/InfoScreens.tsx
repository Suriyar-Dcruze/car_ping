import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import type { AppStackParams } from '../navigation';
import QRCode from 'react-native-qrcode-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Glass } from '../components/Glass';
import { PressableScale, Reveal } from '../components/motion';
import { font, fonts, makeStyles, spacing, useTheme } from '../theme';
import { getCallLimit, getETagsByVehicle } from '../api/home';
import { useAsync } from '../hooks/useAsync';
import { VIDEO_DEMO_URL } from '../config';
import { etagLink } from '../utils/etag';

// How the allowance works: shown under the meter on Call Limit.
const RULES: { icon: React.ComponentProps<typeof Icon>['name']; title: string; text: string }[] = [
  { icon: 'checkmark-circle-outline', title: 'Only answered calls count', text: 'Missed, declined, or 30-second unanswered rings never use your allowance.' },
  { icon: 'chatbox-outline', title: 'Chats stay unlimited', text: 'Messaging vehicle owners never counts toward your call limit.' },
  { icon: 'lock-closed-outline', title: 'Numbers stay hidden', text: 'Every call connects privately in-app without sharing phone numbers.' },
];

/** Call Limit: a meter card ("3 / 10", calls remaining, a progress bar) and how the allowance works. */
export function CallLimitScreen() {
  const { colors } = useTheme();
  const s = useS();
  const { data, loading, error, retry } = useAsync(getCallLimit);
  const left = data ? Math.max(data.limit - data.used, 0) : 0;
  return (
    <ScreenShell title="Call Limit">
      {loading ? <Skeleton height={150} radius={18} /> : error ? <ErrorState error={error} onRetry={retry} /> : (
        <Reveal>
          <View style={s.meter} accessible accessibilityLabel={`${data!.used} of ${data!.limit} calls used, ${left} remaining`}>
            <View style={s.meterTop}>
              <Text style={s.meterLabel}>Calls used</Text>
              <View style={[s.leftPill, !left && { backgroundColor: colors.errorBg }]}>
                <Text style={[s.leftText, !left && { color: colors.error }]}>{left} {left === 1 ? 'call' : 'calls'} remaining</Text>
              </View>
            </View>
            <Text style={s.big}>{data!.used}<Text style={s.of}> / {data!.limit}</Text></Text>
            <View style={s.track}><View style={[s.fill, { width: `${Math.min(100, data!.limit ? (data!.used / data!.limit) * 100 : 0)}%` }]} /></View>
            <View style={s.scale}>
              <Text style={s.scaleText}>0 used</Text>
              <Text style={s.scaleText}>{data!.limit} limit</Text>
            </View>
          </View>
        </Reveal>
      )}
      <Text style={s.rulesTitle} accessibilityRole="header">How your allowance works</Text>
      <Reveal index={1}>
        <View style={s.rules}>
          {RULES.map((r, i) => (
            <View key={r.title} style={[s.rule, i > 0 && s.ruleLine]}>
              <View style={s.ruleIcon}><Icon name={r.icon} size={16} color={colors.text} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.ruleTitle}>{r.title}</Text>
                <Text style={s.ruleText}>{r.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </Reveal>
    </ScreenShell>
  );
}

/** eTag status pill: terracotta "Active · date" or slate "Not activated · date". */
export function TagStatus({ status, at, since }: { status: string; at: string | null; since?: boolean }) {
  const { colors } = useTheme();
  const s = useS();
  const on = status === 'active';
  const date = at ? `${since ? ' · since ' : ' · '}${new Date(at).toLocaleDateString()}` : '';
  return (
    <View style={[s.pill, on && s.pillOn]}>
      <Icon name={on ? 'checkmark-circle-outline' : 'time-outline'} size={13} color={on ? colors.accent : colors.muted} />
      <Text style={[s.pillText, on && { color: colors.accent }]}>{on ? 'Active' : 'Not activated'}{date}</Text>
    </View>
  );
}

/**
 * View eTag: one ticket per vehicle. The header band is cobalt when the vehicle has an active eTag, slate otherwise;
 * the body shows each sticker's QR, code and status, or an Activate QR prompt when it has none.
 */
export function ViewETagScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const { colors } = useTheme();
  const s = useS();
  const { data, loading, error, retry } = useAsync(getETagsByVehicle);
  return (
    <ScreenShell title="View eTag" inline>
      {loading ? <View style={{ gap: 14 }}><Skeleton height={300} radius={20} /><Skeleton height={300} radius={20} /></View> : error ? <ErrorState error={error} onRetry={retry} /> : data!.length === 0 ? (
        <EmptyState icon="car-outline" title="No vehicles yet" message="Add a vehicle, then activate a QR for it to see its eTag here.">
          <Button title="Add Vehicle" onPress={() => nav.navigate('AddVehicle')} />
        </EmptyState>
      ) : (
        <View style={{ gap: 14 }}>
          {data!.map(({ vehicle, etags }, i) => {
            const live = etags.some((t) => t.status === 'active');
            const fg = live ? '#FFFFFF' : colors.text;
            return (
              <Reveal key={vehicle.id} index={i}><View style={s.ticket}>
                <View style={[s.band, live && s.bandLive]}>
                  <View style={[s.bandIcon, live && s.bandIconLive]}><Icon name="car-outline" size={17} color={fg} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.bandReg, { color: fg }]} numberOfLines={1}>{vehicle.registrationNumber}</Text>
                    <Text style={[s.bandSub, live && { color: 'rgba(255,255,255,0.7)' }]} numberOfLines={1}>
                      {[vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Vehicle'}
                    </Text>
                  </View>
                  <View style={[s.count, live && s.countLive]}>
                    <Text style={[s.countText, live && { color: '#FFFFFF' }]}>{etags.length} {etags.length === 1 ? 'tag' : 'tags'}</Text>
                  </View>
                </View>
                {etags.length === 0 ? (
                  <View style={s.noTag}>
                    <Text style={s.noTagText}>No QR registered to this vehicle yet.</Text>
                    <PressableScale onPress={() => nav.navigate('ActivateQR')} scaleTo={0.95} accessibilityRole="button" accessibilityLabel={`Activate a QR for ${vehicle.registrationNumber}`} style={s.activate}>
                      <MaterialCommunityIcons name="qrcode-scan" size={15} color={colors.onAccent} />
                      <Text style={s.activateText}>Activate QR</Text>
                    </PressableScale>
                  </View>
                ) : etags.map((t, j) => (
                  <ETagItem key={t.code} code={t.code} status={t.status} assignedAt={t.assignedAt} separated={j > 0} />
                ))}
              </View></Reveal>
            );
          })}
        </View>
      )}
    </ScreenShell>
  );
}

// The SVG instance react-native-qrcode-svg hands to getRef; toDataURL gives a base64 PNG (no data: prefix).
type QRSvg = { toDataURL: (cb: (base64: string) => void, opts?: { width?: number; height?: number }) => void };

const EXPORT_PX = 1024; // sharp enough to print as a sticker

const showError = (msg: string) => (Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Download failed', msg));

/** Web: triggers a PNG file download. Native: writes the PNG to cache and opens the share sheet (Save Image / Files / apps). */
async function savePng(base64: string, name: string) {
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = `data:image/png;base64,${base64}`;
    a.download = `${name}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('Saving files is not available on this device.');
  const file = new File(Paths.cache, `${name}.png`);
  if (file.exists) file.delete();
  file.create();
  file.write(base64, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: `Save eTag ${name}` });
}

/** One eTag sticker: its QR, code, status and a Download button that saves the QR as a PNG. */
function ETagItem({ code, status, assignedAt, separated }: { code: string; status: string; assignedAt: string | null; separated: boolean }) {
  const { colors } = useTheme();
  const s = useS();
  const qrRef = useRef<QRSvg | null>(null);
  const [busy, setBusy] = useState(false);

  const download = () => {
    const svg = qrRef.current;
    if (!svg || busy) return;
    setBusy(true);
    svg.toDataURL((base64) => {
      savePng(base64, code)
        .catch((e: unknown) => showError(e instanceof Error ? e.message : 'Could not save the eTag. Please try again.'))
        .finally(() => setBusy(false));
    }, { width: EXPORT_PX, height: EXPORT_PX });
  };

  return (
    <View style={[s.tag, separated && s.tagSep]}>
      {/* quietZone keeps a white margin in the downloaded image so scanners read it reliably */}
      <View style={s.qr}><QRCode value={etagLink(code)} size={150} quietZone={10} getRef={(r: QRSvg | null) => { qrRef.current = r; }} /></View>
      <Text style={s.code} selectable>{code}</Text>
      <TagStatus status={status} at={assignedAt} />
      <PressableScale onPress={download} disabled={busy} scaleTo={0.95} accessibilityRole="button" accessibilityLabel={`Download eTag ${code}`} accessibilityState={{ busy }} style={s.download}>
        {busy ? <ActivityIndicator size="small" color={colors.text} /> : <Icon name="download-outline" size={16} color={colors.text} />}
        <Text style={s.downloadText}>{busy ? 'Preparing…' : 'Download eTag'}</Text>
      </PressableScale>
    </View>
  );
}

// Placeholder: a backend/config-provided URL will be played here later (needs a video player package).
export function DemoScreen() {
  const { colors } = useTheme();
  const s = useS();
  return (
    <ScreenShell title="Carping Demo">
      <Reveal><View style={s.video}><PressableScale><Glass radius={40} style={s.play}><Icon name="play" size={34} color={colors.text} /></Glass></PressableScale></View></Reveal>
      <Text style={[s.sub, { marginTop: spacing.md, textAlign: 'center' }]}>
        {VIDEO_DEMO_URL ? 'Demo video will play here.' : 'Demo video coming soon.'}
      </Text>
    </ScreenShell>
  );
}

const useS = makeStyles(({ colors, glass, scheme }) => ({
  meter: { padding: 18, borderRadius: 18, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border },
  meterTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  meterLabel: { fontSize: 13, fontWeight: '500', color: colors.muted },
  leftPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.accentSoft },
  leftText: { fontFamily: fonts.mono, fontSize: 12, color: colors.accent },
  big: { fontFamily: fonts.monoBold, fontSize: 34, color: colors.text, marginTop: 6 },
  of: { fontFamily: fonts.mono, fontSize: 18, color: colors.muted },
  track: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: colors.fill, marginTop: 14, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.primary },
  scale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  scaleText: { fontFamily: fonts.mono, fontSize: 11.5, color: colors.muted },
  rulesTitle: { fontSize: 14, fontWeight: '600', color: colors.muted, marginTop: 26, marginBottom: 10, marginLeft: 2 },
  rules: { borderRadius: 18, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border, overflow: 'hidden' },
  rule: { flexDirection: 'row', gap: 12, padding: 16 },
  ruleLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  ruleIcon: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  ruleTitle: { fontSize: 14.5, fontWeight: '600', color: colors.text },
  ruleText: { fontSize: 12.5, lineHeight: 18, color: colors.muted, marginTop: 3 },
  sub: { fontSize: font.small, color: colors.muted },
  ticket: { borderRadius: 20, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardBorder, overflow: 'hidden', shadowColor: '#000000', shadowOpacity: glass.shadowOpacity * 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  band: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.tile },
  bandLive: { backgroundColor: scheme === 'dark' ? '#22396B' : '#1B2F5B' },
  bandIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  bandIconLive: { backgroundColor: 'rgba(255,255,255,0.14)' },
  bandReg: { fontFamily: fonts.monoBold, fontSize: 15, letterSpacing: 0.6 },
  bandSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  count: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.fillStrong },
  countLive: { backgroundColor: 'rgba(255,255,255,0.16)' },
  countText: { fontFamily: fonts.mono, fontSize: 11.5, color: colors.muted },
  tag: { alignItems: 'center', paddingTop: 20, paddingBottom: 18, paddingHorizontal: 16 },
  tagSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  qr: { padding: 4, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(27,47,91,0.1)' },
  code: { marginTop: 14, fontFamily: fonts.monoBold, fontSize: 16, letterSpacing: 1.2, color: colors.text },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.fillStrong },
  pillOn: { backgroundColor: colors.accentSoft },
  pillText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  noTag: { alignItems: 'center', gap: 12, paddingVertical: 18, paddingHorizontal: 16 },
  noTagText: { fontSize: 13.5, color: colors.muted, textAlign: 'center' },
  activate: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: colors.accentSolid },
  activateText: { fontSize: 14, fontWeight: '700', color: colors.onAccent },
  download: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: colors.fillStrong, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  downloadText: { fontSize: 14, fontWeight: '600', color: colors.text },
  video: { aspectRatio: 16 / 9, borderRadius: 28, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  play: { width: 80, height: 80, alignItems: 'center', justifyContent: 'center' },
}));

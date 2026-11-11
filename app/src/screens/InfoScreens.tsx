import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import type { AppStackParams } from '../navigation';
import QRCode from 'react-native-qrcode-svg';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Glass } from '../components/Glass';
import { PressableScale, Reveal } from '../components/motion';
import { colors, font, spacing } from '../theme';
import { getCallLimit, getETagsByVehicle } from '../api/home';
import { useAsync } from '../hooks/useAsync';
import { VIDEO_DEMO_URL } from '../config';

export function CallLimitScreen() {
  const { data, loading, error, retry } = useAsync(getCallLimit);
  return (
    <ScreenShell title="Call Limit">
      {loading ? <Skeleton height={140} radius={18} /> : error ? <ErrorState error={error} onRetry={retry} /> : (
        <Reveal><Glass radius={30} tone="strong" style={s.card}>
          <Text style={s.big}>{data!.used}/{data!.limit}</Text>
          <Text style={s.sub}>calls used</Text>
          <View style={s.track}><View style={[s.fill, { width: `${Math.min(100, data!.limit ? (data!.used / data!.limit) * 100 : 0)}%` }]} /></View>
          <Text style={[s.sub, { marginTop: spacing.md }]}>{Math.max(data!.limit - data!.used, 0)} calls remaining</Text>
        </Glass></Reveal>
      )}
    </ScreenShell>
  );
}

export function ViewETagScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const { data, loading, error, retry } = useAsync(getETagsByVehicle);
  return (
    <ScreenShell title="View eTag">
      {loading ? <View style={{ gap: 12 }}><Skeleton height={200} radius={18} /><Skeleton height={200} radius={18} /></View> : error ? <ErrorState error={error} onRetry={retry} /> : data!.length === 0 ? (
        <EmptyState icon="car-outline" title="No vehicles yet" message="Add a vehicle, then activate a QR for it to see its eTag here.">
          <Button title="Add Vehicle" onPress={() => nav.navigate('AddVehicle')} />
        </EmptyState>
      ) : (
        <View style={{ gap: spacing.md }}>
          {data!.map(({ vehicle, etags }, i) => (
            <Reveal key={vehicle.id} index={i}><Glass radius={28} tone="strong" style={s.vcard}>
              <View style={s.vhead}>
                <Icon name="car-outline" size={24} color={colors.link} />
                <View style={{ flex: 1 }}>
                  <Text style={s.reg}>{vehicle.registrationNumber}</Text>
                  <Text style={s.sub}>{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Vehicle'}</Text>
                </View>
                <Text style={s.count}>{etags.length} {etags.length === 1 ? 'tag' : 'tags'}</Text>
              </View>
              {etags.length === 0 ? (
                <View style={{ marginTop: spacing.md, gap: 10 }}>
                  <Text style={s.sub}>No QR registered to this vehicle yet.</Text>
                  <Button title="Activate QR" onPress={() => nav.navigate('ActivateQR')} />
                </View>
              ) : etags.map((t) => (
                <View key={t.code} style={s.tag}>
                  <View style={s.qr}><QRCode value={t.code} size={160} /></View>
                  <Text style={s.code}>{t.code}</Text>
                  <Text style={s.sub}>
                    {t.status === 'active' ? 'Active' : 'Not activated'}
                    {t.assignedAt ? ` · ${new Date(t.assignedAt).toLocaleDateString()}` : ''}
                  </Text>
                </View>
              ))}
            </Glass></Reveal>
          ))}
        </View>
      )}
    </ScreenShell>
  );
}

// Placeholder: a backend/config-provided URL will be played here later (needs a video player package).
export function DemoScreen() {
  return (
    <ScreenShell title="Carping Demo">
      <Reveal><View style={s.video}><PressableScale><Glass radius={40} style={s.play}><Icon name="play" size={34} color="#fff" /></Glass></PressableScale></View></Reveal>
      <Text style={[s.sub, { marginTop: spacing.md, textAlign: 'center' }]}>
        {VIDEO_DEMO_URL ? 'Demo video will play here.' : 'Demo video coming soon.'}
      </Text>
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  card: { padding: 28, alignItems: 'center' },
  big: { fontSize: 56, fontWeight: '600', color: colors.text },
  track: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: spacing.md, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.primary },
  sub: { fontSize: font.small, color: colors.muted },
  vcard: { padding: 18 },
  vhead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reg: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: 0.5 },
  count: { fontSize: font.small, fontWeight: '600', color: colors.accent },
  tag: { alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  qr: { padding: 16, backgroundColor: '#fff', borderRadius: 22, shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  code: { marginTop: spacing.md, fontSize: 18, fontWeight: '700', letterSpacing: 1, color: colors.text },
  video: { aspectRatio: 16 / 9, borderRadius: 28, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  play: { width: 80, height: 80, alignItems: 'center', justifyContent: 'center' },
});

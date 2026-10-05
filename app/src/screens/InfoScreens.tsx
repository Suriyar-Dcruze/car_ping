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
import { colors, font, shadow, spacing } from '../theme';
import { getCallLimit, getETagsByVehicle } from '../api/home';
import { useAsync } from '../hooks/useAsync';
import { VIDEO_DEMO_URL } from '../config';

export function CallLimitScreen() {
  const { data, loading, error, retry } = useAsync(getCallLimit);
  return (
    <ScreenShell title="Call Limit">
      {loading ? <Skeleton height={140} radius={18} /> : error ? <ErrorState error={error} onRetry={retry} /> : (
        <View style={s.card}>
          <Text style={s.big}>{data!.used}/{data!.limit}</Text>
          <Text style={s.sub}>calls used</Text>
          <Text style={[s.sub, { marginTop: spacing.md }]}>{Math.max(data!.limit - data!.used, 0)} calls remaining</Text>
        </View>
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
          {data!.map(({ vehicle, etags }) => (
            <View key={vehicle.id} style={s.vcard}>
              <View style={s.vhead}>
                <Icon name="car-outline" size={24} />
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
            </View>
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
      <View style={s.video}><Text style={{ fontSize: 48 }}>▶</Text></View>
      <Text style={[s.sub, { marginTop: spacing.md, textAlign: 'center' }]}>
        {VIDEO_DEMO_URL ? 'Demo video will play here.' : 'Demo video coming soon.'}
      </Text>
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, padding: 24, alignItems: 'center', ...shadow },
  big: { fontSize: 48, fontWeight: '800', color: colors.text },
  sub: { fontSize: font.small, color: colors.muted },
  vcard: { borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, padding: 16, ...shadow },
  vhead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reg: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: 0.5 },
  count: { fontSize: font.small, fontWeight: '600', color: colors.link },
  tag: { alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.cardBorder },
  qr: { padding: 16, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder },
  code: { marginTop: spacing.md, fontSize: 18, fontWeight: '700', letterSpacing: 1, color: colors.text },
  video: { aspectRatio: 16 / 9, borderRadius: 18, backgroundColor: '#111827', alignItems: 'center', justifyContent: 'center' },
});

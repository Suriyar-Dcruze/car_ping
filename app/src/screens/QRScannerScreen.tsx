import React, { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { AppStackParams } from '../navigation';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { colors, spacing } from '../theme';
import { lookupEtag } from '../api/home';
import { ApiError } from '../api/client';

export function QRScannerScreen() {
  const nav = useNavigation<any>();
  const purpose = useRoute<RouteProp<AppStackParams, 'QRScanner'>>().params?.purpose;
  const [perm, request] = useCameraPermissions();
  const [result, setResult] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);

  const close = (
    <Pressable onPress={() => nav.goBack()} style={s.close} accessibilityRole="button" accessibilityLabel="Close scanner">
      <Icon name="close" size={28} color="#fff" />
    </Pressable>
  );

  if (!perm) return <View style={s.dark} />;

  if (!perm.granted) {
    return (
      <SafeAreaView style={s.perm}>
        <View style={s.permBody}>
          <Icon name="camera-outline" size={48} />
          <Text style={s.title}>Camera access needed</Text>
          <Text style={s.msg}>Carping uses the camera to scan vehicle QR codes.</Text>
          <View style={{ alignSelf: 'stretch', marginTop: spacing.lg, gap: 12 }}>
            {perm.canAskAgain
              ? <Button title="Allow Camera" onPress={request} />
              : <Button title="Open Settings" onPress={() => Linking.openSettings()} />}
            <Button title="Not now" onPress={() => nav.goBack()} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={s.dark}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={result ? undefined : ({ data }) => {
          if (locked.current) return;
          locked.current = true;
          if (purpose === 'activate') { nav.navigate('ActivateQR', { code: data }); return; }
          setResult(data);
          setLooking(true);
          setError(null);
          lookupEtag(data)
            .then((vehicle) => nav.replace('VehicleSheet', { vehicle }))
            .catch((e) => setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'))
            .finally(() => setLooking(false));
        }}
      />
      <SafeAreaView style={s.overlay} pointerEvents="box-none">{close}</SafeAreaView>
      <View style={s.frameWrap} pointerEvents="none"><View style={s.frame} /></View>
      <SafeAreaView style={s.bottom} edges={['bottom']}>
        {result ? (
          <View style={s.sheet}>
            <Text style={s.title}>{looking ? 'Looking up vehicle…' : 'Could not open this QR'}</Text>
            {error ? <Text style={s.msg}>{error}</Text> : null}
            <View style={{ marginTop: spacing.md }}>
              <Button title="Scan again" disabled={looking} onPress={() => { locked.current = false; setResult(null); setError(null); }} />
            </View>
          </View>
        ) : <Text style={s.hint}>Point the camera at a Carping QR code</Text>}
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  dark: { flex: 1, backgroundColor: '#000' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
  close: { margin: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  frameWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 250, height: 250, borderRadius: 24, borderWidth: 3, borderColor: colors.primary },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.lg },
  hint: { color: '#fff', textAlign: 'center', fontSize: 15 },
  sheet: { backgroundColor: '#fff', borderRadius: 18, padding: spacing.lg },
  perm: { flex: 1, backgroundColor: '#fff' },
  permBody: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: spacing.md },
  msg: { marginTop: 8, color: colors.muted, textAlign: 'center', fontSize: 15 },
});

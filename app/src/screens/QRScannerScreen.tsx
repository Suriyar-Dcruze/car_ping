import React, { useRef, useState } from 'react';
import { Animated, Easing, Linking, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { AppStackParams } from '../navigation';
import { Button } from '../components/Button';
import { Glass } from '../components/Glass';
import { Backdrop } from '../components/Backdrop';
import { PressableScale, Reveal } from '../components/motion';
import { Icon } from '../components/Icon';
import { colors, spacing } from '../theme';
import { lookupEtag } from '../api/home';
import { ApiError } from '../api/client';

/** Gently breathes the scan frame so it feels alive. */
function Pulse({ children }: { children: React.ReactNode }) {
  const v = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    l.start();
    return () => l.stop();
  }, [v]);
  return <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }], opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] }) }}>{children}</Animated.View>;
}

export function QRScannerScreen() {
  const nav = useNavigation<any>();
  const purpose = useRoute<RouteProp<AppStackParams, 'QRScanner'>>().params?.purpose;
  const [perm, request] = useCameraPermissions();
  const [result, setResult] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);

  const close = (
    <PressableScale onPress={() => nav.goBack()} accessibilityRole="button" accessibilityLabel="Close scanner" style={{ margin: 12, alignSelf: 'flex-start' }}>
      <Glass radius={22} intensity={50} style={s.close}><Icon name="close" size={24} color={colors.text} /></Glass>
    </PressableScale>
  );

  if (!perm) return <View style={s.dark} />;

  if (!perm.granted) {
    return (
      <View style={s.perm}>
        <Backdrop />
        <SafeAreaView style={{ flex: 1 }}>
          <Reveal style={s.permBody}>
            <Glass radius={32} tone="strong" style={s.permCard}>
              <Icon name="camera-outline" size={48} color={colors.link} />
              <Text style={s.title}>Camera access needed</Text>
              <Text style={s.msg}>Carping uses the camera to scan vehicle QR codes.</Text>
              <View style={{ alignSelf: 'stretch', marginTop: spacing.lg, gap: 12 }}>
                {perm.canAskAgain
                  ? <Button title="Allow Camera" onPress={request} />
                  : <Button title="Open Settings" onPress={() => Linking.openSettings()} />}
                <Button title="Not now" onPress={() => nav.goBack()} />
              </View>
            </Glass>
          </Reveal>
        </SafeAreaView>
      </View>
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
      <View style={s.frameWrap} pointerEvents="none"><Pulse><View style={s.frame} /></Pulse></View>
      <SafeAreaView style={s.bottom} edges={['bottom']}>
        {result ? (
          <Reveal><Glass radius={28} tone="strong" intensity={70} style={s.sheet}>
            <Text style={s.title}>{looking ? 'Looking up vehicle…' : 'Could not open this QR'}</Text>
            {error ? <Text style={s.msg}>{error}</Text> : null}
            <View style={{ marginTop: spacing.md, alignSelf: 'stretch' }}>
              <Button title="Scan again" disabled={looking} onPress={() => { locked.current = false; setResult(null); setError(null); }} />
            </View>
          </Glass></Reveal>
        ) : <Glass radius={22} intensity={50} style={s.hintPill}><Text style={s.hint}>Point the camera at a Carping QR code</Text></Glass>}
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  dark: { flex: 1, backgroundColor: '#000' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  frameWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 250, height: 250, borderRadius: 36, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)', shadowColor: '#38BDF8', shadowOpacity: 0.9, shadowRadius: 20, shadowOffset: { width: 0, height: 0 } },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.lg },
  hintPill: { alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 12 },
  hint: { color: colors.text, textAlign: 'center', fontSize: 15, fontWeight: '600' },
  sheet: { padding: spacing.lg, alignItems: 'center' },
  perm: { flex: 1, backgroundColor: colors.bg },
  permBody: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  permCard: { padding: spacing.lg, alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: spacing.md },
  msg: { marginTop: 8, color: colors.muted, textAlign: 'center', fontSize: 15 },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from '../components/Icon';
import { Glass } from '../components/Glass';
import { PressableScale } from '../components/motion';
import { Banner } from '../components/Banner';
import { colors, font, spacing } from '../theme';
import { assetUrl } from '../api/client';
import type { AppStackParams } from '../navigation';

/** Bottom sheet shown after scanning a Carping QR (or searching a vehicle): owner (masked), car, model, number, Call / Message. */
export function VehicleSheetScreen() {
  const nav = useNavigation();
  const { height } = useWindowDimensions();
  // Backdrop fades, the sheet springs up, then the car and the details ease in one after another.
  const sheetY = useRef(new Animated.Value(height)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const car = useRef(new Animated.Value(0)).current;
  const info = useRef(new Animated.Value(0)).current;
  const btns = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const ease = (v: Animated.Value, delay: number) =>
      Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.spring(sheetY, { toValue: 0, damping: 18, stiffness: 140, mass: 0.9, useNativeDriver: true }),
      ease(car, 180), ease(info, 300), ease(btns, 420),
    ]).start();
  }, [fade, sheetY, car, info, btns]);
  const close = useCallback(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(sheetY, { toValue: height, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => nav.goBack());
  }, [fade, sheetY, height, nav]);
  const rise = (v: Animated.Value) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] });
  const { vehicle: v } = useRoute<RouteProp<AppStackParams, 'VehicleSheet'>>().params;
  const [imgFailed, setImgFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const img = imgFailed ? null : assetUrl(v.imageUrl);
  const title = [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle';
  // Contacting an owner must go through a masked-call/messaging service so the number is never exposed; not connected yet.
  const soon = (what: string) => setNotice(`${what} is not available yet. It will connect you without revealing the owner's number.`);

  return (
    <View style={s.root}>
      <Animated.View style={[s.backdrop, { opacity: fade }]}><Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" /></Animated.View>
      <Animated.View style={[{ transform: [{ translateY: sheetY }] }]}><Glass tone="strong" intensity={80} radius={40} style={s.sheet}><SafeAreaView edges={['bottom']}>
        <View style={s.grab} />
        <View style={s.head}>
          <Text style={s.owner} numberOfLines={1}>{v.ownerName ?? 'Vehicle owner'}</Text>
          <PressableScale onPress={close} style={s.close} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={22} color={colors.text} />
          </PressableScale>
        </View>

        <Animated.View style={[s.carWrap, { opacity: car, transform: [{ translateX: car.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }, { scale: car.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>
          {img
            ? <Image source={{ uri: img }} style={s.car} resizeMode="contain" onError={() => setImgFailed(true)} accessibilityLabel={title} />
            : <Icon name="car-sport-outline" size={120} color={colors.primary} />}
        </Animated.View>

        <Animated.View style={rise(info)}>
        <View style={s.logo}><Text style={s.logoText}>{(v.make ?? '?').slice(0, 1).toUpperCase()}</Text></View>
        <Text style={s.model}>{title}</Text>
        <Text style={s.reg}>{v.registrationNumber}</Text>
        </Animated.View>

        {notice ? <View style={{ marginHorizontal: spacing.lg, marginBottom: 12 }}><Banner kind="error" text={notice} /></View> : null}
        <Animated.View style={[s.actions, rise(btns)]}>
          <PressableScale style={s.btnWrap} accessibilityRole="button" onPress={() => soon('Calling')}>
            <LinearGradient colors={['#6EDC7A', '#34B35A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.btn}>
              <Icon name="call" size={24} color="#fff" /><Text style={s.btnText}>Call</Text>
            </LinearGradient>
          </PressableScale>
          <PressableScale style={s.btnWrap} accessibilityRole="button" onPress={() => soon('Messaging')}>
            <Glass radius={22} style={s.btn}>
              <Icon name="chatbubble" size={22} color={colors.link} /><Text style={[s.btnText, { color: colors.link }]}>Message</Text>
            </Glass>
          </PressableScale>
        </Animated.View>
      </SafeAreaView></Glass></Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(11,27,43,0.38)' },
  sheet: { paddingBottom: 40, marginBottom: -40, paddingHorizontal: 0 }, // extends under the screen edge so only the top corners round
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(15,23,42,0.18)', marginTop: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, marginTop: 14, minHeight: 44 },
  owner: { fontSize: 22, fontWeight: '800', color: colors.link, letterSpacing: 1 },
  close: { position: 'absolute', right: spacing.lg, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center' },
  carWrap: { height: 200, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md, paddingHorizontal: spacing.lg },
  car: { width: '100%', height: '100%' },
  logo: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(224,242,254,0.9)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
  logoText: { fontSize: 28, fontWeight: '800', color: colors.link },
  model: { textAlign: 'center', fontSize: 24, fontWeight: '600', color: colors.text, marginTop: spacing.md, paddingHorizontal: spacing.lg },
  reg: { textAlign: 'center', fontSize: 38, fontWeight: '700', color: colors.text, letterSpacing: 1, marginTop: spacing.md, marginBottom: spacing.lg },
  actions: { flexDirection: 'row', gap: 16, paddingHorizontal: spacing.lg },
  btnWrap: { flex: 1 },
  btn: { height: 64, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)' },
  btnText: { color: '#fff', fontSize: 20, fontWeight: '700', letterSpacing: 0.5 },
});

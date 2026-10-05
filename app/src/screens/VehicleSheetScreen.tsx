import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Icon } from '../components/Icon';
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
      <Animated.View style={[{ transform: [{ translateY: sheetY }] }]}><SafeAreaView edges={['bottom']} style={s.sheet}>
        <View style={s.grab} />
        <View style={s.head}>
          <Text style={s.owner} numberOfLines={1}>{v.ownerName ?? 'Vehicle owner'}</Text>
          <Pressable onPress={close} style={s.close} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={30} />
          </Pressable>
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
          <Pressable style={[s.btn, s.call]} accessibilityRole="button" onPress={() => soon('Calling')}>
            <Icon name="call-outline" size={26} color="#fff" /><Text style={s.btnText}>Call</Text>
          </Pressable>
          <Pressable style={[s.btn, s.msg]} accessibilityRole="button" onPress={() => soon('Messaging')}>
            <Icon name="chatbox-outline" size={24} color="#fff" /><Text style={s.btnText}>Message</Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView></Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 40, borderTopRightRadius: 40, paddingBottom: spacing.lg },
  grab: { alignSelf: 'center', width: 64, height: 6, borderRadius: 3, backgroundColor: '#E5E7EB', marginTop: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, marginTop: 14, minHeight: 44 },
  owner: { fontSize: 22, fontWeight: '600', color: colors.primary, letterSpacing: 1.5 },
  close: { position: 'absolute', right: spacing.lg, padding: 4 },
  carWrap: { height: 200, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md, paddingHorizontal: spacing.lg },
  car: { width: '100%', height: '100%' },
  logo: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, backgroundColor: '#E0F2FE', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
  logoText: { fontSize: 28, fontWeight: '800', color: colors.link },
  model: { textAlign: 'center', fontSize: 24, color: colors.text, marginTop: spacing.md, paddingHorizontal: spacing.lg },
  reg: { textAlign: 'center', fontSize: 38, fontWeight: '500', color: '#374151', letterSpacing: 1, marginTop: spacing.md, marginBottom: spacing.lg },
  actions: { flexDirection: 'row', gap: 16, paddingHorizontal: spacing.lg },
  btn: { flex: 1, height: 64, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  call: { backgroundColor: '#66B15B' },
  msg: { backgroundColor: '#6B6B6B' },
  btnText: { color: '#fff', fontSize: 22, fontWeight: '500', letterSpacing: 1 },
});

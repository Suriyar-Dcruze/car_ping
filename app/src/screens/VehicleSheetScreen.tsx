import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Pressable, ScrollView, useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StackActions, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Icon } from '../components/Icon';
import { Glass } from '../components/Glass';
import { PressableScale } from '../components/motion';
import { Banner } from '../components/Banner';
import { StatTile } from '../components/StatTile';
import { colors, font, fonts, spacing } from '../theme';
import { assetUrl } from '../api/client';
import { useCall } from '../call/CallContext';
import { startConversation } from '../api/messages';
import { ApiError } from '../api/client';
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
  const [notice, setNotice] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [calling, setCalling] = useState(false);
  const { startCall } = useCall();
  const img = imgFailed ? null : assetUrl(v.imageUrl);
  const title = [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle';
  const [opening, setOpening] = useState(false);
  // In-app private chat: opens (or reuses) the thread about this vehicle; the sheet is swapped for the chat.
  const message = async () => {
    if (opening) return;
    setOpening(true);
    setNotice(null);
    try {
      const conversation = await startConversation(v.id);
      nav.dispatch(StackActions.replace('Chat', { conversation }));
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof ApiError ? e.message : 'Something went wrong. Please try again.' });
      setOpening(false);
    }
  };
  // In-app call (WebRTC): the owner's Carping app rings; no phone numbers are used or shared.
  const call = async () => {
    if (calling) return;
    setCalling(true);
    setNotice(null);
    try {
      await startCall(v.id);
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setCalling(false);
    }
  };


  return (
    <View style={s.root}>
      <Animated.View style={[s.backdrop, { opacity: fade }]}><Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" /></Animated.View>
      <Animated.View style={[s.sheet, { maxHeight: height * 0.94, transform: [{ translateY: sheetY }] }]}>
        <SafeAreaView edges={['bottom']} style={{ flexShrink: 1 }}>
          <View style={s.grab} />
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
            <PressableScale onPress={close} style={s.close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Text style={s.closeText}>Close</Text>
            </PressableScale>

            <Animated.View style={rise(info)}>
              <Text style={s.model} numberOfLines={2}>{title}</Text>
              <View style={s.tiles}>
                <StatTile style={{ flex: 1.5 }} label="Number" value={v.registrationNumber} />
                <StatTile style={{ flex: 1 }} label="Owner" value={v.ownerName ?? 'Private'} />
              </View>
            </Animated.View>

            <Animated.View style={[s.carWrap, { opacity: car, transform: [{ translateX: car.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }, { scale: car.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>
              {img
                ? <Image source={{ uri: img }} style={s.car} resizeMode="contain" onError={() => setImgFailed(true)} accessibilityLabel={title} />
                : <Icon name="car-sport-outline" size={120} color={colors.inactive} />}
            </Animated.View>

            <Animated.View style={rise(btns)}>
              <Glass radius={30} style={s.about}>
                <View style={s.aboutHead}>
                  <Text style={s.aboutTitle}>Contact the owner</Text>
                  <View style={s.lock}><Icon name="lock-closed" size={16} color={colors.ink} /></View>
                </View>
                <Text style={s.aboutText}>Calls and messages happen inside Carping, so neither of you sees the other's phone number.</Text>
              </Glass>

              {notice ? <View style={{ marginTop: 12 }}><Banner kind={notice.kind} text={notice.text} /></View> : null}

              <View style={s.actions}>
                <PressableScale wrapStyle={s.btnWrap} style={s.btnWrap} accessibilityRole="button" accessibilityLabel="Message the owner privately" accessibilityState={{ busy: opening }} disabled={opening} onPress={message}>
                  <View style={[s.btn, s.btnSoft]}>
                    {opening ? <ActivityIndicator color={colors.text} /> : <><Icon name="chatbubble-outline" size={20} color={colors.text} /><Text style={[s.btnText, { color: colors.text }]}>Message</Text></>}
                  </View>
                </PressableScale>
                <PressableScale wrapStyle={s.btnWrap} style={s.btnWrap} accessibilityRole="button" accessibilityLabel="Call the owner privately" accessibilityState={{ busy: calling }} disabled={calling} onPress={call}>
                  <View style={[s.btn, s.btnDark]}>
                    {calling ? <ActivityIndicator color={colors.ink} /> : <><Icon name="call" size={20} color={colors.ink} /><Text style={[s.btnText, { color: colors.ink }]}>Call</Text></>}
                  </View>
                </PressableScale>
              </View>
            </Animated.View>
          </ScrollView>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: '#141519', borderTopLeftRadius: 40, borderTopRightRadius: 40, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 10 },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  close: { alignSelf: 'flex-start', paddingVertical: 4 },
  closeText: { fontSize: font.body, color: colors.text, fontWeight: '500' },
  model: { fontFamily: fonts.display, fontSize: 28, lineHeight: 36, color: colors.text, letterSpacing: -0.8, marginTop: spacing.md },
  tiles: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  carWrap: { height: 190, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.sm },
  car: { width: '100%', height: '100%' },
  about: { padding: 22 },
  aboutHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  aboutTitle: { fontSize: 19, fontWeight: '600', color: colors.text },
  lock: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  aboutText: { marginTop: 8, fontSize: 15, lineHeight: 22, color: colors.muted },
  actions: { flexDirection: 'row', gap: 12, marginTop: spacing.md },
  btnWrap: { flex: 1 },
  btn: { height: 58, borderRadius: 29, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnSoft: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  btnDark: { backgroundColor: colors.primary },
  btnText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
});

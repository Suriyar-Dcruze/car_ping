import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StackActions, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Icon } from '../components/Icon';
import { PressableScale } from '../components/motion';
import { Banner } from '../components/Banner';
import { fonts, makeStyles, useTheme } from '../theme';
import { assetUrl } from '../api/client';
import { useCall } from '../call/CallContext';
import { startConversation } from '../api/messages';
import { ApiError } from '../api/client';
import type { AppStackParams } from '../navigation';

/**
 * "Split Plate Ticket": a floating card over the dimmed screen after searching a vehicle or scanning a Carping QR.
 * Plate chip with the IND band, the car and its masked owner, a privacy note, then Call Owner / Send Message.
 * No phone numbers are used or shown; both actions stay inside Carping.
 */
export function VehicleSheetScreen() {
  const nav = useNavigation();
  const { colors } = useTheme();
  const s = useS();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { vehicle: v } = useRoute<RouteProp<AppStackParams, 'VehicleSheet'>>().params;

  // The dim fades in while the ticket springs up from below; closing plays it backwards.
  const fade = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(height)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 240, useNativeDriver: true }),
      Animated.spring(y, { toValue: 0, damping: 19, stiffness: 170, mass: 0.9, useNativeDriver: true }),
    ]).start();
  }, [fade, y]);
  const close = useCallback(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(y, { toValue: height, duration: 230, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => nav.goBack());
  }, [fade, y, height, nav]);

  const [imgFailed, setImgFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [opening, setOpening] = useState(false);
  const { startCall } = useCall();
  const img = imgFailed ? null : assetUrl(v.imageUrl);
  const title = [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle';

  // In-app private chat: opens (or reuses) the thread about this vehicle; the ticket is swapped for the chat.
  const message = async () => {
    if (opening) return;
    setOpening(true);
    setNotice(null);
    try {
      const conversation = await startConversation(v.id);
      nav.dispatch(StackActions.replace('Chat', { conversation }));
    } catch (e) {
      setNotice(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
      setOpening(false);
    }
  };
  // In-app call (WebRTC): the owner's Carping app rings.
  const call = async () => {
    if (calling) return;
    setCalling(true);
    setNotice(null);
    try {
      await startCall(v.id);
    } catch (e) {
      setNotice(e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setCalling(false);
    }
  };

  return (
    <View style={s.root}>
      <Animated.View style={[s.scrim, { opacity: fade }]}><Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" /></Animated.View>
      <Animated.View style={[s.ticket, { marginBottom: Math.max(insets.bottom, 12), transform: [{ translateY: y }] }]} accessibilityViewIsModal>
        <View style={s.top}>
          <View style={s.plate} accessible accessibilityLabel={`Number plate ${v.registrationNumber}`}>
            <View style={s.ind}><Text style={s.indText}>IND</Text></View>
            <Text style={s.plateText} numberOfLines={1}>{v.registrationNumber}</Text>
          </View>
          <PressableScale onPress={close} hitSlop={10} scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Close" style={s.close}>
            <Icon name="close" size={18} color={colors.text} />
          </PressableScale>
        </View>

        <View style={s.car}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.model} numberOfLines={2}>{title}</Text>
            <Text style={s.owner} numberOfLines={1}>Owner: <Text style={s.ownerName}>{v.ownerName ?? 'Private'}</Text></Text>
          </View>
          <View style={s.badge}>
            {img
              ? <Image source={{ uri: img }} style={s.badgeImg} resizeMode="cover" onError={() => setImgFailed(true)} accessibilityLabel={title} />
              : <Icon name="car-sport-outline" size={20} color={colors.accent} />}
          </View>
        </View>

        <View style={s.rule} />

        <View style={s.note}>
          <Icon name="shield-checkmark-outline" size={17} color={colors.link} />
          <Text style={s.noteText}>In-app call & chat only. Phone numbers stay private.</Text>
        </View>

        {notice ? <View style={{ marginTop: 12 }}><Banner kind="error" text={notice} /></View> : null}

        <PressableScale onPress={call} disabled={calling} scaleTo={0.97} accessibilityRole="button" accessibilityLabel="Call the owner privately" accessibilityState={{ busy: calling }} style={[s.btn, s.callBtn]}>
          {calling ? <ActivityIndicator color={colors.onAccent} /> : <><Icon name="call" size={17} color={colors.onAccent} /><Text style={[s.btnText, { color: colors.onAccent }]}>Call Owner</Text></>}
        </PressableScale>
        <PressableScale onPress={message} disabled={opening} scaleTo={0.97} accessibilityRole="button" accessibilityLabel="Message the owner privately" accessibilityState={{ busy: opening }} style={[s.btn, s.msgBtn]}>
          {opening ? <ActivityIndicator color={colors.text} /> : <><Icon name="chatbox-outline" size={17} color={colors.text} /><Text style={s.btnText}>Send Message</Text></>}
        </PressableScale>
      </Animated.View>
    </View>
  );
}

const useS = makeStyles(({ colors, glass, scheme }) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  ticket: {
    marginHorizontal: 12, width: 'auto', maxWidth: 520, alignSelf: 'stretch', padding: 18, borderRadius: 26,
    backgroundColor: colors.sheet, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border,
    shadowColor: '#000000', shadowOpacity: glass.shadowOpacity * 2, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  plate: {
    flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, borderRadius: 10,
    backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  ind: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, backgroundColor: colors.primary },
  indText: { fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 0.8, color: colors.onPrimary },
  plateText: { fontFamily: fonts.monoBold, fontSize: 16, letterSpacing: 1.2, color: colors.text, flexShrink: 1 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  car: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  model: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  owner: { fontSize: 13, color: colors.muted, marginTop: 3 },
  ownerName: { fontWeight: '700', color: colors.text },
  badge: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badgeImg: { width: '100%', height: '100%' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 16 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.tile },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.muted },
  btn: { height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  callBtn: { marginTop: 16, backgroundColor: scheme === 'light' ? colors.accent : colors.accentSolid }, // deeper terracotta on white
  msgBtn: { marginTop: 10, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  btnText: { fontSize: 16, fontWeight: '600', color: colors.text },
}));

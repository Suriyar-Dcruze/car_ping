import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { PersonAvatar } from '../components/PersonAvatar';
import { Icon, IconName } from '../components/Icon';
import { PressableScale } from '../components/motion';
import { createStyles, fonts, ForceScheme, spacing } from '../theme';
import type { Call, EndReason } from './CallContext';

const ENDED: Record<EndReason, { caller: string; callee: string }> = {
  'no-answer': { caller: 'No answer', callee: 'Missed call' },
  declined: { caller: 'Owner is busy', callee: 'Call declined' },
  cancelled: { caller: 'Call cancelled', callee: 'Missed call' },
  hangup: { caller: 'Call ended', callee: 'Call ended' },
  disconnected: { caller: 'Call dropped', callee: 'Call dropped' },
  failed: { caller: "Couldn't connect", callee: "Couldn't connect" },
};

const clock = (secs: number) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

/** Ticking call timer while connected. */
function useElapsed(startedAt: number | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  return startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
}

/** Avatar with rings that keep rippling out while the call is ringing or connecting. */
function Pulse({ active, seed }: { active: boolean; seed: string }) {
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) { a.stopAnimation(); b.stopAnimation(); a.setValue(0); b.setValue(0); return; }
    const wave = (v: Animated.Value) => Animated.loop(Animated.timing(v, { toValue: 1, duration: 2000, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    const la = wave(a);
    const lb = Animated.sequence([Animated.delay(1000), wave(b)]);
    la.start(); lb.start();
    return () => { la.stop(); lb.stop(); };
  }, [active, a, b]);
  const ring = (v: Animated.Value) => ({
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
  });
  return (
    <View style={s.pulse}>
      <Animated.View style={[s.ring, ring(a)]} />
      <Animated.View style={[s.ring, ring(b)]} />
      <View style={s.avatar}><PersonAvatar seed={seed} size={112} /></View>
    </View>
  );
}

const BTN = {
  end: { bg: '#D33A3A', fg: '#FFFFFF' },
  answer: { bg: '#22A35A', fg: '#FFFFFF' },
  glass: { bg: '#1C2638', fg: '#C9D2E3' },
  on: { bg: '#FFFFFF', fg: '#0B1120' },
};

function RoundButton({ icon, label, onPress, tone, hangup }: { icon: IconName; label: string; onPress: () => void; tone: keyof typeof BTN; hangup?: boolean }) {
  return (
    <View style={s.btnCol}>
      <PressableScale onPress={onPress} scaleTo={0.9} accessibilityRole="button" accessibilityLabel={label}
        style={[s.round, { backgroundColor: BTN[tone].bg }, tone === 'glass' && s.roundGlass]}>
        {/* The receiver tipped over: the usual "hang up" sign. */}
        <Icon name={icon} size={26} color={BTN[tone].fg} style={hangup ? { transform: [{ rotate: '135deg' }] } : undefined} />
      </PressableScale>
      <Text style={s.btnLabel}>{label}</Text>
    </View>
  );
}

type Props = { call: Call | null; onAccept: () => void; onDecline: () => void; onHangup: () => void; onToggleMute: () => void };

/**
 * Full-screen call UI ("Active Screen") on a deep navy canvas, dark in both themes like the phone's own call screen:
 * the other person's illustrated avatar, masked name, plate chip and a terracotta timer. Ringing (incoming: Accept / Decline; outgoing: Cancel),
 * connecting, in-call (timer, Mute, End) and a short "call ended" state before it closes itself.
 */
export function CallOverlay({ call, onAccept, onDecline, onHangup, onToggleMute }: Props) {
  const elapsed = useElapsed(call?.phase === 'active' ? call.startedAt : null);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (call) Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    else fade.setValue(0);
  }, [call, fade]);
  if (!call) return null;

  const incoming = call.role === 'callee';
  const status =
    call.phase === 'ended' ? ENDED[call.endReason ?? 'hangup'][incoming ? 'callee' : 'caller']
    : call.phase === 'active' ? clock(elapsed)
    : call.phase === 'connecting' ? 'Connecting…'
    : incoming ? 'Incoming Carping call' : 'Ringing…';
  const ringing = call.phase === 'ringing' || call.phase === 'connecting';

  return (
    <ForceScheme scheme="dark">
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => (incoming && call.phase === 'ringing' ? onDecline() : onHangup())}>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, s.canvas, { opacity: fade }]}>
        {/* A soft blue light behind the avatar. */}
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
          <Defs>
            <RadialGradient id="callGlow" cx="50%" cy="44%" rx="70%" ry="45%">
              <Stop offset="0" stopColor="#2B4A86" stopOpacity="0.5" />
              <Stop offset="1" stopColor="#2B4A86" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#callGlow)" />
        </Svg>
        <SafeAreaView style={s.safe}>
          <View style={s.top}>
            <View style={s.lockRow}>
              <Icon name="lock-closed-outline" size={12} color={MUTED} />
              <Text style={s.lockText}>Private call · no numbers shared</Text>
            </View>
          </View>

          <View style={s.center}>
            {/* Same seed as the chat with this owner, so the person looks the same in both places. */}
            <Pulse active={ringing} seed={incoming ? `caller-${call.registration}-${call.peerLabel}` : `owner-${call.registration}`} />
            <Text style={s.name} numberOfLines={1}>{call.peerLabel || (incoming ? 'Carping user' : 'Vehicle owner')}</Text>
            <View style={s.plate}><Text style={s.plateText}>{call.registration}</Text></View>
            <Text style={[s.status, call.phase === 'active' && s.statusLive]} accessibilityLiveRegion="polite">{status}</Text>
            {incoming && call.phase === 'ringing' ? <Text style={s.hint}>Someone is calling about your vehicle</Text> : null}
          </View>

          <View style={s.actions}>
            {call.phase === 'ended' ? null : incoming && call.phase === 'ringing' ? (
              <>
                <RoundButton icon="call" label="Decline" tone="end" hangup onPress={onDecline} />
                <RoundButton icon="call" label="Accept" tone="answer" onPress={onAccept} />
              </>
            ) : (
              <>
                {call.phase !== 'ringing' ? (
                  <RoundButton icon={call.muted ? 'mic-off' : 'mic-off-outline'} label={call.muted ? 'Unmute' : 'Mute'} tone={call.muted ? 'on' : 'glass'} onPress={onToggleMute} />
                ) : null}
                <RoundButton icon="call" label={call.phase === 'ringing' ? 'Cancel' : 'End'} tone="end" hangup onPress={onHangup} />
              </>
            )}
          </View>
        </SafeAreaView>
      </Animated.View>
    </Modal>
    </ForceScheme>
  );
}

const MUTED = '#8E9AB0';
const s = createStyles({
  canvas: { backgroundColor: '#0B1120' },
  safe: { flex: 1, justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  top: { alignItems: 'center', paddingTop: spacing.md },
  lockRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)',
  },
  lockText: { color: MUTED, fontSize: 12, fontWeight: '500' },
  center: { alignItems: 'center' },
  pulse: { width: 124, height: 124, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  ring: { position: 'absolute', width: 124, height: 124, borderRadius: 62, borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)' },
  avatar: {
    width: 124, height: 124, borderRadius: 62, backgroundColor: '#E6ECF6', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  name: { fontSize: 26, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.6, maxWidth: '90%' },
  plate: {
    marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)',
  },
  plateText: { fontFamily: fonts.monoBold, color: '#FFFFFF', fontSize: 14, letterSpacing: 1 },
  status: { marginTop: 22, color: MUTED, fontSize: 16, fontWeight: '500' },
  statusLive: { fontFamily: fonts.mono, color: '#F0937A', fontSize: 20, letterSpacing: 1 },
  hint: { marginTop: 6, color: MUTED, fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 56, paddingBottom: spacing.xl, minHeight: 130 },
  btnCol: { alignItems: 'center', gap: 10 },
  round: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  roundGlass: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  btnLabel: { color: '#C9D2E3', fontSize: 13, fontWeight: '500' },
});

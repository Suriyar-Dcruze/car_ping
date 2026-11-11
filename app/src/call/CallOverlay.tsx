import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ambient } from '../components/Ambient';
import { Icon, IconName } from '../components/Icon';
import { PressableScale } from '../components/motion';
import { colors, fonts, spacing } from '../theme';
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
function Pulse({ active }: { active: boolean }) {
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
      <View style={s.avatar}><Icon name="person" size={52} color={colors.ink} /></View>
    </View>
  );
}

function RoundButton({ icon, label, onPress, tone }: { icon: IconName; label: string; onPress: () => void; tone: 'end' | 'answer' | 'glass' | 'on' }) {
  const bg = tone === 'end' ? '#EF4444' : tone === 'answer' ? '#22C55E' : tone === 'on' ? '#FFFFFF' : 'rgba(255,255,255,0.12)';
  const fg = tone === 'on' ? colors.ink : '#FFFFFF';
  return (
    <View style={s.btnCol}>
      <PressableScale onPress={onPress} scaleTo={0.9} accessibilityRole="button" accessibilityLabel={label} style={[s.round, { backgroundColor: bg }, tone === 'glass' && s.roundGlass]}>
        <Icon name={icon} size={30} color={fg} />
      </PressableScale>
      <Text style={s.btnLabel}>{label}</Text>
    </View>
  );
}

type Props = { call: Call | null; onAccept: () => void; onDecline: () => void; onHangup: () => void; onToggleMute: () => void };

/**
 * Full-screen call UI on the premium dark canvas. Ringing (incoming: Accept / Decline; outgoing: Cancel),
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
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => (incoming && call.phase === 'ringing' ? onDecline() : onHangup())}>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <Ambient />
        <SafeAreaView style={s.safe}>
          <View style={s.top}>
            <View style={s.lockRow}>
              <Icon name="lock-closed" size={13} color={colors.accent} />
              <Text style={s.lockText}>Private call · no numbers shared</Text>
            </View>
          </View>

          <View style={s.center}>
            <Pulse active={ringing} />
            <Text style={s.name} numberOfLines={1}>{incoming ? call.peerLabel : 'Vehicle owner'}</Text>
            <View style={s.plate}><Text style={s.plateText}>{call.registration}</Text></View>
            <Text style={[s.status, call.phase === 'active' && s.statusLive]} accessibilityLiveRegion="polite">{status}</Text>
            {incoming && call.phase === 'ringing' ? <Text style={s.hint}>Someone is calling about your vehicle</Text> : null}
          </View>

          <View style={s.actions}>
            {call.phase === 'ended' ? null : incoming && call.phase === 'ringing' ? (
              <>
                <RoundButton icon="close" label="Decline" tone="end" onPress={onDecline} />
                <RoundButton icon="call" label="Accept" tone="answer" onPress={onAccept} />
              </>
            ) : (
              <>
                {call.phase !== 'ringing' ? (
                  <RoundButton icon={call.muted ? 'mic-off' : 'mic'} label={call.muted ? 'Unmute' : 'Mute'} tone={call.muted ? 'on' : 'glass'} onPress={onToggleMute} />
                ) : null}
                <RoundButton icon="call" label={call.phase === 'ringing' ? 'Cancel' : 'End'} tone="end" onPress={onHangup} />
              </>
            )}
          </View>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  top: { alignItems: 'center', paddingTop: spacing.md },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(212,180,131,0.12)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(212,180,131,0.4)' },
  lockText: { color: colors.accent, fontSize: 12.5, fontWeight: '600' },
  center: { alignItems: 'center' },
  pulse: { width: 132, height: 132, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xl },
  ring: { position: 'absolute', width: 132, height: 132, borderRadius: 66, borderWidth: 2, borderColor: '#FFFFFF' },
  avatar: { width: 132, height: 132, borderRadius: 66, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.display, fontSize: 28, color: colors.text, letterSpacing: -0.8, maxWidth: '90%' },
  plate: { marginTop: spacing.sm, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  plateText: { color: colors.text, fontSize: 15, fontWeight: '700', letterSpacing: 1.5 },
  status: { marginTop: spacing.lg, color: colors.muted, fontSize: 17, fontWeight: '500', fontVariant: ['tabular-nums'] },
  statusLive: { color: colors.text, fontSize: 20 },
  hint: { marginTop: 6, color: colors.muted, fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly', paddingBottom: spacing.xl, minHeight: 130 },
  btnCol: { alignItems: 'center', gap: 10 },
  round: { width: 74, height: 74, borderRadius: 37, alignItems: 'center', justifyContent: 'center' },
  roundGlass: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  btnLabel: { color: colors.text, fontSize: 14, fontWeight: '500' },
});

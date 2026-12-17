import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutChangeEvent, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Icon } from './Icon';
import { LogoMark } from './Logo';
import { colors, createStyles } from '../theme';

type VehicleIcon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const VEHICLES: { icon: VehicleIcon; size: number }[] = [
  { icon: 'car-side', size: 128 }, { icon: 'motorbike', size: 116 }, { icon: 'bus-side', size: 130 }, { icon: 'rickshaw', size: 116 },
  { icon: 'truck', size: 128 }, { icon: 'scooter', size: 108 }, { icon: 'van-passenger', size: 128 }, { icon: 'car-estate', size: 126 },
];

/** One story loop. Acts: 0 Scan (0–.33), 1 Connect (.33–.66), 2 Move on (.66–1). */
const D = 7600;
const H = 214;
const BOX = 130; // every vehicle sits in the same box so the sticker, scan frame and line all line up
const GROUND = 26;
const BOX_TOP = H - GROUND - BOX;
const STICKER_Y = BOX_TOP + BOX / 2 - 8; // sticker centre, in stage coordinates
const DASH = 56; // road dash period; the road's total travel per loop is a multiple of it, so the loop has no seam
const SWAP_AT = 0.85; // vehicle is off-screen here, so its icon can change unseen

/** Piecewise interpolation shorthand on the story clock. */
const at = (t: Animated.Value, input: number[], output: number[] | string[]) =>
  t.interpolate({ inputRange: input, outputRange: output as number[], extrapolate: 'clamp' });

/** A tiny QR code drawn in SVG: three finder squares plus a scatter of modules. */
function QrSticker() {
  const finder = (x: number, y: number) => (
    <React.Fragment key={`${x}-${y}`}>
      <Rect x={x} y={y} width={7} height={7} rx={1.4} fill={colors.dark} />
      <Rect x={x + 1} y={y + 1} width={5} height={5} rx={1} fill="#FFFFFF" />
      <Rect x={x + 2} y={y + 2} width={3} height={3} rx={0.6} fill={colors.dark} />
    </React.Fragment>
  );
  const mods = [[9, 1], [11, 2], [9, 4], [10, 6], [12, 5], [1, 9], [3, 10], [5, 9], [8, 9], [10, 10], [12, 9], [14, 9], [16, 10], [18, 9], [9, 12], [11, 13], [9, 15], [12, 16], [10, 18], [14, 13], [16, 15], [18, 14], [15, 18], [18, 18], [13, 11]];
  return (
    <View style={s.sticker}>
      <Svg width={24} height={24} viewBox="0 0 21 21">
        {finder(0, 0)}{finder(14, 0)}{finder(0, 14)}
        {mods.map(([x, y]) => <Rect key={`${x}.${y}`} x={x} y={y} width={1.6} height={1.6} rx={0.3} fill={colors.dark} />)}
      </Svg>
    </View>
  );
}

/**
 * The welcome story, acted out on a loop and synced to the headline:
 *  Scan    – a viewfinder zooms onto the QR sticker on the vehicle, a laser sweeps it twice, then it locks with a tick.
 *  Connect – a dashed line draws out to the owner, a privacy lock pops on it, signal pulses travel across and the owner rings.
 *  Move on – the vehicle squats and accelerates away with speed streaks while the road rushes by; the next kind of
 *            vehicle (car, bike, bus, auto, truck…) rolls in and the story starts again.
 * Everything runs off one native-driven clock, so it stays smooth while the user types.
 */
export function ScanStory({ onAct, style }: { onAct?: (act: 0 | 1 | 2) => void; style?: StyleProp<ViewStyle> }) {
  const [w, setW] = useState(0);
  const [idx, setIdx] = useState(0);
  const t = useRef(new Animated.Value(SWAP_AT)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const act = useRef(onAct);
  act.current = onAct;

  useEffect(() => {
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => timers.push(setTimeout(() => { if (alive) fn(); }, ms));
    const play = (from: number) => {
      if (!alive) return;
      t.setValue(from);
      if (from === 0) {
        act.current?.(0);
        later(D * 0.33, () => act.current?.(1));
        later(D * 0.66, () => act.current?.(2));
        later(D * SWAP_AT, () => setIdx((i) => (i + 1) % VEHICLES.length));
      }
      Animated.timing(t, { toValue: 1, duration: D * (1 - from), easing: Easing.linear, useNativeDriver: true })
        .start(({ finished }) => { if (finished) play(0); });
    };
    const idle = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 460, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 460, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) { t.setValue(0.2); return; } // a still frame: vehicle parked, sticker in the viewfinder
      idle.start();
      later(350, () => play(SWAP_AT)); // first entrance: the vehicle rolls in, then the story begins
    }).catch(() => {});
    return () => { alive = false; timers.forEach(clearTimeout); t.stopAnimation(); idle.stop(); };
  }, [t, bob]);

  const v = VEHICLES[idx];
  const parkX = w * 0.3;
  const ownerX = w * 0.79;
  const lineX = parkX + 26;
  const lineW = Math.max(0, ownerX - 38 - lineX);

  // Vehicle: parked → squat & accelerate off right → (icon swaps off-screen) → rolls in from the left and settles.
  const carX = at(t, [0, 0.7, 0.735, 0.77, 0.8, 0.84, 0.845, 0.86, 0.9, 0.94, 0.97, 1], [0, 0, -6, 18, 90, w, -w * 0.8, -w * 0.8, -w * 0.18, -10, 3, 0]);
  const carTilt = at(t, [0, 0.7, 0.735, 0.77, 0.84, 0.9, 0.94, 0.97, 1], ['0deg', '0deg', '-1deg', '-4deg', '-2deg', '-2deg', '2.5deg', '-0.6deg', '0deg']);
  const bump = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -2.5] });
  const sticker = at(t, [0, 0.04, 0.84, 0.85, 1], [0, 1, 1, 0, 0]);
  const streaks = at(t, [0, 0.74, 0.77, 0.83, 0.845, 1], [0, 0, 0.7, 0.7, 0, 0]);
  const streakLen = at(t, [0, 0.74, 0.8, 1], [0.2, 0.2, 1, 1]);

  // Scan
  const finderO = at(t, [0, 0.03, 0.08, 0.29, 0.32, 1], [0, 0, 1, 1, 0, 0]);
  const finderS = at(t, [0, 0.03, 0.1, 0.26, 0.275, 0.29, 0.32, 1], [1.9, 1.9, 1, 1, 0.84, 0.92, 1.25, 1.25]);
  const laserY = at(t, [0, 0.1, 0.16, 0.22, 0.26, 1], [-22, -22, 22, -22, 22, 22]);
  const laserO = at(t, [0, 0.095, 0.105, 0.255, 0.265, 1], [0, 0, 1, 1, 0, 0]);
  const tickS = at(t, [0, 0.27, 0.3, 0.32, 0.36, 0.4, 1], [0, 0, 1.25, 1, 1, 0, 0]);

  // Connect
  const lineO = at(t, [0, 0.33, 0.34, 0.66, 0.7, 1], [0, 0, 1, 1, 0, 0]);
  const lineDraw = at(t, [0, 0.34, 0.44, 1], [-lineW, -lineW, 0, 0]);
  const lockS = at(t, [0, 0.43, 0.46, 0.48, 0.66, 0.7, 1], [0, 0, 1.3, 1, 1, 0, 0]);
  const ownerS = at(t, [0, 0.4, 0.45, 0.48, 0.66, 0.7, 1], [0, 0, 1.15, 1, 1, 0.6, 0.6]);
  const ownerO = at(t, [0, 0.4, 0.43, 0.66, 0.7, 1], [0, 0, 1, 1, 0, 0]);
  const ring = (s0: number) => ({
    opacity: at(t, [0, s0, s0 + 0.01, s0 + 0.11, 1], [0, 0, 0.55, 0, 0]),
    transform: [{ scale: at(t, [0, s0, s0 + 0.11, 1], [1, 1, 2, 2]) }],
  });
  const wiggle = at(t, [0, 0.5, 0.52, 0.54, 0.56, 0.58, 0.6, 0.62, 1], ['0deg', '0deg', '-16deg', '16deg', '-16deg', '16deg', '-10deg', '0deg', '0deg']);
  const pulse = (s0: number) => ({
    opacity: at(t, [0, s0, s0 + 0.005, s0 + 0.075, s0 + 0.08, 1], [0, 0, 1, 1, 0, 0]),
    transform: [{ translateX: at(t, [0, s0, s0 + 0.08, 1], [0, 0, lineW, lineW]) }],
  });

  // Road rushes past only while the vehicle drives away; 14 dash periods per loop keeps it seamless.
  const roadX = at(t, [0, 0.7, 0.86, 1], [0, 0, -DASH * 14, -DASH * 14]);
  const dashCount = Math.ceil((w + DASH * 15) / DASH);

  return (
    <View style={[s.stage, style]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 400 214" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="spot" cx="50%" cy="80%" rx="60%" ry="65%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.13" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="200" cy="180" rx="280" ry="160" fill="url(#spot)" />
      </Svg>

      {w > 0 ? (
        <>
          {/* road */}
          <View style={[s.road, { bottom: GROUND - 12 }]}>
            <Animated.View style={[s.dashes, { width: dashCount * DASH, transform: [{ translateX: roadX }] }]}>
              {Array.from({ length: dashCount }, (_, i) => <View key={i} style={s.dash} />)}
            </Animated.View>
          </View>

          {/* connection line, privacy lock and signal pulses */}
          <Animated.View style={[s.lineWrap, { left: lineX, top: STICKER_Y - 1, width: lineW, opacity: lineO }]}>
            <Animated.View style={[s.lineDashes, { transform: [{ translateX: lineDraw }] }]}>
              {Array.from({ length: Math.ceil(lineW / 10) }, (_, i) => <View key={i} style={s.lineDash} />)}
            </Animated.View>
          </Animated.View>
          <View style={[s.pulseTrack, { left: lineX - 5, top: STICKER_Y - 5 }]}>
            {[0.46, 0.5, 0.54].map((s0) => <Animated.View key={s0} style={[s.pulse, pulse(s0)]} />)}
          </View>
          <Animated.View style={[s.lock, { left: lineX + lineW / 2 - 15, top: STICKER_Y - 15, transform: [{ scale: lockS }] }]}>
            <Icon name="lock-closed" size={14} color={colors.dark} />
          </Animated.View>

          {/* owner */}
          <Animated.View style={[s.owner, { left: ownerX - 32, top: STICKER_Y - 32, opacity: ownerO, transform: [{ scale: ownerS }] }]}>
            <Animated.View style={[s.ownerRing, ring(0.48)]} />
            <Animated.View style={[s.ownerRing, ring(0.55)]} />
            <View style={s.ownerFace}><Icon name="person" size={30} color={colors.dark} /></View>
            <Animated.View style={[s.callBadge, { transform: [{ rotate: wiggle }] }]}><Icon name="call" size={13} color="#FFFFFF" /></Animated.View>
            <Text style={s.ownerLabel}>Owner</Text>
          </Animated.View>

          {/* vehicle with its sticker and speed streaks */}
          <Animated.View style={[s.box, { left: parkX - BOX / 2, top: BOX_TOP, transform: [{ translateX: carX }, { translateY: bump }, { rotate: carTilt }] }]}>
            <Animated.View style={[s.streaks, { opacity: streaks, transform: [{ scaleX: streakLen }] }]}>
              <View style={[s.streak, { width: 46 }]} /><View style={[s.streak, { width: 30, marginLeft: 16 }]} /><View style={[s.streak, { width: 40, marginLeft: 6 }]} />
            </Animated.View>
            <MaterialCommunityIcons name={v.icon} size={v.size} color="#FFFFFF" />
            <Animated.View style={[s.stickerPos, { opacity: sticker }]}><QrSticker /></Animated.View>
          </Animated.View>

          {/* viewfinder, laser and lock-on tick (fixed in place over the parked vehicle's sticker) */}
          <Animated.View style={[s.finder, { left: parkX - 34, top: STICKER_Y - 34, opacity: finderO, transform: [{ scale: finderS }] }]}>
            <View style={[s.corner, s.tl]} /><View style={[s.corner, s.tr]} /><View style={[s.corner, s.bl]} /><View style={[s.corner, s.br]} />
            <Animated.View style={[s.laser, { opacity: laserO, transform: [{ translateY: laserY }] }]} />
          </Animated.View>
          <Animated.View style={[s.tick, { left: parkX + 22, top: STICKER_Y - 46, transform: [{ scale: tickS }] }]}>
            <Icon name="checkmark" size={15} color={colors.dark} />
          </Animated.View>
        </>
      ) : null}

    </View>
  );
}

/**
 * Stacked headline: lines rise in one after another, then the line matching the story's current act stays bright
 * (with a small marker) while the others dim.
 */
export function StepHeadline({ lines, active, style, delay = 300 }: { lines: string[]; active: number | null; style: StyleProp<TextStyle>; delay?: number }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={lines.join(' ')}>
      {lines.map((line, i) => <StepLine key={line} text={line} on={active == null || active === i} marked={active === i} style={style} delay={delay + i * 160} />)}
    </View>
  );
}

function StepLine({ text, on, marked, style, delay }: { text: string; on: boolean; marked: boolean; style: StyleProp<TextStyle>; delay: number }) {
  const enter = useRef(new Animated.Value(0)).current;
  const lit = useRef(new Animated.Value(1)).current;
  const mark = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 700, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter, delay]);
  useEffect(() => {
    Animated.parallel([
      Animated.timing(lit, { toValue: on ? 1 : 0, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(mark, { toValue: marked ? 1 : 0, damping: 14, stiffness: 180, useNativeDriver: true }),
    ]).start();
  }, [on, marked, lit, mark]);
  return (
    <Animated.View style={[s.stepRow, { opacity: Animated.multiply(enter, lit.interpolate({ inputRange: [0, 1], outputRange: [0.26, 1] })), transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }]}>
      <Animated.View style={[s.marker, { opacity: mark, transform: [{ scale: mark }] }]} />
      <Animated.Text style={[style, { transform: [{ translateX: mark.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]}>{text}</Animated.Text>
    </Animated.View>
  );
}

/** Logo mark with a soft ring that keeps expanding and fading behind it. */
export function PulseLogo({ size = 40 }: { size?: number }) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(p, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [p]);
  return (
    <View style={[s.logoWrap, { width: size, height: size }]}>
      <Animated.View style={[s.ring, { width: size, height: size, borderRadius: size * 0.31, opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] }]} />
      <LogoMark size={size} />
    </View>
  );
}

/** Springs its children up into place with a little overshoot (used for the sign-in form). */
export function SpringUp({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, damping: 13, stiffness: 110, mass: 0.9, delay, useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

const s = createStyles({
  stage: { height: H, marginHorizontal: -24, overflow: 'hidden' },
  road: { position: 'absolute', left: 0, right: 0, height: 2, overflow: 'hidden' },
  dashes: { flexDirection: 'row' },
  dash: { width: 30, height: 2, marginRight: DASH - 30, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.3)' },
  box: { position: 'absolute', width: BOX, height: BOX, alignItems: 'center', justifyContent: 'flex-end' },
  stickerPos: { position: 'absolute', left: BOX / 2 - 16, top: BOX / 2 - 8 - 16 },
  sticker: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.dark },
  streaks: { position: 'absolute', left: -44, top: BOX / 2 - 6, gap: 9 },
  streak: { height: 2, borderRadius: 1, backgroundColor: '#FFFFFF' },
  finder: { position: 'absolute', width: 68, height: 68, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 18, height: 18, borderColor: '#FFFFFF' },
  tl: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 8 },
  tr: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 8 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 8 },
  br: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 8 },
  laser: { width: 56, height: 2.5, borderRadius: 2, backgroundColor: '#FFFFFF', shadowColor: '#FFFFFF', shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  tick: { position: 'absolute', width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  lineWrap: { position: 'absolute', height: 2, overflow: 'hidden' },
  lineDashes: { flexDirection: 'row' },
  lineDash: { width: 6, height: 2, marginRight: 4, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.55)' },
  pulseTrack: { position: 'absolute', width: 10, height: 10 },
  pulse: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF', shadowColor: '#FFFFFF', shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  lock: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  owner: { position: 'absolute', width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  ownerRing: { position: 'absolute', width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#FFFFFF' },
  ownerFace: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  callBadge: { position: 'absolute', right: -4, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: '#22C55E', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.dark },
  ownerLabel: { position: 'absolute', bottom: -24, fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.7)', letterSpacing: 0.4 },
  stepRow: { flexDirection: 'row', alignItems: 'center' },
  marker: { position: 'absolute', left: 0, width: 10, height: 10, borderRadius: 5, backgroundColor: '#D4B483' }, // champagne accent, matches the Ambient light
  logoWrap: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', backgroundColor: '#FFFFFF' },
});

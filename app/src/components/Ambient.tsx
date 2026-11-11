import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

const BASE = '#0D0E11';

/** A soft pool of light drawn as an SVG radial gradient. */
function Glow({ id, color, opacity, style }: { id: string; color: string; opacity: number; style: object }) {
  return (
    <Animated.View style={[{ position: 'absolute' }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.5" stopColor={color} stopOpacity={opacity * 0.35} />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100" height="100" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Premium dark canvas, like a car in a showroom at night: deep graphite, a warm champagne light from the top-right,
 * a cool steel-blue fill from the bottom-left, a vignette, and every few seconds a faint sheen of light gliding across
 * the screen like a reflection travelling over paintwork. Opaque, so it doubles as the screen background.
 */
export function Ambient() {
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const breathe = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    const loops: Animated.CompositeAnimation[] = [];
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive || reduce) return;
      loops.push(Animated.loop(Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 6000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 6000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])));
      loops.push(Animated.loop(Animated.sequence([
        Animated.delay(2200),
        Animated.timing(sweep, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.delay(5200),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])));
      loops.forEach((l) => l.start());
    }).catch(() => {});
    return () => { alive = false; loops.forEach((l) => l.stop()); };
  }, [breathe, sweep]);

  const warm = w * 1.35;
  const cool = w * 1.25;
  return (
    <View style={[StyleSheet.absoluteFill, s.base]} pointerEvents="none" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {w > 0 ? (
        <>
          <Glow
            id="champagne" color="#D4B483" opacity={0.3}
            style={{ width: warm, height: warm, right: -warm * 0.42, top: -warm * 0.45,
              opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }),
              transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}
          />
          <Glow
            id="steel" color="#4A5D85" opacity={0.42}
            style={{ width: cool, height: cool, left: -cool * 0.45, bottom: -cool * 0.35,
              opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }),
              transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }] }}
          />
          {/* the travelling sheen */}
          <Animated.View
            style={[s.sheen, { width: w * 0.55, height: h * 1.6, top: -h * 0.3,
              transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.8, w * 1.3] }) }, { rotate: '18deg' }] }]}
          >
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,240,215,0.07)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          {/* vignette: edges fall off to near-black so the centre feels lit */}
          <LinearGradient colors={['rgba(5,6,8,0.55)', 'rgba(5,6,8,0)', 'rgba(5,6,8,0)', 'rgba(5,6,8,0.65)']} locations={[0, 0.22, 0.7, 1]} style={StyleSheet.absoluteFill} />
          {/* hairline of light along the top edge, like the rim of a glass roof */}
          <LinearGradient colors={['rgba(212,180,131,0)', 'rgba(212,180,131,0.35)', 'rgba(212,180,131,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.rim} />
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  base: { backgroundColor: BASE, overflow: 'hidden' },
  sheen: { position: 'absolute', left: 0 },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, height: 1 },
});

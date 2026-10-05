import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { gradient } from '../theme';

/** One slowly drifting colour orb; the glass panels blur these, which is what makes them read as glass. */
function Orb({ size, color, x, y, dx, dy, ms }: { size: number; color: string; x: number; y: number; dx: number; dy: number; ms: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [t, ms]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size / 2, backgroundColor: color,
        transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) }, { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) }],
      }}
    />
  );
}

/** Full-screen sky gradient with soft floating orbs. Opaque, so stack transitions never show a screen through another. */
export function Backdrop() {
  const { width: w, height: h } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={gradient.bg} style={StyleSheet.absoluteFill} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} />
      <Orb size={w * 0.8} color="rgba(56,189,248,0.38)" x={w * 0.35} y={-w * 0.25} dx={-30} dy={40} ms={7000} />
      <Orb size={w * 0.7} color="rgba(129,140,248,0.26)" x={-w * 0.3} y={h * 0.38} dx={50} dy={-30} ms={9000} />
      <Orb size={w * 0.65} color="rgba(45,212,191,0.26)" x={w * 0.45} y={h * 0.68} dx={-40} dy={-50} ms={8000} />
    </View>
  );
}

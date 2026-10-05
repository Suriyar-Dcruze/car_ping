import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Backdrop } from '../components/Backdrop';
import { Glass } from '../components/Glass';
import { colors, gradient } from '../theme';

/** Logo springs in on a frosted tile, then breathes softly while the app restores the session. */
export function SplashScreen() {
  const enter = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, damping: 12, stiffness: 120, useNativeDriver: true }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breathe, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [enter, breathe]);
  const scale = Animated.multiply(enter.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }), breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }));
  return (
    <View style={s.root}>
      <Backdrop />
      <Animated.View style={{ alignItems: 'center', opacity: enter, transform: [{ scale }] }}>
        <Glass radius={34} tone="strong" style={s.tile}>
          <LinearGradient colors={gradient.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.logo}><Text style={s.logoText}>C</Text></LinearGradient>
        </Glass>
        <Text style={s.name}>Carping</Text>
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 112, height: 112, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 76, height: 76, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' },
  logoText: { fontSize: 44, fontWeight: '800', color: colors.onPrimary },
  name: { marginTop: 18, fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: 0.5 },
});

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ambient } from '../components/Ambient';
import { colors, createStyles } from '../theme';
import { BrandName, LogoMark } from '../components/Logo';

/** Logo mark springs in, then breathes softly while the app restores the session. */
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
      <StatusBar style="light" />
      <Ambient />
      <Animated.View style={{ alignItems: 'center', opacity: enter, transform: [{ scale }] }}>
        <LogoMark size={96} />
        <View style={s.name}><BrandName size={52} stacked /></View>
      </Animated.View>
    </View>
  );
}
const s = createStyles({
  root: { flex: 1, backgroundColor: colors.dark, alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 24, alignItems: 'center' },
});

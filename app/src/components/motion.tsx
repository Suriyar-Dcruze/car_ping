import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, PressableProps, StyleProp, View, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

export const tap = () => { if (Platform.OS === 'ios') void Haptics.selectionAsync().catch(() => {}); };

/**
 * Pressable that springs down on touch (and ticks the haptic engine on iOS).
 * `style` goes on the scaling inner view; `wrapStyle` on the outer touch target (use it for layout like `flex: 1` in a row).
 */
export function PressableScale({ style, wrapStyle, children, scaleTo = 0.96, haptic = true, onPressIn, onPressOut, ...rest }: PressableProps & {
  style?: StyleProp<ViewStyle>; wrapStyle?: StyleProp<ViewStyle>; scaleTo?: number; haptic?: boolean; children?: React.ReactNode;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (n: number) => Animated.spring(v, { toValue: n, speed: 40, bounciness: 6, useNativeDriver: true }).start();
  return (
    <Pressable
      {...rest}
      style={wrapStyle}
      onPressIn={(e) => { to(scaleTo); if (haptic && !rest.disabled) tap(); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}
    >
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children as React.ReactNode}</Animated.View>
    </Pressable>
  );
}

/** Fades + rises into place on mount; give each sibling a growing `index` to stagger them. */
export function Reveal({ index = 0, children, style, from = 18 }: { index?: number; children: React.ReactNode; style?: StyleProp<ViewStyle>; from?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 520, delay: Math.min(index, 10) * 70, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, index]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Wrapper that cross-fades its children when `k` changes (tab content switches). */
export function FadeSwap({ k, children }: { k: string; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [k, v]);
  return <Animated.View key={k} style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>{children}</Animated.View>;
}

export const Spacer = ({ h }: { h: number }) => <View style={{ height: h }} />;

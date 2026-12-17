import React, { useEffect, useRef } from 'react';
import { Animated, DimensionValue, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../theme';

/** Pulsing frosted placeholder block for skeleton loaders. */
export function Skeleton({ width = '100%', height = 16, radius = 8, style }: {
  width?: DimensionValue; height?: DimensionValue; radius?: number; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const o = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 0.9, duration: 800, useNativeDriver: true }),
      Animated.timing(o, { toValue: 0.45, duration: 800, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [o]);
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: colors.fill, opacity: o }, style]} accessibilityLabel="Loading" />;
}

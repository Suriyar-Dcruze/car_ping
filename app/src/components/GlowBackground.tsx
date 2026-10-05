import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

/** Soft sky-blue glows (top-right, bottom-left) behind the profile page, as in the design. */
export function GlowBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="tr" cx="88%" cy="16%" rx="55%" ry="26%" fx="88%" fy="16%" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#38BDF8" stopOpacity="0.28" />
            <Stop offset="1" stopColor="#38BDF8" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="bl" cx="10%" cy="88%" rx="45%" ry="22%" fx="10%" fy="88%" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#38BDF8" stopOpacity="0.22" />
            <Stop offset="1" stopColor="#38BDF8" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tr)" />
        <Rect width="100%" height="100%" fill="url(#bl)" />
      </Svg>
    </View>
  );
}

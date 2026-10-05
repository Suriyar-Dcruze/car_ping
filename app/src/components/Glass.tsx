import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { glass } from '../theme';

type Props = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  intensity?: number;
  /** 'strong' = more opaque (sheets, bars), 'tint' = sky tinted, 'danger' = red tinted. */
  tone?: 'default' | 'strong' | 'tint' | 'danger';
  shadow?: boolean;
  /** Native Liquid Glass reacts to touch (squishes and shimmers). Use on pressable surfaces. */
  interactive?: boolean;
};

const FILL = { default: glass.fill, strong: glass.fillStrong, tint: glass.fillTint, danger: glass.fillDanger } as const;
// Tints for the native effect; 'default' stays clear so the real material shows.
const NATIVE_TINT = { default: undefined, strong: 'rgba(255,255,255,0.28)', tint: 'rgba(56,189,248,0.22)', danger: 'rgba(248,113,113,0.28)' } as const;

// iOS 26+ has the real Liquid Glass material; everything else gets a blur + specular-rim imitation of it.
const NATIVE = Platform.OS === 'ios' && isLiquidGlassAvailable();

/**
 * Liquid Glass surface. On iOS 26 it is the system material (lensing, adaptive tint, touch response).
 * Elsewhere: backdrop blur + light fill + a specular rim that is bright top-left and fades bottom-right.
 * The glass layers sit in a clipped underlay, so children lay out like in a normal View and may overhang it.
 */
export function Glass({ children, style, radius = 22, intensity = glass.blur, tone = 'default', shadow = true, interactive = false }: Props) {
  return (
    <View style={[shadow && s.shadow, { borderRadius: radius }, style]}>
      {NATIVE ? (
        <GlassView
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
          glassEffectStyle="regular"
          tintColor={NATIVE_TINT[tone]}
          isInteractive={interactive}
          pointerEvents="none"
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, s.clip, { borderRadius: radius }]} pointerEvents="none">
          <BlurView intensity={intensity} tint="light" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: FILL[tone] }]} />
          <LinearGradient colors={['rgba(255,255,255,0.5)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.8 }} style={StyleSheet.absoluteFill} />
          {/* specular rim: bright on the top/left edges, faint on the bottom/right, like light catching a lens */}
          <View style={[StyleSheet.absoluteFill, s.rim, { borderRadius: radius }]} />
        </View>
      )}
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  shadow: {
    shadowColor: '#0B5C8F', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: Platform.OS === 'android' ? 4 : 0,
  },
  clip: { overflow: 'hidden' },
  rim: { borderWidth: 1.2, borderTopColor: 'rgba(255,255,255,0.98)', borderLeftColor: 'rgba(255,255,255,0.85)', borderRightColor: 'rgba(255,255,255,0.35)', borderBottomColor: 'rgba(255,255,255,0.3)' },
});

import React from 'react';
import { View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

/**
 * A friendly illustrated person (skin tone, hair, outfit and background picked from `seed`), used where a chat
 * shows the other person. No real photo is ever sent, so this stands in for one: the same seed always draws the
 * same person, and nothing in it reveals who they are.
 */
const BACKS = ['#DCE6F7', '#F8E1D8', '#DFF1E6', '#EDE3F6', '#FBEFD2', '#D9EEF2'];
const SKINS = [
  { skin: '#F2C9A5', shade: '#DFAE88' },
  { skin: '#E0A97E', shade: '#C98F64' },
  { skin: '#C68A5E', shade: '#AD724A' },
  { skin: '#9C6440', shade: '#83512F' },
  { skin: '#F6D7BC', shade: '#E4BC9B' },
];
const HAIRS = ['#2B1E17', '#4A3020', '#1C1C24', '#7A4B2A', '#3A2A1E'];
const SHIRTS = ['#1B2F5B', '#E07A5F', '#2F7D6D', '#6B4FA3', '#C9873A', '#3B6FB6'];
type Style = 'short' | 'side' | 'long' | 'bun' | 'beard' | 'curly';
const STYLES: Style[] = ['short', 'long', 'beard', 'bun', 'side', 'curly'];

/** Small stable string hash (FNV-1a). */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const pick = <T,>(list: T[], h: number, salt: number) => list[Math.floor(h / salt) % list.length];

export function PersonAvatar({ seed, size = 46, ring, style }: { seed: string; size?: number; ring?: string; style?: StyleProp<ViewStyle> }) {
  const h = hash(seed);
  const back = pick(BACKS, h, 1);
  const { skin, shade } = pick(SKINS, h, 7);
  const hair = pick(HAIRS, h, 53);
  const shirt = pick(SHIRTS, h, 211);
  const kind = pick(STYLES, h, 1301);

  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: back },
      ring ? { borderWidth: 2, borderColor: ring } : null, style]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        {/* Long hair falls behind the shoulders, so it's drawn first. */}
        {kind === 'long' ? <Path d="M29 46 C27 22 39 15 50 15 C62 15 73 22 71 46 L73 76 C62 70 38 70 27 76 Z" fill={hair} /> : null}

        {/* Shoulders and neck */}
        <Path d="M12 104 C12 80 30 69 50 69 C70 69 88 80 88 104 Z" fill={shirt} />
        <Rect x="43" y="55" width="14" height="16" rx="5" fill={shade} />
        <Path d="M41 69 L50 78 L59 69 Z" fill={shade} />

        {/* Head */}
        <Circle cx="32.5" cy="44" r="4" fill={shade} />
        <Circle cx="67.5" cy="44" r="4" fill={shade} />
        <Ellipse cx="50" cy="42" rx="17" ry="19.5" fill={skin} />

        {/* Hair on top */}
        {kind === 'short' ? <Path d="M32.5 41 C31 23 43 17 51 17 C63 17 70 25 67.5 41 C65 32 58 28 50 28.5 C42 29 36 33 32.5 41 Z" fill={hair} /> : null}
        {kind === 'side' ? <Path d="M32.5 42 C30 22 44 16 53 17 C65 18 70 27 67.5 40 C62 31 52 27 44 31 C39 33 35 37 32.5 42 Z" fill={hair} /> : null}
        {kind === 'long' ? <Path d="M33 40 C33 24 43 18 51 18 C61 18 68 25 67 40 C60 33 46 27 33 40 Z" fill={hair} /> : null}
        {kind === 'bun' ? (
          <G fill={hair}>
            <Circle cx="50" cy="15" r="8" />
            <Path d="M33 40 C32 24 42 19 50 19 C59 19 68 24 67 40 C62 31 55 28 50 28 C44 28 37 31 33 40 Z" />
          </G>
        ) : null}
        {kind === 'beard' ? (
          <G fill={hair}>
            <Path d="M32.5 40 C31 24 42 18 50 18 C60 18 69 24 67.5 40 C64 33 57 30 50 30 C43 30 36 33 32.5 40 Z" />
            <Path d="M33.5 46 C34 58 41 63 50 63 C59 63 66 58 66.5 46 C63 52 58 55 50 55 C42 55 37 52 33.5 46 Z" />
          </G>
        ) : null}
        {kind === 'curly' ? (
          <G fill={hair}>
            <Circle cx="38" cy="28" r="7" /><Circle cx="47" cy="22" r="7.5" /><Circle cx="57" cy="23" r="7" />
            <Circle cx="64" cy="31" r="6" /><Circle cx="34" cy="36" r="5" />
          </G>
        ) : null}

        {/* Face */}
        <Circle cx="43.5" cy="44" r="1.9" fill="#2A2320" />
        <Circle cx="56.5" cy="44" r="1.9" fill="#2A2320" />
        {kind === 'beard'
          ? <Path d="M45.5 52.5 Q50 55 54.5 52.5" stroke="#F5EDE8" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          : <Path d="M45 51.5 Q50 55.5 55 51.5" stroke="#9A5A44" strokeWidth="1.7" fill="none" strokeLinecap="round" />}
      </Svg>
    </View>
  );
}

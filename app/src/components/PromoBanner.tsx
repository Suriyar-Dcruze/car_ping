import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon, IconName } from './Icon';
import { Glass } from './Glass';
import { colors, shadow } from '../theme';
import type { Banner } from '../api/home';

/** Banner colours come from the API; they're laid over a soft white-to-clear gradient so every banner reads as glossy glass. */
export function PromoBanner({ banner, width }: { banner: Banner; width: number }) {
  return (
    <View style={[s.card, { width, backgroundColor: banner.bgColor }]} accessible accessibilityLabel={banner.title.replace('\n', ' ')}>
      <LinearGradient colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.05)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={s.edge} pointerEvents="none" />
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{banner.title}</Text>
        {banner.subtitle ? <Text style={s.sub} numberOfLines={2}>{banner.subtitle}</Text> : null}
      </View>
      {banner.imageUrl ? (
        <Image source={{ uri: banner.imageUrl }} style={s.img} resizeMode="contain" />
      ) : (
        // Placeholder illustration until real artwork is supplied via imageUrl
        <Glass radius={44} style={s.art}><Icon name={banner.icon as IconName} size={42} color={colors.text} /></Glass>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: { height: 150, borderRadius: 28, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 12, overflow: 'hidden', ...shadow },
  edge: { ...StyleSheet.absoluteFill, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: colors.text },
  sub: { marginTop: 6, fontSize: 13, color: colors.muted },
  art: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  img: { width: 96, height: 96 },
});

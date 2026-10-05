import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { colors, shadow } from '../theme';
import type { Banner } from '../api/home';

export function PromoBanner({ banner, width }: { banner: Banner; width: number }) {
  return (
    <View style={[s.card, { width, backgroundColor: banner.bgColor }]} accessible accessibilityLabel={banner.title.replace('\n', ' ')}>
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{banner.title}</Text>
        {banner.subtitle ? <Text style={s.sub} numberOfLines={2}>{banner.subtitle}</Text> : null}
      </View>
      {banner.imageUrl ? (
        <Image source={{ uri: banner.imageUrl }} style={s.img} resizeMode="contain" />
      ) : (
        // Placeholder illustration until real artwork is supplied via imageUrl
        <View style={s.art}><Icon name={banner.icon as IconName} size={44} color={colors.text} /></View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: { height: 150, borderRadius: 20, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 12, ...shadow },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: colors.text },
  sub: { marginTop: 6, fontSize: 13, color: colors.muted },
  art: { width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center' },
  img: { width: 96, height: 96 },
});

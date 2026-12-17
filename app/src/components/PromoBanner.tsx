import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { makeStyles } from '../theme';
import type { Banner } from '../api/home';

/** Compact glass ad card: title and tagline on the left, artwork on a banner-coloured disc on the right. */
export function PromoBanner({ banner, width }: { banner: Banner; width: number }) {
  const s = useS();
  return (
    <View style={[s.card, { width }]} accessible accessibilityLabel={banner.title.replace('\n', ' ')}>
      <View style={s.text}>
        <Text style={s.title} numberOfLines={2}>{banner.title}</Text>
        {banner.subtitle ? <Text style={s.sub} numberOfLines={1}>{banner.subtitle}</Text> : null}
      </View>
      <View style={[s.disc, { backgroundColor: banner.bgColor }]}>
        {banner.imageUrl ? (
          <Image source={{ uri: banner.imageUrl }} style={s.img} resizeMode="contain" />
        ) : (
          // Placeholder illustration until real artwork is supplied via imageUrl
          <Icon name={banner.icon as IconName} size={30} color="#0D0E11" />
        )}
      </View>
    </View>
  );
}
const useS = makeStyles(({ colors, glass }) => ({
  card: { height: 92, borderRadius: 28, paddingLeft: 20, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  text: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.text, letterSpacing: -0.2 },
  sub: { marginTop: 2, fontSize: 13, color: colors.muted },
  disc: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  img: { width: 50, height: 50 },
}));

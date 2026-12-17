import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { makeStyles } from '../theme';
import { assetUrl } from '../api/client';

/** Shows the user's photo when set, else a primary circle with their first initial. */
export function ProfileAvatar({ name, imageUrl, size = 60 }: { name?: string | null; imageUrl?: string | null; size?: number }) {
  const s = useS();
  const [failed, setFailed] = useState(false);
  const uri = assetUrl(imageUrl);
  const letter = (name?.trim()[0] ?? '').toUpperCase() || 'C';
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[s.c, round]} accessibilityRole="image" accessibilityLabel={name ? `Profile: ${name}` : 'Profile'}>
      {uri && !failed ? (
        <Image source={{ uri }} style={round} onError={() => setFailed(true)} />
      ) : (
        <Text style={[s.t, { fontSize: size * 0.45 }]}>{letter}</Text>
      )}
    </View>
  );
}
const useS = makeStyles(({ colors, glass }) => ({
  c: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2.5, borderColor: colors.border, shadowColor: '#000000', shadowOpacity: glass.shadowOpacity, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  t: { color: colors.onPrimary, fontWeight: '700' },
}));

import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export function SplashScreen() {
  return (
    <View style={s.root}>
      <View style={s.logo}><Text style={s.logoText}>C</Text></View>
      <Text style={s.name}>Carping</Text>
      <ActivityIndicator color={colors.onPrimary} style={{ marginTop: 32 }} />
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 88, height: 88, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  logoText: { fontSize: 48, fontWeight: '800', color: colors.onPrimary },
  name: { marginTop: 16, fontSize: 32, fontWeight: '700', color: colors.onPrimary, letterSpacing: 1 },
});

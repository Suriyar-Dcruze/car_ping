import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Icon, IconName } from './Icon';
import { QRCodeButton } from './QRCodeButton';
import { colors } from '../theme';

const ITEMS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  Home: { label: 'Home', icon: 'home-outline', active: 'home' },
  Calls: { label: 'Calls', icon: 'call-outline', active: 'call' },
  ScanQR: { label: 'Scan QR', icon: 'qr-code-outline', active: 'qr-code' },
  OrderList: { label: 'Order List', icon: 'checkbox-outline', active: 'checkbox' },
  Shop: { label: 'Shop Now', icon: 'storefront-outline', active: 'storefront' },
};

/** Fixed bottom bar. Home/Calls/OrderList/Shop are tabs; the centre button opens the scanner (a root-level screen). */
export function BottomNavigation({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, i) => {
        const item = ITEMS[route.name];
        const focused = state.index === i;
        if (route.name === 'ScanQR') {
          return (
            <View key={route.key} style={s.centerSlot}>
              <View style={s.centerBtn}><QRCodeButton onPress={() => navigation.getParent()?.navigate('QRScanner')} /></View>
              <Text style={s.centerLabel}>{item.label}</Text>
            </View>
          );
        }
        const color = focused ? colors.primary : colors.inactive;
        return (
          <Pressable
            key={route.key}
            style={s.item}
            onPress={() => { if (!focused) navigation.navigate(route.name); }}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={item.label}
          >
            <Icon name={focused ? item.active : item.icon} size={24} color={color} />
            <Text style={[s.label, { color }]} numberOfLines={1}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.cardBorder,
    paddingTop: 8, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: -2 }, elevation: 10,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 48 },
  label: { fontSize: 11, fontWeight: '600' },
  centerSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minHeight: 48 },
  centerBtn: { position: 'absolute', top: -38 },
  centerLabel: { fontSize: 11, fontWeight: '600', color: colors.muted },
});

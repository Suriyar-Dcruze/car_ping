import React, { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Icon, IconName } from './Icon';
import { Glass } from './Glass';
import { PressableScale, tap } from './motion';
import { colors } from '../theme';

const ITEMS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  Home: { label: 'Home', icon: 'home-outline', active: 'home' },
  Calls: { label: 'Calls', icon: 'call-outline', active: 'call' },
  OrderList: { label: 'Orders', icon: 'checkbox-outline', active: 'checkbox' },
  Shop: { label: 'Shop', icon: 'storefront-outline', active: 'storefront' },
};

function TabItem({ focused, item, onPress }: { focused: boolean; item: (typeof ITEMS)[string]; onPress: () => void }) {
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: focused ? 1 : 0, damping: 14, stiffness: 220, useNativeDriver: true }).start();
  }, [focused, v]);
  const color = focused ? colors.link : colors.muted;
  return (
    <Pressable style={s.item} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={item.label}>
      <Animated.View style={{ alignItems: 'center', gap: 2, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] }}>
        <Icon name={focused ? item.active : item.icon} size={22} color={color} />
        <Text style={[s.label, { color }]} numberOfLines={1}>{item.label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Floating Liquid Glass navigation: a capsule holding the four tabs, with a glass "lens" that slides (and stretches
 * a little in flight) to the selected tab, plus a separate round Scan button that opens the root-level scanner.
 */
export function BottomNavigation({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const tabs = state.routes.filter((r) => ITEMS[r.name]);
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const stretch = useRef(new Animated.Value(0)).current;
  const slot = w / Math.max(tabs.length, 1);
  const focusedName = state.routes[state.index]?.name;
  const idx = Math.max(0, tabs.findIndex((r) => r.name === focusedName));

  useEffect(() => {
    if (!slot) return;
    Animated.spring(x, { toValue: idx * slot, damping: 16, stiffness: 190, mass: 0.9, useNativeDriver: true }).start();
    stretch.setValue(1);
    Animated.spring(stretch, { toValue: 0, damping: 12, stiffness: 140, useNativeDriver: true }).start();
  }, [idx, slot, x, stretch]);

  return (
    <View style={[s.wrap, { bottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <Glass radius={34} intensity={55} style={s.bar} interactive>
        <View style={s.row} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
          {slot > 0 ? (
            <Animated.View style={[s.lens, { width: slot, transform: [{ translateX: x }, { scaleX: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) }, { scaleY: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) }] }]}>
              <Glass radius={28} tone="strong" intensity={30} style={{ flex: 1 }} shadow={false} />
            </Animated.View>
          ) : null}
          {tabs.map((route) => (
            <TabItem key={route.key} focused={route.name === focusedName} item={ITEMS[route.name]} onPress={() => { if (route.name !== focusedName) { tap(); navigation.navigate(route.name); } }} />
          ))}
        </View>
      </Glass>
      <PressableScale onPress={() => navigation.getParent()?.navigate('QRScanner')} scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Scan QR">
        <Glass radius={34} tone="tint" intensity={55} style={s.scan} interactive>
          <Icon name="qr-code-outline" size={28} color={colors.link} />
        </Glass>
      </PressableScale>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { flex: 1, height: 68, padding: 4 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  lens: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  label: { fontSize: 10.5, fontWeight: '700' },
  scan: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center' },
});

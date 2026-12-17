import React, { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Icon, IconName } from './Icon';
import { Glass } from './Glass';
import { PressableScale, tap } from './motion';
import { makeStyles, useTheme } from '../theme';
import { useUnreadMessages } from '../chat/useUnreadMessages';

const ITEMS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  Home: { label: 'Home', icon: 'home-outline', active: 'home' },
  Calls: { label: 'Calls', icon: 'call-outline', active: 'call' },
  Messages: { label: 'Chats', icon: 'chatbubbles-outline', active: 'chatbubbles' },
  Shop: { label: 'Shop', icon: 'storefront-outline', active: 'storefront' },
};

function TabItem({ focused, item, badge, onPress }: { focused: boolean; item: (typeof ITEMS)[string]; badge?: number; onPress: () => void }) {
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: focused ? 1 : 0, damping: 14, stiffness: 220, useNativeDriver: true }).start();
  }, [focused, v]);
  const { colors } = useTheme();
  const s = useS();
  const color = focused ? colors.onPrimary : colors.inactive;
  return (
    <Pressable style={s.item} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={badge ? `${item.label}, ${badge} unread` : item.label}>
      <Animated.View style={{ alignItems: 'center', gap: 2, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] }}>
        <View>
          <Icon name={focused ? item.active : item.icon} size={22} color={color} />
          {badge ? <View style={s.badge}><Text style={s.badgeText}>{badge > 99 ? '99+' : badge}</Text></View> : null}
        </View>
        <Text style={[s.label, { color }]} numberOfLines={1}>{item.label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Floating navigation: a raised capsule holding the four tabs (Messages shows its unread count), with a primary chip that slides (and stretches
 * a little in flight) to the selected tab, plus a separate round terracotta Scan button that opens the root-level scanner.
 */
export function BottomNavigation({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const s = useS();
  const unread = useUnreadMessages();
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
      <Glass radius={34} tone="dark" style={s.bar}>
        <View style={s.row} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
          {slot > 0 ? (
            <Animated.View style={[s.lens, { width: slot, transform: [{ translateX: x }, { scaleX: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) }, { scaleY: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) }] }]}>
              <Glass radius={28} tone="solid" style={{ flex: 1 }} shadow={false} />
            </Animated.View>
          ) : null}
          {tabs.map((route) => (
            <TabItem key={route.key} focused={route.name === focusedName} item={ITEMS[route.name]} badge={route.name === 'Messages' ? unread : 0} onPress={() => { if (route.name !== focusedName) { tap(); navigation.navigate(route.name); } }} />
          ))}
        </View>
      </Glass>
      <PressableScale onPress={() => navigation.getParent()?.navigate('QRScanner')} scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Scan QR">
        <View style={s.scan}>
          <Icon name="scan-outline" size={28} color={colors.onAccent} />
        </View>
      </PressableScale>
    </View>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  wrap: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { flex: 1, height: 68, padding: 4 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  lens: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  label: { fontSize: 10.5, fontWeight: '700' },
  badge: { position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.accentSolid, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: glass.fillDark },
  badgeText: { color: colors.onAccent, fontSize: 10, fontWeight: '800' },
  scan: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.accentSolid, alignItems: 'center', justifyContent: 'center', shadowColor: colors.accentSolid, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
}));

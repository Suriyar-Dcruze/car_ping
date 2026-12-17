import React, { useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { Glass } from './Glass';
import { tap } from './motion';
import { makeStyles } from '../theme';

/** iOS-style segmented control: a glass track with a primary thumb that glides to the selected option. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const s = useS();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const seg = w ? (w - 8) / options.length : 0;
  React.useEffect(() => {
    Animated.spring(x, { toValue: idx * seg, damping: 18, stiffness: 220, mass: 0.8, useNativeDriver: true }).start();
  }, [idx, seg, x]);
  return (
    <Glass radius={18} style={s.track}>
      <View style={s.row} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width + 8)}>
        {seg > 0 ? <Animated.View style={[s.thumb, { width: seg, transform: [{ translateX: x }] }]}><Glass radius={14} tone="solid" shadow={false} style={{ flex: 1 }} /></Animated.View> : null}
        {options.map((o) => (
          <Pressable key={o.value} style={s.opt} onPress={() => { if (o.value !== value) { tap(); onChange(o.value); } }} accessibilityRole="tab" accessibilityState={{ selected: o.value === value }}>
            <Text style={[s.label, o.value === value && s.labelOn]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </Glass>
  );
}

const useS = makeStyles(({ colors }) => ({
  track: { padding: 4, marginBottom: 20 },
  row: { flexDirection: 'row' },
  thumb: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  opt: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  label: { fontSize: 15, fontWeight: '600', color: colors.muted },
  labelOn: { color: colors.onPrimary },
}));

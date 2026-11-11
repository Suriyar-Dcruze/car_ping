import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from './Icon';
import { colors, font } from '../theme';
import { normalizeVehicleNumber } from '../utils/vehicle';

type Props = { value: string; onChange: (v: string) => void; onSubmit: () => void; loading?: boolean; hasError?: boolean };

export function VehicleSearchBar({ value, onChange, onSubmit, loading, hasError }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.wrap, focused && s.focus, hasError && s.err]}>
      <Icon name="search-outline" size={22} color={colors.muted} />
      <TextInput
        style={s.input}
        value={value}
        onChangeText={(t) => onChange(normalizeVehicleNumber(t).slice(0, 12))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Search Vehicle Number"
        placeholderTextColor={colors.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        editable={!loading}
        accessibilityLabel="Search vehicle number"
      />
      {loading ? <ActivityIndicator color={colors.link} /> : null}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: 12, height: 58, paddingHorizontal: 20, borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  focus: { borderColor: colors.accent, borderWidth: 1 },
  err: { shadowColor: colors.error, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
  input: { flex: 1, fontSize: font.body + 1, color: colors.text, height: '100%' },
});

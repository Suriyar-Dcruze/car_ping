import React from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from './Icon';
import { colors, font, shadow } from '../theme';
import { normalizeVehicleNumber } from '../utils/vehicle';

type Props = { value: string; onChange: (v: string) => void; onSubmit: () => void; loading?: boolean; hasError?: boolean };

export function VehicleSearchBar({ value, onChange, onSubmit, loading, hasError }: Props) {
  return (
    <View style={[s.wrap, hasError && { borderColor: colors.error }]}>
      <Icon name="search-outline" size={22} color={colors.muted} />
      <TextInput
        style={s.input}
        value={value}
        onChangeText={(t) => onChange(normalizeVehicleNumber(t).slice(0, 12))}
        placeholder="Search Vehicle Number"
        placeholderTextColor={colors.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        editable={!loading}
        accessibilityLabel="Search vehicle number"
      />
      {loading ? <ActivityIndicator color={colors.text} /> : null}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: 12, height: 58, paddingHorizontal: 18, borderRadius: 29,
    borderWidth: 1.5, borderColor: colors.cardBorder, backgroundColor: colors.card, ...shadow,
  },
  input: { flex: 1, fontSize: font.body, color: colors.text, height: '100%' },
});

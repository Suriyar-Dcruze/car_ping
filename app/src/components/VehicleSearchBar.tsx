import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from './Icon';
import { fonts, makeStyles, useTheme } from '../theme';
import { normalizeVehicleNumber } from '../utils/vehicle';

type Props = { value: string; onChange: (v: string) => void; onSubmit: () => void; loading?: boolean; hasError?: boolean };

/** Card-style search field set in the mono face, like a number plate; the border turns cobalt while focused. */
export function VehicleSearchBar({ value, onChange, onSubmit, loading, hasError }: Props) {
  const { colors } = useTheme();
  const s = useS();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.wrap, focused && s.focus, hasError && s.err]}>
      <Icon name="search" size={18} color={colors.link} />
      <TextInput
        style={[s.input, !value && s.placeholder]}
        value={value}
        onChangeText={(t) => onChange(normalizeVehicleNumber(t).slice(0, 12))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="SEARCH VEHICLE NUMBER"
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

const useS = makeStyles(({ colors, glass }) => ({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: 12, height: 52, paddingHorizontal: 16, borderRadius: 16,
    backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border,
  },
  focus: { borderColor: colors.link, borderWidth: 1 },
  err: { borderColor: colors.error, borderWidth: 1 },
  input: { flex: 1, height: '100%', fontFamily: fonts.monoBold, fontSize: 16, letterSpacing: 1.2, color: colors.text },
  placeholder: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 1 },
}));

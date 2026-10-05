import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { Glass } from './Glass';
import { colors, font } from '../theme';

type Props = TextInputProps & {
  label: string; required?: boolean; error?: string | null; prefix?: string; readOnlyField?: boolean; multiline?: boolean;
};

/** Glass-pill labelled input; the rim lights up in sky blue while focused. */
export function FormField({ label, required, error, prefix, readOnlyField, multiline, style, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.group}>
      <Text style={s.label}>{label}{required ? <Text style={s.star}>*</Text> : null}</Text>
      <Glass
        radius={multiline ? 24 : 28}
        tone={readOnlyField ? 'tint' : 'default'}
        style={[s.box, multiline && s.boxMulti, focused && s.focus, !!error && s.err]}
      >
        {prefix ? <><Text style={s.prefix}>{prefix}</Text><View style={s.sep} /></> : null}
        <TextInput
          {...rest}
          multiline={multiline}
          editable={!readOnlyField && rest.editable !== false}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
          style={[s.input, multiline && s.inputMulti, readOnlyField && { color: colors.muted }, style]}
        />
      </Glass>
      {error ? <Text style={s.errText} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  group: { marginBottom: 18 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 8, marginLeft: 6 },
  star: { color: '#EF4444' },
  box: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 22 },
  boxMulti: { alignItems: 'flex-start', minHeight: 112, paddingTop: 4 },
  focus: { shadowColor: '#0EA5E9', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
  err: { shadowColor: colors.error, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  prefix: { fontSize: font.body, color: colors.text, fontWeight: '500' },
  sep: { width: 1, height: 28, backgroundColor: colors.border, marginHorizontal: 14 },
  input: { flex: 1, fontSize: 17, color: colors.text, height: 54, letterSpacing: 0.3 },
  inputMulti: { height: undefined, minHeight: 100, paddingTop: 14, textAlignVertical: 'top' },
  errText: { marginTop: 6, marginLeft: 20, color: colors.error, fontSize: 13 },
});

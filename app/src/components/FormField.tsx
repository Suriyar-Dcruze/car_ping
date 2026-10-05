import React from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { colors, font } from '../theme';

type Props = TextInputProps & {
  label: string; required?: boolean; error?: string | null; prefix?: string; readOnlyField?: boolean; multiline?: boolean;
};

/** Pill-shaped labelled input used on forms (Edit Profile). */
export function FormField({ label, required, error, prefix, readOnlyField, multiline, style, ...rest }: Props) {
  return (
    <View style={s.group}>
      <Text style={s.label}>{label}{required ? <Text style={s.star}>*</Text> : null}</Text>
      <View style={[s.box, multiline && s.boxMulti, !!error && s.err, readOnlyField && s.readonly]}>
        {prefix ? <><Text style={s.prefix}>{prefix}</Text><View style={s.sep} /></> : null}
        <TextInput
          {...rest}
          multiline={multiline}
          editable={!readOnlyField && rest.editable !== false}
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
          style={[s.input, multiline && s.inputMulti, style]}
        />
      </View>
      {error ? <Text style={s.errText} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  group: { marginBottom: 18 },
  label: { fontSize: 17, color: colors.text, marginBottom: 10, letterSpacing: 0.2 },
  star: { color: '#EF4444' },
  box: {
    flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: 28, borderWidth: 1, borderColor: '#D8DCE1',
    backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 24,
  },
  boxMulti: { alignItems: 'flex-start', borderRadius: 28, minHeight: 112, paddingTop: 4 },
  readonly: { backgroundColor: '#F5F6F7' },
  err: { borderColor: colors.error },
  prefix: { fontSize: font.body, color: colors.text, fontWeight: '500' },
  sep: { width: 1, height: 28, backgroundColor: '#D8DCE1', marginHorizontal: 14 },
  input: { flex: 1, fontSize: 18, color: colors.text, height: 54, letterSpacing: 0.5 },
  inputMulti: { height: undefined, minHeight: 100, paddingTop: 14, textAlignVertical: 'top' },
  errText: { marginTop: 6, marginLeft: 20, color: colors.error, fontSize: 13 },
});

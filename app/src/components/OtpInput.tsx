import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Glass } from './Glass';
import { colors } from '../theme';

type Props = { value: string; onChange: (v: string) => void; length?: number; editable?: boolean; hasError?: boolean };

/**
 * One real (transparent) TextInput captures all typing, paste, backspace and SMS autofill;
 * the six boxes only display its value. This avoids focus-juggling between separate inputs.
 */
export function OtpInput({ value, onChange, length = 6, editable = true, hasError }: Props) {
  const input = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(t);
  }, []);

  const active = Math.min(value.length, length - 1);

  return (
    <Pressable onPress={() => input.current?.focus()} accessible={false} style={s.wrap}>
      <View style={s.row} pointerEvents="none">
        {Array.from({ length }, (_, i) => {
          const isActive = focused && editable && i === active && value.length < length;
          return (
            <Glass key={i} radius={16} tone={value[i] ? 'strong' : 'default'} style={[s.box, isActive && s.active, hasError && s.err]}>
              <Text style={s.digit}>{value[i] ?? ''}</Text>
              {isActive ? <View style={s.caret} /> : null}
            </Glass>
          );
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={editable}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={length + 8} // allows pasting text like "OTP: 482 913"; trimmed to digits above
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        caretHidden
        accessibilityLabel={`Enter ${length} digit OTP`}
        style={s.hidden}
      />
    </Pressable>
  );
}

const BOX = 48;
const s = StyleSheet.create({
  wrap: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  box: { width: BOX, height: 58, alignItems: 'center', justifyContent: 'center' },
  active: { shadowColor: '#0EA5E9', shadowOpacity: 0.55, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  err: { shadowColor: colors.error, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  digit: { fontSize: 24, fontWeight: '700', color: colors.text },
  caret: { position: 'absolute', width: 2, height: 24, backgroundColor: colors.primary },
  // Covers the row so taps/long-press paste hit the real input; invisible.
  hidden: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, color: 'transparent',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', cursor: 'text' } as object) : null),
  },
});

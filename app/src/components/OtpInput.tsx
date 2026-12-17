import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, createStyles } from '../theme';

type Props = { value: string; onChange: (v: string) => void; length?: number; editable?: boolean; hasError?: boolean };

/**
 * One real (transparent) TextInput captures all typing, paste, backspace and SMS autofill;
 * the six boxes only display its value. This avoids focus-juggling between separate inputs.
 */
export function OtpInput({ value, onChange, length = 6, editable = true, hasError }: Props) {
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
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
            <View key={i} style={[s.box, value[i] ? s.filled : s.empty, isActive && s.active, hasError && s.err]}>
              <Text style={s.digit}>{value[i] ?? ''}</Text>
              {isActive ? <View style={s.caret} /> : null}
            </View>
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
const s = createStyles({
  wrap: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  // Built for the dark sign-in canvas: ghost boxes that turn solid white once a digit lands.
  box: { width: BOX, height: 60, borderRadius: 18, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  empty: { backgroundColor: 'rgba(255,255,255,0.10)' },
  filled: { backgroundColor: '#FFFFFF' },
  active: { borderColor: '#FFFFFF' },
  err: { borderColor: '#FF6B6B' },
  digit: { fontSize: 24, fontWeight: '600', color: colors.ink },
  caret: { position: 'absolute', width: 2, height: 24, borderRadius: 1, backgroundColor: '#FFFFFF' },
  // Covers the row so taps/long-press paste hit the real input; invisible.
  hidden: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, color: 'transparent',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', cursor: 'text' } as object) : null),
  },
});

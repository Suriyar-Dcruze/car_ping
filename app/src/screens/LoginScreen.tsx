import React, { useState } from 'react';
import {
  FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { colors, font, radius, spacing } from '../theme';
import { COUNTRIES, Country, isValidNational, sanitizeNational, toE164 } from '../utils/phone';
import { requestOtp } from '../api/auth';
import { ApiError } from '../api/client';
import { pendingOtpStorage } from '../auth/tokenStorage';
import type { AuthStackParams } from '../navigation';

export function LoginScreen({ navigation }: NativeStackScreenProps<AuthStackParams, 'Login'>) {
  const [country, setCountry] = useState<Country>(COUNTRIES[0]);
  const [national, setNational] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);

  const valid = isValidNational(national, country);
  const showInvalid = touched && !valid && national.length > 0;

  const submit = async () => {
    setTouched(true);
    if (!valid) {
      setError('Invalid mobile number. Please enter a valid 10-digit mobile number.');
      return;
    }
    setError(null);
    setLoading(true);
    const mobile = toE164(country, national);
    try {
      const meta = await requestOtp(mobile);
      const now = Date.now();
      const expiresAt = new Date(meta.expiresAt).getTime();
      const resendAt = now + meta.resendIn * 1000;
      await pendingOtpStorage.set({ mobile, expiresAt, resendAt });
      navigation.navigate('VerifyOtp', { mobile, expiresAt, resendAt });
    } catch (e) {
      setError(e instanceof ApiError ? friendly(e) : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={s.logo}><Text style={s.logoText}>C</Text></View>
          <Text style={s.brand}>Carping</Text>
          <Text style={s.title} accessibilityRole="header">Welcome to Carping</Text>
          <Text style={s.sub}>Enter your registered mobile number to continue.</Text>

          <View style={[s.field, (showInvalid || error) && s.fieldErr]}>
            <Pressable
              style={s.cc}
              onPress={() => setPicker(true)}
              accessibilityRole="button"
              accessibilityLabel={`Country code ${country.code}, ${country.name}. Tap to change`}
            >
              <Text style={s.ccText}>{country.flag} {country.code}</Text>
              <Text style={s.caret}>▾</Text>
            </Pressable>
            <View style={s.divider} />
            <TextInput
              style={s.input}
              value={national}
              onChangeText={(t) => { setNational(sanitizeNational(t, country)); setError(null); }}
              onBlur={() => setTouched(true)}
              placeholder="Enter your mobile number"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={country.digits + 6}
              textContentType="telephoneNumber"
              autoComplete="tel"
              editable={!loading}
              accessibilityLabel="Mobile number"
              onSubmitEditing={submit}
            />
          </View>
          {showInvalid && !error ? (
            <Text style={s.hint}>Enter a valid {country.digits}-digit mobile number.</Text>
          ) : null}

          {error ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}

          <View style={{ marginTop: spacing.lg }}>
            <Button title="Get OTP" onPress={submit} loading={loading} disabled={!valid} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}>
        <Pressable style={s.backdrop} onPress={() => setPicker(false)} />
        <View style={s.sheet}>
          <Text style={s.sheetTitle}>Select country</Text>
          <FlatList
            data={COUNTRIES}
            keyExtractor={(c) => c.code}
            renderItem={({ item }) => (
              <Pressable
                style={s.row}
                onPress={() => { setCountry(item); setNational(sanitizeNational(national, item)); setPicker(false); }}
              >
                <Text style={s.rowText}>{item.flag}  {item.name}</Text>
                <Text style={s.rowCode}>{item.code}</Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function friendly(e: ApiError) {
  if (e.status === 404) return 'This mobile number is not registered with Carping.';
  if (e.status === 400) return 'Invalid mobile number. Please enter a valid 10-digit mobile number.';
  return e.message;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingTop: spacing.xl },
  logo: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: colors.onPrimary, fontSize: 30, fontWeight: '800' },
  brand: { marginTop: spacing.sm, fontSize: font.body, fontWeight: '700', color: colors.link, letterSpacing: 0.5 },
  title: { marginTop: spacing.xl, fontSize: font.title, fontWeight: '700', color: colors.text },
  sub: { marginTop: spacing.sm, fontSize: font.body, color: colors.muted, marginBottom: spacing.lg },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: colors.border, borderRadius: radius, height: 56, backgroundColor: colors.bg },
  fieldErr: { borderColor: colors.error },
  cc: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, height: '100%' },
  ccText: { fontSize: font.body, color: colors.text, fontWeight: '600' },
  caret: { marginLeft: 4, color: colors.muted },
  divider: { width: 1, height: 28, backgroundColor: colors.border },
  input: { flex: 1, paddingHorizontal: spacing.md, fontSize: font.body, color: colors.text, height: '100%' },
  hint: { marginTop: spacing.sm, color: colors.error, fontSize: font.small },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' },
  sheet: { backgroundColor: colors.bg, padding: spacing.lg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '50%' },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14 },
  rowText: { fontSize: font.body, color: colors.text },
  rowCode: { fontSize: font.body, color: colors.muted },
});

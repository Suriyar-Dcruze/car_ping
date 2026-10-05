import React, { useState } from 'react';
import {
  FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { Backdrop } from '../components/Backdrop';
import { Glass } from '../components/Glass';
import { GlassSheet } from '../components/GlassSheet';
import { PressableScale, Reveal } from '../components/motion';
import { colors, font, gradient, spacing } from '../theme';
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
    <View style={s.root}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Reveal index={0}>
            <LinearGradient colors={gradient.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.logo}><Text style={s.logoText}>C</Text></LinearGradient>
            <Text style={s.brand}>Carping</Text>
          </Reveal>
          <Reveal index={1}>
            <Text style={s.title} accessibilityRole="header">Welcome to Carping</Text>
            <Text style={s.sub}>Enter your registered mobile number to continue.</Text>
          </Reveal>

          <Reveal index={2}><Glass radius={28} tone="strong" style={s.card}>
          <Glass radius={20} style={[s.field, (showInvalid || error) && s.fieldErr]}>
            <PressableScale
              style={s.cc}
              onPress={() => setPicker(true)}
              accessibilityRole="button"
              accessibilityLabel={`Country code ${country.code}, ${country.name}. Tap to change`}
            >
              <Text style={s.ccText}>{country.flag} {country.code}</Text>
              <Text style={s.caret}>▾</Text>
            </PressableScale>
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
          </Glass>
          {showInvalid && !error ? (
            <Text style={s.hint}>Enter a valid {country.digits}-digit mobile number.</Text>
          ) : null}

          {error ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}

          <View style={{ marginTop: spacing.lg }}>
            <Button title="Get OTP" onPress={submit} loading={loading} disabled={!valid} />
          </View>
          </Glass></Reveal>
        </ScrollView>
      </KeyboardAvoidingView>

      <GlassSheet visible={picker} onClose={() => setPicker(false)} maxHeight="70%">
        <Text style={s.sheetTitle}>Select country</Text>
        <FlatList
          data={COUNTRIES}
          style={{ maxHeight: 360 }}
          keyExtractor={(c) => c.code}
          renderItem={({ item }) => (
            <PressableScale
              style={s.row}
              scaleTo={0.98}
              onPress={() => { setCountry(item); setNational(sanitizeNational(national, item)); setPicker(false); }}
            >
              <Text style={s.rowText}>{item.flag}  {item.name}</Text>
              <Text style={s.rowCode}>{item.code}</Text>
            </PressableScale>
          )}
        />
      </GlassSheet>
    </SafeAreaView>
    </View>
  );
}

function friendly(e: ApiError) {
  if (e.status === 404) return 'This mobile number is not registered with Carping.';
  if (e.status === 400) return 'Invalid mobile number. Please enter a valid 10-digit mobile number.';
  return e.message;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingTop: spacing.xl, width: '100%', maxWidth: 480, alignSelf: 'center' },
  card: { padding: 18 },
  logo: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', shadowColor: '#0284C7', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  logoText: { color: colors.onPrimary, fontSize: 30, fontWeight: '800' },
  brand: { marginTop: spacing.sm, fontSize: font.body, fontWeight: '700', color: colors.link, letterSpacing: 0.5 },
  title: { marginTop: spacing.xl, fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: 0.3 },
  sub: { marginTop: spacing.sm, fontSize: font.body, color: colors.muted, marginBottom: spacing.lg },
  field: { flexDirection: 'row', alignItems: 'center', height: 56 },
  fieldErr: { shadowColor: colors.error, shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  cc: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, height: '100%' },
  ccText: { fontSize: font.body, color: colors.text, fontWeight: '600' },
  caret: { marginLeft: 4, color: colors.muted },
  divider: { width: 1, height: 28, backgroundColor: colors.border },
  input: { flex: 1, paddingHorizontal: spacing.md, fontSize: font.body, color: colors.text, height: '100%' },
  hint: { marginTop: spacing.sm, color: colors.error, fontSize: font.small },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: spacing.sm, paddingHorizontal: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 8 },
  rowText: { fontSize: font.body, color: colors.text },
  rowCode: { fontSize: font.body, color: colors.muted },
});

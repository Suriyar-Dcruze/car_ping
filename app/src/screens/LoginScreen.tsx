import React, { useState } from 'react';
import {
  FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ambient } from '../components/Ambient';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { PulseLogo, ScanStory, SpringUp, StepHeadline } from '../components/WelcomeMotion';
import { BrandName } from '../components/Logo';
import { GlassSheet } from '../components/GlassSheet';
import { PressableScale, Reveal } from '../components/motion';
import { colors, font, fonts, spacing } from '../theme';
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
  const [act, setAct] = useState<0 | 1 | 2 | null>(null); // which headline line the welcome story is acting out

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
    <StatusBar style="light" />
    <Ambient />
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
          <Reveal index={0} style={s.brandRow}>
            <PulseLogo size={40} />
            <BrandName size={22} />
          </Reveal>

          <View style={s.hero}>
            <ScanStory onAct={setAct} />
            <StepHeadline lines={['Scan.', 'Connect.', 'Move on.']} active={act} style={s.title} delay={450} />
            <Reveal index={6}>
              <Text style={s.sub}>Reach the owner of any vehicle in seconds, without sharing phone numbers. Enter your mobile number to get started.</Text>
            </Reveal>
          </View>

          <SpringUp delay={900}>
            <View style={[s.field, (showInvalid || error) && s.fieldErr]}>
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
                placeholderTextColor="rgba(13,14,17,0.42)"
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

            <View style={{ marginTop: spacing.md }}>
              <Button variant="light" title="Get OTP" onPress={submit} loading={loading} disabled={!valid} />
            </View>
          </SpringUp>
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
  if (e.status === 400) return 'Invalid mobile number. Please enter a valid 10-digit mobile number.';
  return e.message;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.dark, overflow: 'hidden' },
  content: { flexGrow: 1, padding: spacing.lg, paddingTop: spacing.md, width: '100%', maxWidth: 480, alignSelf: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hero: { flex: 1, justifyContent: 'flex-end', paddingTop: spacing.lg, paddingBottom: spacing.lg },
  // Scan. / Connect. / Move on. — the line being acted out above stays lit.
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 52, color: '#FFFFFF', letterSpacing: -1.2 },
  sub: { marginTop: spacing.md, fontSize: font.body + 1, lineHeight: 24, color: colors.onDark },
  field: { flexDirection: 'row', alignItems: 'center', height: 58, borderRadius: 29, backgroundColor: '#FFFFFF' },
  fieldErr: { borderWidth: 1.5, borderColor: colors.error },
  cc: { flexDirection: 'row', alignItems: 'center', paddingLeft: 22, paddingRight: spacing.md, height: '100%' },
  ccText: { fontSize: font.body, color: colors.ink, fontWeight: '500' },
  caret: { marginLeft: 4, color: 'rgba(13,14,17,0.45)' },
  divider: { width: 1, height: 26, backgroundColor: 'rgba(13,14,17,0.12)' },
  input: { flex: 1, paddingHorizontal: spacing.md, fontSize: font.body + 1, color: colors.ink, height: '100%' },
  hint: { marginTop: spacing.sm, marginLeft: spacing.md, color: '#FF8A8A', fontSize: font.small },
  sheetTitle: { fontSize: 20, fontWeight: '600', color: colors.text, marginBottom: spacing.sm, paddingHorizontal: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 8 },
  rowText: { fontSize: font.body, color: colors.text },
  rowCode: { fontSize: font.body, color: colors.muted },
});

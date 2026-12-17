import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ambient } from '../components/Ambient';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { PulseLogo, ScanStory, SpringUp, StepHeadline } from '../components/WelcomeMotion';
import { BrandName } from '../components/Logo';
import { Icon } from '../components/Icon';
import { Reveal } from '../components/motion';
import { colors, createStyles, font, fonts, spacing } from '../theme';
import { isValidEmail, normalizeEmail } from '../utils/email';
import { requestOtp } from '../api/auth';
import { ApiError } from '../api/client';
import { pendingOtpStorage } from '../auth/tokenStorage';
import type { AuthStackParams } from '../navigation';

export function LoginScreen({ navigation }: NativeStackScreenProps<AuthStackParams, 'Login'>) {
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [act, setAct] = useState<0 | 1 | 2 | null>(null); // which headline line the welcome story is acting out

  const valid = isValidEmail(email);
  const showInvalid = touched && !valid && email.trim().length > 0;

  const submit = async () => {
    setTouched(true);
    if (!valid) {
      setError('Please enter a valid email address.');
      return;
    }
    setError(null);
    setLoading(true);
    const address = normalizeEmail(email);
    try {
      const meta = await requestOtp(address);
      const now = Date.now();
      const expiresAt = new Date(meta.expiresAt).getTime();
      const resendAt = now + meta.resendIn * 1000;
      await pendingOtpStorage.set({ email: address, expiresAt, resendAt });
      navigation.navigate('VerifyOtp', { email: address, expiresAt, resendAt });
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
              <Text style={s.sub}>Reach the owner of any vehicle in seconds, without sharing phone numbers. Enter your email to get started.</Text>
            </Reveal>
          </View>

          <SpringUp delay={900}>
            <View style={[s.field, (showInvalid || error) && s.fieldErr]}>
              <View style={s.mailIcon}><Icon name="mail-outline" size={20} color="rgba(13,14,17,0.55)" /></View>
              <TextInput
                style={s.input}
                value={email}
                onChangeText={(t) => { setEmail(t.replace(/\s/g, '')); setError(null); }}
                onBlur={() => setTouched(true)}
                placeholder="Enter your email address"
                placeholderTextColor="rgba(13,14,17,0.42)"
                keyboardType="email-address"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={254}
                textContentType="emailAddress"
                autoComplete="email"
                editable={!loading}
                accessibilityLabel="Email address"
                returnKeyType="go"
                onSubmitEditing={submit}
              />
            </View>
            {showInvalid && !error ? (
              <Text style={s.hint}>Enter a valid email address, e.g. name@example.com.</Text>
            ) : null}

            {error ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}

            <View style={{ marginTop: spacing.md }}>
              <Button variant="light" title="Get code" onPress={submit} loading={loading} disabled={!valid} />
            </View>
          </SpringUp>
        </ScrollView>
      </KeyboardAvoidingView>

    </SafeAreaView>
    </View>
  );
}

function friendly(e: ApiError) {
  if (e.status === 400) return 'Please enter a valid email address.';
  if (e.status === 502) return "We couldn't send the code right now. Please try again.";
  return e.message;
}

const s = createStyles({
  root: { flex: 1, backgroundColor: colors.dark, overflow: 'hidden' },
  content: { flexGrow: 1, padding: spacing.lg, paddingTop: spacing.md, width: '100%', maxWidth: 480, alignSelf: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hero: { flex: 1, justifyContent: 'flex-end', paddingTop: spacing.lg, paddingBottom: spacing.lg },
  // Scan. / Connect. / Move on. — the line being acted out above stays lit.
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 52, color: '#FFFFFF', letterSpacing: -1.2 },
  sub: { marginTop: spacing.md, fontSize: font.body + 1, lineHeight: 24, color: colors.onDark },
  field: { flexDirection: 'row', alignItems: 'center', height: 58, borderRadius: 29, backgroundColor: '#FFFFFF' },
  fieldErr: { borderWidth: 1.5, borderColor: colors.error },
  mailIcon: { paddingLeft: 22, paddingRight: 2 },
  input: { flex: 1, paddingHorizontal: 12, fontSize: font.body + 1, color: colors.ink, height: '100%' },
  hint: { marginTop: spacing.sm, marginLeft: spacing.md, color: '#FF8A8A', fontSize: font.small },
});

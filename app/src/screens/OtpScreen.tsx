import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ambient } from '../components/Ambient';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { OtpInput } from '../components/OtpInput';
import { IconButton } from '../components/IconButton';
import { PressableScale, Reveal } from '../components/motion';
import { colors, createStyles, font, spacing } from '../theme';
import { maskEmail } from '../utils/email';
import { resendOtp, verifyOtp } from '../api/auth';
import { ApiError } from '../api/client';
import { pendingOtpStorage } from '../auth/tokenStorage';
import { useAuth } from '../auth/AuthContext';
import type { AuthStackParams } from '../navigation';

const OTP_LENGTH = 6;
const fmt = (secs: number) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

export function OtpScreen({ route, navigation }: NativeStackScreenProps<AuthStackParams, 'VerifyOtp'>) {
  const { email } = route.params;
  const { signIn } = useAuth();
  const [expiresAt, setExpiresAt] = useState(route.params.expiresAt);
  const [resendAt, setResendAt] = useState(route.params.resendAt);
  const [now, setNow] = useState(Date.now());
  const [otp, setOtp] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false); // too many attempts -> need a new OTP
  const [success, setSuccess] = useState(false);
  const busy = useRef(false);

  // Timers derive from absolute timestamps so they stay correct after backgrounding.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const expiresIn = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const expired = expiresIn === 0;
  const dead = expired || locked;

  const submit = useCallback(async () => {
    if (busy.current || otp.length !== OTP_LENGTH || dead) return;
    busy.current = true;
    setVerifying(true);
    setError(null);
    try {
      const { token, profileComplete } = await verifyOtp(email, otp);
      setSuccess(true);
      await new Promise((r) => setTimeout(r, 900));
      await signIn(token, { needsProfile: profileComplete === false }); // navigator switches to Create Account or Home
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 429) { setLocked(true); setError('Too many attempts. Please request a new OTP.'); }
        else if (e.message === 'Incorrect OTP') setError('Incorrect OTP. Please try again.');
        else if (e.message.startsWith('OTP has expired')) { setExpiresAt(0); setError('OTP has expired. Please request a new OTP.'); }
        else setError(e.message);
      } else setError('Something went wrong. Please try again.');
      setOtp('');
    } finally {
      busy.current = false;
      setVerifying(false);
    }
  }, [otp, dead, email, signIn]);

  const resend = async () => {
    if (busy.current || resendIn > 0) return;
    busy.current = true;
    setResending(true);
    setError(null);
    try {
      const meta = await resendOtp(email);
      const t = Date.now();
      const next = { email, expiresAt: new Date(meta.expiresAt).getTime(), resendAt: t + meta.resendIn * 1000 };
      setExpiresAt(next.expiresAt);
      setResendAt(next.resendAt);
      setNow(t);
      setLocked(false);
      setOtp('');
      await pendingOtpStorage.set(next);
    } catch (e) {
      if (e instanceof ApiError && e.data.retryAfter) setResendAt(Date.now() + e.data.retryAfter * 1000);
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      busy.current = false;
      setResending(false);
    }
  };

  const changeEmail = async () => {
    await pendingOtpStorage.clear();
    navigation.replace('Login');
  };

  return (
    <View style={s.root}>
    <StatusBar style="light" />
    <Ambient />
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}><View style={s.content}>
          <IconButton icon="chevron-back" tone="ghost" label="Change email" onPress={changeEmail} />

          <View style={s.hero}>
            <Reveal index={1}>
              <Text style={s.title} accessibilityRole="header">Check your email</Text>
              <Text style={s.sub}>Enter the 6-digit code sent to</Text>
              <View style={s.numRow}>
                <Text style={s.num} numberOfLines={1}>{maskEmail(email)}</Text>
                <PressableScale onPress={changeEmail} accessibilityRole="button" hitSlop={8}><Text style={s.link}>Change</Text></PressableScale>
              </View>
            </Reveal>
          </View>

          <Reveal index={2}>
            <OtpInput value={otp} onChange={(v) => { setOtp(v); setError(null); }} length={OTP_LENGTH} editable={!verifying && !dead && !success} hasError={!!error} />

            <Text style={[s.timer, expired && { color: '#FF8A8A' }]} accessibilityLiveRegion="polite">
              {expired ? 'OTP has expired. Please request a new OTP.' : `Code expires in ${fmt(expiresIn)}`}
            </Text>

            {error && !(expired && error.startsWith('OTP has expired')) ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}
            {success ? <View style={{ marginTop: spacing.md }}><Banner kind="success" text="Email verified successfully." /></View> : null}

            <View style={{ marginTop: spacing.lg }}>
              <Button variant="light" title="Verify code" onPress={submit} loading={verifying || success} disabled={otp.length !== OTP_LENGTH || dead} />
            </View>

            <View style={s.resendWrap}>
              <Text style={s.muted}>Didn't get it? Check your spam folder.</Text>
              {resendIn > 0 ? (
                <Text style={s.muted} accessibilityLiveRegion="polite">Resend code in {resendIn} seconds</Text>
              ) : (
                <PressableScale onPress={resend} disabled={resending || success} accessibilityRole="button" hitSlop={8}>
                  <Text style={[s.link, resending && { opacity: 0.5 }]}>{resending ? 'Sending…' : 'Resend code'}</Text>
                </PressableScale>
              )}
            </View>
          </Reveal>
        </View></ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  );
}

const s = createStyles({
  root: { flex: 1, backgroundColor: colors.dark },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 480, padding: spacing.lg, paddingTop: spacing.md },
  hero: { flex: 1, justifyContent: 'flex-end', paddingTop: 80, paddingBottom: spacing.xl },
  title: { fontSize: 50, lineHeight: 58, fontWeight: '300', color: '#FFFFFF', letterSpacing: -1 },
  sub: { marginTop: spacing.md, fontSize: font.body + 1, color: colors.onDark },
  numRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  num: { flexShrink: 1, fontSize: 20, fontWeight: '500', color: '#FFFFFF' },
  link: { color: '#FFFFFF', fontWeight: '600', fontSize: font.body, textDecorationLine: 'underline' },
  timer: { marginTop: spacing.md, color: colors.onDark, fontSize: font.small, textAlign: 'center' },
  resendWrap: { marginTop: spacing.lg, alignItems: 'center', gap: 6 },
  muted: { color: colors.onDark, fontSize: font.small },
});

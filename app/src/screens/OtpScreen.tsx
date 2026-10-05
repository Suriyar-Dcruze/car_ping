import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { OtpInput } from '../components/OtpInput';
import { Icon } from '../components/Icon';
import { Backdrop } from '../components/Backdrop';
import { Glass } from '../components/Glass';
import { PressableScale, Reveal } from '../components/motion';
import { colors, font, gradient, spacing } from '../theme';
import { maskMobile } from '../utils/phone';
import { resendOtp, verifyOtp } from '../api/auth';
import { ApiError } from '../api/client';
import { pendingOtpStorage } from '../auth/tokenStorage';
import { useAuth } from '../auth/AuthContext';
import type { AuthStackParams } from '../navigation';

const OTP_LENGTH = 6;
const fmt = (secs: number) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

export function OtpScreen({ route, navigation }: NativeStackScreenProps<AuthStackParams, 'VerifyOtp'>) {
  const { mobile } = route.params;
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
      const { token } = await verifyOtp(mobile, otp);
      setSuccess(true);
      await new Promise((r) => setTimeout(r, 900));
      await signIn(token); // navigator switches to Home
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
  }, [otp, dead, mobile, signIn]);

  const resend = async () => {
    if (busy.current || resendIn > 0) return;
    busy.current = true;
    setResending(true);
    setError(null);
    try {
      const meta = await resendOtp(mobile);
      const t = Date.now();
      const next = { mobile, expiresAt: new Date(meta.expiresAt).getTime(), resendAt: t + meta.resendIn * 1000 };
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

  const changeNumber = async () => {
    await pendingOtpStorage.clear();
    navigation.replace('Login');
  };

  return (
    <View style={s.root}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}><View style={s.content}>
          <PressableScale onPress={changeNumber} accessibilityRole="button" accessibilityLabel="Change mobile number" hitSlop={8} style={{ alignSelf: 'flex-start' }}>
            <Glass radius={22} style={s.back}><Icon name="chevron-back" size={24} color={colors.text} /></Glass>
          </PressableScale>
          <Reveal index={0}><LinearGradient colors={gradient.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.iconWrap}><Icon name="chatbubble-ellipses-outline" size={30} color={colors.onPrimary} /></LinearGradient></Reveal>
          <Reveal index={1}>
          <Text style={s.title} accessibilityRole="header">Verify OTP</Text>
          <Text style={s.sub}>Enter the OTP sent to</Text>
          <View style={s.numRow}>
            <Text style={s.num}>{maskMobile(mobile)}</Text>
            <PressableScale onPress={changeNumber} accessibilityRole="button" hitSlop={8}><Text style={s.link}>Change</Text></PressableScale>
          </View>
          </Reveal>

          <Reveal index={2}><Glass radius={28} tone="strong" style={s.card}>
          <View>
            <OtpInput value={otp} onChange={(v) => { setOtp(v); setError(null); }} length={OTP_LENGTH} editable={!verifying && !dead && !success} hasError={!!error} />
          </View>

          <Text style={[s.timer, expired && { color: colors.error }]} accessibilityLiveRegion="polite">
            {expired ? 'OTP has expired. Please request a new OTP.' : `OTP expires in ${fmt(expiresIn)}`}
          </Text>

          {error && !(expired && error.startsWith('OTP has expired')) ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}
          {success ? <View style={{ marginTop: spacing.md }}><Banner kind="success" text="Mobile number verified successfully." /></View> : null}

          <View style={{ marginTop: spacing.lg }}>
            <Button title="Verify OTP" onPress={submit} loading={verifying || success} disabled={otp.length !== OTP_LENGTH || dead} />
          </View>

          <View style={s.resendWrap}>
            <Text style={s.muted}>Didn't receive the OTP?</Text>
            {resendIn > 0 ? (
              <Text style={s.muted} accessibilityLiveRegion="polite">Resend OTP in {resendIn} seconds</Text>
            ) : (
              <PressableScale onPress={resend} disabled={resending || success} accessibilityRole="button" hitSlop={8}>
                <Text style={[s.link, resending && { opacity: 0.5 }]}>{resending ? 'Sending…' : 'Resend OTP'}</Text>
              </PressableScale>
            )}
          </View>
          </Glass></Reveal>
        </View></ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { width: '100%', maxWidth: 420, padding: spacing.lg, paddingTop: spacing.md },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 18, marginTop: spacing.lg },
  iconWrap: { marginTop: spacing.md, width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', shadowColor: '#0284C7', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  title: { marginTop: spacing.lg, fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: 0.3 },
  sub: { marginTop: spacing.sm, fontSize: font.body, color: colors.muted },
  numRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  num: { fontSize: 18, fontWeight: '600', color: colors.text },
  link: { color: colors.link, fontWeight: '600', fontSize: font.body },
  timer: { marginTop: spacing.md, color: colors.muted, fontSize: font.small, textAlign: 'center' },
  resendWrap: { marginTop: spacing.lg, alignItems: 'center', gap: 6 },
  muted: { color: colors.muted, fontSize: font.small },
});

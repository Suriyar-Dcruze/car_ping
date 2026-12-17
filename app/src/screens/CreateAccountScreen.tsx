import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ambient } from '../components/Ambient';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { PulseLogo, SpringUp } from '../components/WelcomeMotion';
import { PressableScale, Reveal } from '../components/motion';
import { colors, createStyles, font, fonts, spacing } from '../theme';
import { getProfile, updateProfile } from '../api/home';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../auth/AuthContext';
import { maskEmail } from '../utils/email';

const NAME = /^\p{L}[\p{L}\p{M} .'-]*$/u;

/**
 * Last step of sign-up: shown right after OTP for a number that has no account name yet.
 * The user can't reach Home until they've told us their name (the rest of the profile can be filled in later).
 */
export function CreateAccountScreen() {
  const { completeProfile, signOut } = useAuth();
  const profile = useAsync(getProfile);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = name.trim().replace(/\s+/g, ' ');
  const valid = trimmed.length >= 2 && trimmed.length <= 50 && NAME.test(trimmed);

  const submit = async () => {
    if (!valid) { setError('Please enter your name using letters only.'); return; }
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ name: trimmed });
      completeProfile(); // navigator switches to Home
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
      setSaving(false);
    }
  };

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <Ambient />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            <Reveal index={0} style={s.top}>
              <PulseLogo size={40} />
              <PressableScale onPress={() => void signOut()} accessibilityRole="button" accessibilityLabel="Use a different email" hitSlop={8}>
                <Text style={s.switch}>Use a different email</Text>
              </PressableScale>
            </Reveal>

            <View style={s.hero}>
              <Reveal index={1}>
                <View style={s.verified}>
                  <Icon name="checkmark-circle" size={16} color={colors.accent} />
                  <Text style={s.verifiedText}>{profile.data?.email ? `${maskEmail(profile.data.email)} verified` : 'Email verified'}</Text>
                </View>
              </Reveal>
              <Reveal index={2}>
                <Text style={s.title} accessibilityRole="header">{'Create your\naccount'}</Text>
                <Text style={s.sub}>What should we call you? This is the name on your Carping account.</Text>
              </Reveal>
            </View>

            <SpringUp delay={350}>
              <View style={[s.field, !!error && s.fieldErr]}>
                <Icon name="person-outline" size={20} color="rgba(13,14,17,0.45)" />
                <TextInput
                  style={s.input}
                  value={name}
                  onChangeText={(t) => { setName(t.slice(0, 50)); setError(null); }}
                  placeholder="Your full name"
                  placeholderTextColor="rgba(13,14,17,0.42)"
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  autoFocus
                  returnKeyType="done"
                  editable={!saving}
                  onSubmitEditing={submit}
                  accessibilityLabel="Your full name"
                />
              </View>
              {error ? <View style={{ marginTop: spacing.md }}><Banner kind="error" text={error} /></View> : null}
              <View style={{ marginTop: spacing.md }}>
                <Button variant="light" title="Create account" onPress={submit} loading={saving} disabled={!valid} />
              </View>
              <Text style={s.fine}>You can add your address and photo later in your profile.</Text>
            </SpringUp>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = createStyles({
  root: { flex: 1, backgroundColor: colors.dark },
  content: { flexGrow: 1, padding: spacing.lg, paddingTop: spacing.md, width: '100%', maxWidth: 480, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switch: { color: colors.onDark, fontSize: font.small, fontWeight: '500', textDecorationLine: 'underline' },
  hero: { flex: 1, justifyContent: 'flex-end', paddingTop: 80, paddingBottom: spacing.xl },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(212,180,131,0.14)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(212,180,131,0.4)', marginBottom: spacing.md },
  verifiedText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  title: { fontFamily: fonts.display, fontSize: 40, lineHeight: 48, color: '#FFFFFF', letterSpacing: -1.2 },
  sub: { marginTop: spacing.md, fontSize: font.body + 1, lineHeight: 24, color: colors.onDark },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 58, borderRadius: 29, backgroundColor: '#FFFFFF', paddingLeft: 20 },
  fieldErr: { borderWidth: 1.5, borderColor: colors.error },
  input: { flex: 1, paddingRight: spacing.md, fontSize: font.body + 1, color: colors.ink, height: '100%' },
  fine: { marginTop: spacing.md, textAlign: 'center', color: colors.onDark, fontSize: 13 },
});

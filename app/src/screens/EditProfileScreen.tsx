import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { PhotoSourceSheet } from '../components/PhotoSourceSheet';
import { Icon } from '../components/Icon';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { Backdrop } from '../components/Backdrop';
import { Glass } from '../components/Glass';
import { PressableScale } from '../components/motion';
import { FormField } from '../components/FormField';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { colors, spacing } from '../theme';
import { getProfile, removeAvatar, updateProfile, uploadAvatar } from '../api/home';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';

type Form = { name: string; pincode: string; state: string; city: string; address: string };
type Errors = Partial<Record<keyof Form, string>>;
const EMPTY: Form = { name: '', pincode: '', state: '', city: '', address: '' };

function validate(f: Form): Errors {
  const e: Errors = {};
  if (!f.name.trim()) e.name = 'Name is required';
  else if (!/^\p{L}[\p{L}\p{M} .'-]*$/u.test(f.name.trim())) e.name = 'Enter a valid name';
  if (!/^[1-9]\d{5}$/.test(f.pincode)) e.pincode = 'Enter a valid 6-digit pincode';
  if (!f.state.trim()) e.state = 'Required';
  if (!f.city.trim()) e.city = 'Required';
  if (!f.address.trim()) e.address = 'Address is required';
  return e;
}

export function EditProfileScreen() {
  const nav = useNavigation();
  const profile = useAsync(getProfile);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => { if (profile.data) setAvatarUrl(profile.data.avatarUrl); }, [profile.data]);

  const permissionDenied = (what: string) => {
    setPhotoError(`Permission to access the ${what} was denied.`);
    if (Platform.OS !== 'web') {
      Alert.alert('Permission needed', `Please allow access to your ${what} in Settings.`, [
        { text: 'Cancel', style: 'cancel' }, { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]);
    }
  };

  const pick = async (source: 'camera' | 'library') => {
    setPhotoError(null);
    try {
      if (source === 'camera') {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) return permissionDenied('camera');
      } else if (Platform.OS !== 'web') {
        const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!p.granted) return permissionDenied('photo library');
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
      const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled || !r.assets?.[0]) return;
      setPhotoBusy(true);
      const { avatarUrl: url } = await uploadAvatar(r.assets[0].uri);
      setAvatarUrl(url);
    } catch (e) {
      setPhotoError(e instanceof ApiError ? e.message : 'Could not use that photo. Please try again.');
    } finally { setPhotoBusy(false); }
  };

  const remove = async () => {
    setPhotoError(null);
    setPhotoBusy(true);
    try { await removeAvatar(); setAvatarUrl(null); }
    catch (e) { setPhotoError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'); }
    finally { setPhotoBusy(false); }
  };

  useEffect(() => {
    const p = profile.data;
    if (p) setForm({ name: p.name ?? '', pincode: p.pincode ?? '', state: p.state ?? '', city: p.city ?? '', address: p.address ?? '' });
  }, [profile.data]);

  const set = (k: keyof Form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: k === 'pincode' ? v.replace(/\D/g, '').slice(0, 6) : v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setFormError(null);
  };

  const submit = async () => {
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    setFormError(null);
    try {
      await updateProfile({ name: form.name, pincode: form.pincode, state: form.state, city: form.city, address: form.address });
      setSaved(true);
      setTimeout(() => nav.goBack(), 700);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally { setSaving(false); }
  };

  const mobile = profile.data?.mobile ?? '';
  const national = mobile.replace(/^\+91/, '');

  return (
    <View style={s.root}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
      <View style={s.header}>
        <PressableScale onPress={() => nav.goBack()} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}>
          <Glass radius={22} style={s.back}><Icon name="chevron-back" size={24} color={colors.text} /></Glass>
        </PressableScale>
        <Text style={s.title} accessibilityRole="header">Edit Profile</Text>
        <View style={s.back} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={s.content}>
            <View style={s.avatarWrap}>
              <Pressable onPress={() => setSheet(true)} disabled={photoBusy} accessibilityRole="button" accessibilityLabel="Change profile photo">
                <ProfileAvatar name={form.name || profile.data?.name} imageUrl={avatarUrl} size={130} />
                {photoBusy ? <View style={s.busy}><ActivityIndicator color="#fff" /></View> : null}
                <Glass radius={20} tone="strong" style={s.camBadge}><Icon name="camera" size={20} color={colors.link} /></Glass>
              </Pressable>
            </View>
            {photoError ? <View style={{ marginBottom: spacing.md, marginTop: -spacing.md }}><Banner kind="error" text={photoError} /></View> : null}

            {profile.loading ? (
              <View style={{ gap: 18 }}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={56} radius={28} />)}</View>
            ) : profile.error ? (
              <ErrorState error={profile.error} onRetry={profile.retry} />
            ) : (
              <>
                <FormField label="Name" required value={form.name} onChangeText={set('name')} error={errors.name} autoCapitalize="words" maxLength={50} />
                <FormField label="Mobile Number" prefix="+91" value={national} readOnlyField />
                <FormField label="Pincode" required value={form.pincode} onChangeText={set('pincode')} error={errors.pincode} keyboardType="number-pad" inputMode="numeric" maxLength={6} />
                <View style={s.two}>
                  <View style={{ flex: 1 }}><FormField label="State" required value={form.state} onChangeText={set('state')} error={errors.state} autoCapitalize="words" maxLength={60} /></View>
                  <View style={{ flex: 1 }}><FormField label="City" required value={form.city} onChangeText={set('city')} error={errors.city} autoCapitalize="words" maxLength={60} /></View>
                </View>
                <FormField label="Address" required multiline value={form.address} onChangeText={set('address')} error={errors.address} maxLength={250} />

                {formError ? <View style={{ marginBottom: spacing.md }}><Banner kind="error" text={formError} /></View> : null}
                {saved ? <View style={{ marginBottom: spacing.md }}><Banner kind="success" text="Profile updated successfully." /></View> : null}
                <View style={{ marginTop: spacing.sm }}>
                  <Button title="Update Profile" onPress={submit} loading={saving} disabled={saved} />
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <PhotoSourceSheet visible={sheet} onClose={() => setSheet(false)} onCamera={() => pick('camera')} onLibrary={() => pick('library')} onRemove={avatarUrl ? remove : undefined} />
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, height: 60 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { width: '100%', maxWidth: 560, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 48 },
  avatarWrap: { alignSelf: 'center', marginBottom: spacing.xl },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 65, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  camBadge: { position: 'absolute', right: 2, bottom: 2, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  two: { flexDirection: 'row', gap: 16 },
});

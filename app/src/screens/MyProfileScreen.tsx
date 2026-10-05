import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Icon, IconName } from '../components/Icon';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { GlowBackground } from '../components/GlowBackground';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { colors, spacing } from '../theme';
import { getProfile } from '../api/home';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../auth/AuthContext';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

function MenuRow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={label}>
      <View style={s.rowIcon}><Icon name={icon} size={28} color={colors.primary} /></View>
      <Text style={s.rowLabel}>{label}</Text>
      <Icon name="chevron-forward" size={22} color={colors.primary} />
    </Pressable>
  );
}

export function MyProfileScreen() {
  const nav = useNavigation<Nav>();
  const { signOut } = useAuth();
  const profile = useAsync(getProfile);
  const name = profile.data?.name;

  // Refresh after returning from Edit Profile
  const first = React.useRef(true);
  useFocusEffect(React.useCallback(() => {
    if (first.current) { first.current = false; return; }
    void profile.retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  const logout = () => {
    if (Platform.OS === 'web') { if (globalThis.confirm?.('Log out of Carping?')) void signOut(); return; }
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  const refer = () => Share.share({ message: 'Join me on Carping – reach vehicle owners instantly and stay safe on the road.' }).catch(() => {});

  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      <GlowBackground />
      <View style={s.header}>
        <Pressable onPress={() => nav.goBack()} style={s.back} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}>
          <Icon name="chevron-back" size={28} color={colors.text} />
        </Pressable>
        <Text style={s.title} accessibilityRole="header">My Profile</Text>
        <View style={s.back} />
      </View>

      <ScrollView contentContainerStyle={s.content}>
        <View style={s.me}>
          {profile.loading ? (
            <>
              <Skeleton width={88} height={88} radius={44} />
              <Skeleton width={150} height={24} style={{ marginLeft: 16 }} />
            </>
          ) : (
            <>
              <ProfileAvatar name={name} imageUrl={profile.data?.avatarUrl} size={88} />
              <Text style={s.hi} numberOfLines={1}>Hi, {name ?? 'there'}</Text>
              <Pressable onPress={() => nav.navigate('EditProfile')} style={s.edit} accessibilityRole="button" accessibilityLabel="Edit name" hitSlop={8}>
                <Icon name="pencil" size={22} color={colors.primary} />
              </Pressable>
            </>
          )}
        </View>
        {profile.error ? <ErrorState error={profile.error} onRetry={profile.retry} compact /> : null}

        <View style={s.divider} />
        <Text style={s.section} accessibilityRole="header">Account</Text>

        <MenuRow icon="person-add-outline" label="Refer a Friend" onPress={refer} />
        <MenuRow icon="download-outline" label="Invoices" onPress={() => nav.navigate('Invoices')} />
        <MenuRow icon="chatbox-outline" label="Rate Us & Feedback" onPress={() => nav.navigate('Feedback')} />
        <MenuRow icon="settings-outline" label="Settings" onPress={() => nav.navigate('Settings')} />
        <MenuRow icon="help-circle-outline" label="Help & Support" onPress={() => nav.navigate('Help')} />
        <MenuRow icon="log-out-outline" label="Logout" onPress={logout} />
      </ScrollView>

      <Pressable style={s.fab} onPress={() => nav.navigate('Help')} accessibilityRole="button" accessibilityLabel="Chat with support">
        <Icon name="chatbubbles-outline" size={32} color={colors.text} />
      </Pressable>

    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, height: 56 },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '500', color: colors.text },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 120, width: '100%', maxWidth: 560, alignSelf: 'center' },
  me: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg },
  hi: { flex: 1, marginLeft: spacing.md, fontSize: 26, fontWeight: '600', color: colors.text },
  edit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: '#EEF0F2', marginTop: spacing.lg },
  section: { fontSize: 26, fontWeight: '600', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 72, borderBottomWidth: 1, borderBottomColor: '#EEF0F2' },
  rowIcon: { width: 56, alignItems: 'flex-start' },
  rowLabel: { flex: 1, fontSize: 19, color: colors.text, letterSpacing: 0.3 },
  fab: {
    position: 'absolute', right: 20, bottom: 32, width: 74, height: 74, borderRadius: 37, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
});

import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Icon, IconName } from '../components/Icon';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { Backdrop } from '../components/Backdrop';
import { Glass } from '../components/Glass';
import { PressableScale, Reveal } from '../components/motion';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradient, spacing } from '../theme';
import { getProfile } from '../api/home';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../auth/AuthContext';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

function MenuRow({ icon, label, onPress, index, danger }: { icon: IconName; label: string; onPress: () => void; index: number; danger?: boolean }) {
  return (
    <Reveal index={index + 2}>
      <PressableScale onPress={onPress} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={label}>
        <Glass radius={22} style={s.row}>
          <View style={[s.rowIcon, danger && { backgroundColor: 'rgba(254,202,202,0.8)' }]}><Icon name={icon} size={22} color={danger ? colors.error : colors.link} /></View>
          <Text style={[s.rowLabel, danger && { color: colors.error }]}>{label}</Text>
          <Icon name="chevron-forward" size={20} color={danger ? colors.error : colors.inactive} />
        </Glass>
      </PressableScale>
    </Reveal>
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
    <View style={s.root}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
      <View style={s.header}>
        <PressableScale onPress={() => nav.goBack()} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}>
          <Glass radius={22} style={s.back}><Icon name="chevron-back" size={24} color={colors.text} /></Glass>
        </PressableScale>
        <Text style={s.title} accessibilityRole="header">My Profile</Text>
        <View style={s.back} />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Reveal index={0}><Glass radius={30} tone="strong" style={s.me}>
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
        </Glass></Reveal>
        {profile.error ? <ErrorState error={profile.error} onRetry={profile.retry} compact /> : null}

        <Text style={s.section} accessibilityRole="header">Account</Text>

        <View style={{ gap: 12 }}>
          <MenuRow index={0} icon="person-add-outline" label="Refer a Friend" onPress={refer} />
          <MenuRow index={1} icon="download-outline" label="Invoices" onPress={() => nav.navigate('Invoices')} />
          <MenuRow index={2} icon="chatbox-outline" label="Rate Us & Feedback" onPress={() => nav.navigate('Feedback')} />
          <MenuRow index={3} icon="settings-outline" label="Settings" onPress={() => nav.navigate('Settings')} />
          <MenuRow index={4} icon="help-circle-outline" label="Help & Support" onPress={() => nav.navigate('Help')} />
          <MenuRow index={5} icon="log-out-outline" label="Logout" onPress={logout} danger />
        </View>
      </ScrollView>

      <PressableScale style={s.fab} onPress={() => nav.navigate('Help')} accessibilityRole="button" accessibilityLabel="Chat with support">
        <LinearGradient colors={gradient.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.fabFill}>
          <Icon name="chatbubbles-outline" size={28} color={colors.text} />
        </LinearGradient>
      </PressableScale>

    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, height: 60 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 130, width: '100%', maxWidth: 560, alignSelf: 'center' },
  me: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, padding: 18 },
  hi: { flex: 1, marginLeft: spacing.md, fontSize: 24, fontWeight: '800', color: colors.text },
  edit: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center' },
  section: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: spacing.lg, marginBottom: 12, marginLeft: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 16 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(224,242,254,0.9)', alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: 17, fontWeight: '500', color: colors.text },
  fab: { position: 'absolute', right: 20, bottom: 32, width: 64, height: 64, borderRadius: 32, shadowColor: '#0284C7', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  fabFill: { flex: 1, borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' },
});

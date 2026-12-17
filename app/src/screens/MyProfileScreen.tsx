import React from 'react';
import { Alert, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Constants from 'expo-constants';
import { Icon, IconName } from '../components/Icon';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { PersonAvatar } from '../components/PersonAvatar';
import { Backdrop } from '../components/Backdrop';
import { PressableScale, Reveal } from '../components/motion';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { Segmented } from '../components/Segmented';
import { fonts, makeStyles, spacing, ThemeMode, useTheme, useThemeMode } from '../theme';
import { getCallLimit, getETagsByVehicle, getProfile } from '../api/home';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../auth/AuthContext';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;


type Row = { icon: IconName; label: string; onPress: () => void; value?: string; tone?: 'call' | 'danger' };

/** One grouped card of rows split by hairlines (iOS-settings style). */
function Group({ rows, index }: { rows: Row[]; index: number }) {
  const { colors } = useTheme();
  const s = useS();
  return (
    <Reveal index={index}>
      <View style={s.group}>
        {rows.map((r, i) => {
          const danger = r.tone === 'danger';
          const tint = danger ? colors.error : r.tone === 'call' ? colors.accent : colors.text;
          return (
            <PressableScale key={r.label} onPress={r.onPress} scaleTo={0.98} accessibilityRole="button"
              accessibilityLabel={r.value ? `${r.label}, ${r.value}` : r.label} style={[s.row, i > 0 && s.rowLine]}>
              <View style={[s.rowIcon, danger && { backgroundColor: colors.errorBg, borderColor: colors.errorLine }]}>
                <Icon name={r.icon} size={17} color={tint} />
              </View>
              <Text style={[s.rowLabel, danger && { color: colors.error }]}>{r.label}</Text>
              {r.value ? <Text style={s.rowValue}>{r.value}</Text> : null}
              <Icon name="chevron-forward" size={16} color={danger ? colors.error : colors.text} />
            </PressableScale>
          );
        })}
      </View>
    </Reveal>
  );
}

/**
 * My Profile: a profile card (photo, name, email, city, edit, and Vehicles / Active eTags / Calls left),
 * then "Garage & allowance", Appearance, Account and the app version.
 */
export function MyProfileScreen() {
  const nav = useNavigation<Nav>();
  const { colors } = useTheme();
  const s = useS();
  const { mode, setMode } = useThemeMode();
  const { signOut } = useAuth();
  const profile = useAsync(getProfile);
  const garage = useAsync(getETagsByVehicle);
  const limit = useAsync(getCallLimit);
  const p = profile.data;

  // Refresh after coming back from Edit Profile, a vehicle screen or a call.
  const first = React.useRef(true);
  useFocusEffect(React.useCallback(() => {
    if (first.current) { first.current = false; return; }
    void profile.retry(); void garage.retry(); void limit.retry();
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

  const vehicles = garage.data?.length;
  const active = garage.data?.flatMap((v) => v.etags).filter((t) => t.status === 'active').length;
  const left = limit.data ? Math.max(limit.data.limit - limit.data.used, 0) : undefined;
  const place = [p?.city, p?.state].filter(Boolean).join(', ');
  const version = Constants.expoConfig?.version ?? '1.0';
  const stat = (label: string, value: number | undefined) => (
    <View style={s.stat} accessible accessibilityLabel={`${label}: ${value ?? 'loading'}`}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={s.statValue}>{value ?? '–'}</Text>
    </View>
  );

  return (
    <View style={s.root}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <View style={s.header}>
          <PressableScale onPress={() => nav.goBack()} scaleTo={0.9} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go back" style={s.back}>
            <Icon name="arrow-back" size={18} color={colors.text} />
          </PressableScale>
          <Text style={s.title} accessibilityRole="header">My Profile</Text>
        </View>

        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <Reveal index={0}>
            <View style={s.card}>
              <View style={s.me}>
                {profile.loading && !p ? <Skeleton width={72} height={72} radius={36} /> : (
                  <View style={s.avatarRing}>
                    {/* Your photo, or an illustrated person (always the same one for you) until you add one. */}
                    {p?.avatarUrl ? <ProfileAvatar name={p.name} imageUrl={p.avatarUrl} size={68} /> : <PersonAvatar seed={`me-${p?.id ?? ''}`} size={68} />}
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  {profile.loading && !p ? <Skeleton width={140} height={22} /> : (
                    <>
                      <Text style={s.name} numberOfLines={1}>{p?.name ?? 'Your name'}</Text>
                      <Text style={s.mobile} numberOfLines={1}>{p?.email ?? ''}</Text>
                      {place ? (
                        <View style={s.placeRow}>
                          <Icon name="location-outline" size={13} color={colors.muted} />
                          <Text style={s.place} numberOfLines={1}>{place}</Text>
                        </View>
                      ) : null}
                    </>
                  )}
                </View>
                <PressableScale onPress={() => nav.navigate('EditProfile')} scaleTo={0.9} hitSlop={6} accessibilityRole="button"
                  accessibilityLabel="Edit profile" style={s.edit}>
                  <Icon name="pencil" size={15} color={colors.text} />
                </PressableScale>
              </View>
              <View style={s.stats}>
                {stat('Vehicles', vehicles)}
                {stat('Active eTags', active)}
                {stat('Calls left', left)}
              </View>
            </View>
          </Reveal>
          {profile.error ? <ErrorState error={profile.error} onRetry={profile.retry} compact /> : null}

          <Text style={s.section} accessibilityRole="header">Garage & allowance</Text>
          <Group index={1} rows={[
            { icon: 'car-outline', label: 'My Vehicles', onPress: () => nav.navigate('MyVehicles') },
            { icon: 'qr-code-outline', label: 'View eTag', onPress: () => nav.navigate('ViewETag') },
            { icon: 'call-outline', label: 'Call Limit', tone: 'call', value: limit.data ? `${limit.data.used} / ${limit.data.limit}` : undefined, onPress: () => nav.navigate('CallLimit') },
          ]} />

          <Text style={s.section} accessibilityRole="header">Appearance</Text>
          <Reveal index={2}>
            <Segmented<ThemeMode>
              options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
              value={mode}
              onChange={setMode}
            />
          </Reveal>

          <Text style={[s.section, { marginTop: 0 }]} accessibilityRole="header">Account</Text>
          <Group index={3} rows={[
            { icon: 'share-social-outline', label: 'Refer a Friend', onPress: refer },
            { icon: 'receipt-outline', label: 'Invoices', onPress: () => nav.navigate('Invoices') },
            { icon: 'star-outline', label: 'Rate Us & Feedback', onPress: () => nav.navigate('Feedback') },
            { icon: 'settings-outline', label: 'Settings', onPress: () => nav.navigate('Settings') },
            { icon: 'help-circle-outline', label: 'Help & Support', onPress: () => nav.navigate('Help') },
            { icon: 'log-out-outline', label: 'Logout', onPress: logout, tone: 'danger' },
          ]} />

          <Text style={s.version}>Carping v{version.replace(/\.0$/, '')}</Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: spacing.sm, paddingBottom: 14 },
  back: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.6 },
  content: { paddingHorizontal: 20, paddingBottom: 60, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { padding: 16, borderRadius: 20, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border },
  me: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarRing: {
    width: 76, height: 76, borderRadius: 38, padding: 4, backgroundColor: colors.tile,
    shadowColor: '#0B1730', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
  name: { fontSize: 22, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  mobile: { fontSize: 13, color: colors.muted, marginTop: 3 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  place: { fontSize: 12.5, color: colors.muted, flexShrink: 1 },
  edit: {
    alignSelf: 'flex-start', width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tile,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
  },
  stats: { flexDirection: 'row', gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  stat: { flex: 1, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.tile },
  statLabel: { fontSize: 12, color: colors.muted },
  statValue: { fontFamily: fonts.monoBold, fontSize: 18, color: colors.text, marginTop: 4 },
  section: { fontSize: 13, fontWeight: '500', color: colors.muted, marginTop: 20, marginBottom: 8, marginLeft: 2 },
  group: { borderRadius: 18, overflow: 'hidden', backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowIcon: {
    width: 32, height: 32, borderRadius: 9, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  rowValue: { fontFamily: fonts.mono, fontSize: 12.5, color: colors.text },
  version: { fontFamily: fonts.mono, fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 22 },
}));

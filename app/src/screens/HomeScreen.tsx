import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Backdrop } from '../components/Backdrop';
import { PressableScale, Reveal } from '../components/motion';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { NotificationButton } from '../components/NotificationButton';
import { VehicleSearchBar } from '../components/VehicleSearchBar';
import { PromoCarousel } from '../components/PromoCarousel';
import { QuickActionCard } from '../components/QuickActionCard';
import { Skeleton } from '../components/LoadingState';
import { ErrorState, errorText } from '../components/ErrorState';
import { colors, spacing } from '../theme';
import { getBanners, getCallLimit, getProfile, searchVehicle } from '../api/home';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { isValidVehicleNumber } from '../utils/vehicle';
import type { AppStackParams } from '../navigation';

const PAD = spacing.lg;

export function HomeScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const profile = useAsync(getProfile);
  const firstFocus = React.useRef(true);
  useFocusEffect(React.useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    void profile.retry(); // pick up name/photo changes made on the profile screens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  const banners = useAsync(getBanners);
  const calls = useAsync(getCallLimit);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const search = async () => {
    if (searching) return;
    if (!isValidVehicleNumber(query)) {
      setSearchError('Please enter a valid vehicle number, e.g. TN01AB1234.');
      return;
    }
    setSearchError(null);
    setSearching(true);
    try {
      const vehicle = await searchVehicle(query);
      nav.navigate('VehicleSheet', { vehicle });
    } catch (e) {
      setSearchError(e instanceof ApiError ? errorText(e) : 'Something went wrong. Please try again.');
    } finally {
      setSearching(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([profile.retry(), banners.retry(), calls.retry()]);
    setRefreshing(false);
  };

  const badge = calls.data ? `${calls.data.used}/${calls.data.limit}` : calls.error ? '–/–' : undefined;
  const Card = QuickActionCard;

  return (
    <View style={s.root}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.link} />}
      >
        <Reveal index={0} style={s.header}>
          {profile.loading ? <Skeleton width={60} height={60} radius={30} /> : <PressableScale onPress={() => nav.navigate('MyProfile')} accessibilityRole="button" accessibilityLabel="Open my profile"><ProfileAvatar name={profile.data?.name} imageUrl={profile.data?.avatarUrl} /></PressableScale>}
          <View style={{ flex: 1 }}>
            <Text style={s.hello}>Welcome back</Text>
            <Text style={s.name} numberOfLines={1}>{profile.data?.name ?? ' '}</Text>
          </View>
          <NotificationButton onPress={() => nav.navigate('Notifications')} />
        </Reveal>
        {profile.error ? <ErrorState error={profile.error} onRetry={profile.retry} compact /> : null}

        <Reveal index={1}>
          <Text style={s.heading} accessibilityRole="header">Search for Any Car Owner</Text>
          <VehicleSearchBar value={query} onChange={(v) => { setQuery(v); setSearchError(null); }} onSubmit={search} loading={searching} hasError={!!searchError} />
          {searchError ? <Text style={s.searchErr} accessibilityRole="alert">{searchError}</Text> : null}
        </Reveal>

        <Reveal index={2} style={s.section}>
          <PromoCarousel banners={banners.data} loading={banners.loading} error={banners.error} onRetry={banners.retry} padding={PAD} />
        </Reveal>

        <View style={s.grid}>
          <View style={s.row}>
            <Card index={3} label="Activate QR" icon="scan-outline" onPress={() => nav.navigate('ActivateQR')} />
            <Card index={4} label="Add Vehicle" icon="add" onPress={() => nav.navigate('AddVehicle')} />
            <Card index={5} label="My Vehicle" icon="car-outline" onPress={() => nav.navigate('MyVehicles')} />
          </View>
          <View style={s.row}>
            <Card index={6} label="Demo" icon="play-circle-outline" onPress={() => nav.navigate('Demo')} />
            <Card index={7} label="Call Limit" icon="call-outline" badge={badge} badgeLoading={calls.loading} onPress={() => nav.navigate('CallLimit')} />
            <Card index={8} label="View eTag" icon="qr-code-outline" onPress={() => nav.navigate('ViewETag')} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: PAD, paddingTop: spacing.sm, paddingBottom: 130 }, // clears the floating tab bar
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: spacing.lg },
  hello: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  name: { fontSize: 22, fontWeight: '800', color: colors.text },
  heading: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: spacing.md, letterSpacing: 0.2 },
  searchErr: { marginTop: spacing.sm, marginLeft: spacing.sm, color: colors.error, fontSize: 14 },
  section: { marginTop: spacing.lg },
  grid: { marginTop: spacing.lg, gap: 14 },
  row: { flexDirection: 'row', gap: 14 },
});

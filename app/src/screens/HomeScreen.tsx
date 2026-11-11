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
import { Glass } from '../components/Glass';
import { Icon, IconName } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { StatTile } from '../components/StatTile';
import { RecentVehicles } from '../components/RecentVehicles';
import { Skeleton } from '../components/LoadingState';
import { ErrorState, errorText } from '../components/ErrorState';
import { colors, fonts, gradient, pastel, spacing } from '../theme';
import { LinearGradient } from 'expo-linear-gradient';
import { getCallLimit, getETagsByVehicle, getProfile, searchVehicle } from '../api/home';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { isValidVehicleNumber } from '../utils/vehicle';
import type { AppStackParams } from '../navigation';

const PAD = spacing.lg;


/** Tinted tile: a white icon disc centred above its label. Three sit side by side, all the same size. */
function ActionTile({ label, icon, tint, onPress }: { label: string; icon: IconName; tint: string; onPress: () => void }) {
  return (
    <PressableScale wrapStyle={{ flex: 1 }} style={{ flex: 1 }} onPress={onPress} scaleTo={0.96} accessibilityRole="button" accessibilityLabel={label}>
      <View style={[s.tileCard, { backgroundColor: tint }]}>
        <View style={s.tileIcon}><Icon name={icon} size={26} color={colors.ink} /></View>
        <Text style={s.tileLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{label}</Text>
      </View>
    </PressableScale>
  );
}

export function HomeScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const profile = useAsync(getProfile);
  const firstFocus = React.useRef(true);
  useFocusEffect(React.useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    void profile.retry(); // pick up name/photo changes made on the profile screens
    void recent.retry(); // and vehicles / eTags added or activated since
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  const calls = useAsync(getCallLimit);
  const recent = useAsync(getETagsByVehicle);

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
    await Promise.all([profile.retry(), recent.retry(), calls.retry()]);
    setRefreshing(false);
  };

  const cl = calls.data;
  const stat = (n: number | undefined) => (cl ? String(n) : '–');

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
        <Reveal index={0}>
          <View style={s.header}>
            {profile.loading ? <Skeleton width={56} height={56} radius={28} /> : <PressableScale onPress={() => nav.navigate('MyProfile')} accessibilityRole="button" accessibilityLabel="Open my profile"><ProfileAvatar name={profile.data?.name} imageUrl={profile.data?.avatarUrl} size={56} /></PressableScale>}
            <View style={{ flex: 1 }} />
            <NotificationButton onPress={() => nav.navigate('Notifications')} />
          </View>
        </Reveal>
        {profile.error ? <ErrorState error={profile.error} onRetry={profile.retry} compact /> : null}

        <Reveal index={1}>
          <Text style={s.heading} accessibilityRole="header">Search for any owner</Text>
          <VehicleSearchBar value={query} onChange={(v) => { setQuery(v); setSearchError(null); }} onSubmit={search} loading={searching} hasError={!!searchError} />
          {searchError ? <Text style={s.searchErr} accessibilityRole="alert">{searchError}</Text> : null}
        </Reveal>

        <Reveal index={2} style={s.section}>
          <PressableScale onPress={() => nav.navigate('ViewETag')} scaleTo={0.97} accessibilityRole="button" accessibilityLabel="View eTag. See your QR stickers">
            <LinearGradient colors={gradient.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
              <View style={s.heroIcon}><Icon name="qr-code" size={28} color={colors.accent} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.heroTitle}>View eTag</Text>
                <Text style={s.heroSub}>See your QR stickers</Text>
              </View>
              <View style={s.heroArrow}><Icon name="arrow-forward" size={20} color="#FFFFFF" style={{ transform: [{ rotate: '-45deg' }] }} /></View>
            </LinearGradient>
          </PressableScale>
        </Reveal>

        <Reveal index={3} style={[s.section, s.duo]}>
          <ActionTile label="Add Vehicle" icon="add" tint={pastel[0]} onPress={() => nav.navigate('AddVehicle')} />
          <ActionTile label="My Vehicle" icon="car-sport" tint={pastel[2]} onPress={() => nav.navigate('MyVehicles')} />
          <ActionTile label="Activate QR" icon="scan" tint={pastel[1]} onPress={() => nav.navigate('ActivateQR')} />
        </Reveal>

        <Reveal index={4} style={s.section}>
          <RecentVehicles
            data={recent.data} loading={recent.loading} error={recent.error} onRetry={recent.retry}
            onOpen={(vehicle) => nav.navigate('VehicleDetails', { vehicle })}
            onActivate={() => nav.navigate('ActivateQR')}
            onAdd={() => nav.navigate('AddVehicle')}
            onSeeAll={() => nav.navigate('MyVehicles')}
          />
        </Reveal>

        <Reveal index={5} style={s.section}>
          <Glass radius={32} style={s.limit}>
            <View style={s.limitHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle}>Call Limit</Text>
                <Text style={s.cardSub}>{calls.error ? 'Could not load your limit' : 'Your calling allowance'}</Text>
              </View>
              <IconButton icon="arrow-forward" rotate="-45deg" tone="dark" label="Open call limit" onPress={() => nav.navigate('CallLimit')} size={44} />
            </View>
            <View style={s.tiles}>
              <StatTile style={s.tile} label="Used" value={stat(cl?.used)} loading={calls.loading} />
              <StatTile style={s.tile} label="Limit" value={stat(cl?.limit)} loading={calls.loading} />
              <StatTile style={s.tile} label="Left" value={stat(cl ? Math.max(cl.limit - cl.used, 0) : undefined)} loading={calls.loading} />
            </View>
          </Glass>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: PAD, paddingTop: spacing.sm, paddingBottom: 130 }, // clears the floating tab bar
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: spacing.sm, marginBottom: spacing.lg },
  heading: { fontFamily: fonts.display, fontSize: 28, lineHeight: 36, color: colors.text, marginBottom: spacing.md, letterSpacing: -0.8 },
  searchErr: { marginTop: spacing.sm, marginLeft: spacing.sm, color: colors.error, fontSize: 14 },
  section: { marginTop: spacing.md },
  limit: { padding: 22 },
  limitHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 26, color: colors.text, letterSpacing: -0.5 },
  cardSub: { fontSize: 14, color: colors.muted, marginTop: 2 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  tile: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 20, paddingLeft: 20, paddingRight: 18, borderRadius: 34 },
  heroIcon: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  heroArrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontFamily: fonts.display, fontSize: 19, color: colors.ink, letterSpacing: -0.5 },
  heroSub: { fontSize: 14, color: 'rgba(13,14,17,0.65)', marginTop: 3, fontWeight: '500' },
  duo: { flexDirection: 'row', gap: 10 },
  tileCard: { borderRadius: 28, paddingHorizontal: 8, paddingVertical: 18, height: 132, alignItems: 'center', justifyContent: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  tileIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 14.5, fontWeight: '600', color: colors.text, textAlign: 'center' },
});

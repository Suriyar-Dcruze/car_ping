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
import { RecentVehicles } from '../components/RecentVehicles';
import { RecentCalls } from '../components/RecentCalls';
import { Skeleton } from '../components/LoadingState';
import { ErrorState, errorText } from '../components/ErrorState';
import { fonts, makeStyles, spacing, useTheme } from '../theme';
import { getCallLimit, getCalls, getETagsByVehicle, getProfile, searchVehicle } from '../api/home';
import { ApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { isValidVehicleNumber } from '../utils/vehicle';
import type { AppStackParams } from '../navigation';

const PAD = 20;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Quick action: white card with an outlined icon box at the top and a two-line label at the bottom. */
function ActionTile({ label, icon, accent, onPress }: { label: string; icon: IconName; accent?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const s = useS();
  return (
    <PressableScale wrapStyle={{ flex: 1 }} style={{ flex: 1 }} onPress={onPress} scaleTo={0.96} accessibilityRole="button" accessibilityLabel={label}>
      <Glass radius={18} style={s.action}>
        <View style={s.actionIcon}><Icon name={icon} size={18} color={accent ? colors.accent : colors.link} /></View>
        <Text style={s.actionLabel} numberOfLines={2}>{label}</Text>
      </Glass>
    </PressableScale>
  );
}

/**
 * Home ("Cobalt & Terracotta"): greeting header, owner search, the eTag card with live counts, three quick actions,
 * recent vehicles, the call allowance with a progress bar, and the last few calls.
 */
export function HomeScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const { colors } = useTheme();
  const s = useS();
  const profile = useAsync(getProfile);
  const calls = useAsync(getCallLimit);
  const recent = useAsync(getETagsByVehicle);
  const log = useAsync(() => getCalls('all'));
  const firstFocus = React.useRef(true);
  useFocusEffect(React.useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    // pick up name/photo changes, vehicles / eTags added or activated, and calls made since
    void profile.retry();
    void recent.retry();
    void calls.retry();
    void log.retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));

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
    await Promise.all([profile.retry(), recent.retry(), calls.retry(), log.retry()]);
    setRefreshing(false);
  };

  const tags = recent.data?.flatMap((v) => v.etags) ?? [];
  const tagCount = recent.data ? `${tags.filter((t) => t.status === 'active').length} ACTIVE · ${tags.length} TOTAL` : '–';
  const cl = calls.data;
  const stat = (n: number | undefined) => (cl ? String(n) : '–');
  const usedPct = cl && cl.limit ? Math.min(100, (cl.used / cl.limit) * 100) : 0;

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
            {profile.loading ? <Skeleton width={42} height={42} radius={21} /> : (
              <PressableScale onPress={() => nav.navigate('MyProfile')} accessibilityRole="button" accessibilityLabel="Open my profile" style={s.me}>
                <ProfileAvatar name={profile.data?.name} imageUrl={profile.data?.avatarUrl} size={42} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={s.hello}>{greeting()}</Text>
                  <Text style={s.name} numberOfLines={1}>{profile.data?.name ?? 'there'}</Text>
                </View>
              </PressableScale>
            )}
            <View style={{ flex: 1 }} />
            <NotificationButton onPress={() => nav.navigate('Notifications')} />
          </View>
        </Reveal>
        {profile.error ? <ErrorState error={profile.error} onRetry={profile.retry} compact /> : null}

        <Reveal index={1}>
          <Text style={s.heading} accessibilityRole="header">Search for any owner</Text>
          <Text style={s.lede}>Message or call in-app without sharing phone numbers.</Text>
          <VehicleSearchBar value={query} onChange={(v) => { setQuery(v); setSearchError(null); }} onSubmit={search} loading={searching} hasError={!!searchError} />
          {searchError ? <Text style={s.searchErr} accessibilityRole="alert">{searchError}</Text> : null}
        </Reveal>

        <Reveal index={2} style={s.section}>
          <PressableScale onPress={() => nav.navigate('ViewETag')} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`View eTag. See your QR stickers. ${tagCount}`}>
            <Glass radius={20} style={s.etag}>
              <View style={s.etagStrip}>
                <Text style={s.strip}>CARPING ETAG</Text>
                <Text style={s.strip}>{tagCount}</Text>
              </View>
              <View style={s.etagBody}>
                <View style={s.qrTile}><Icon name="qr-code-outline" size={22} color={colors.link} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardTitle}>View eTag</Text>
                  <Text style={s.cardSub}>See your QR stickers</Text>
                </View>
                <View style={s.go}><Icon name="arrow-forward" size={18} color={colors.onAccent} /></View>
              </View>
            </Glass>
          </PressableScale>
        </Reveal>

        <Reveal index={3} style={[s.section, s.actions]}>
          <ActionTile label={'Add\nVehicle'} icon="add-circle-outline" onPress={() => nav.navigate('AddVehicle')} />
          <ActionTile label="My Vehicle" icon="car-outline" onPress={() => nav.navigate('MyVehicles')} />
          <ActionTile label={'Activate\nQR'} icon="scan-outline" accent onPress={() => nav.navigate('ActivateQR')} />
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
          <Glass radius={22} style={s.limit}>
            <View style={s.limitHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle} accessibilityRole="header">Call Limit</Text>
                <Text style={s.cardSub}>{calls.error ? 'Could not load your limit' : 'Your calling allowance'}</Text>
              </View>
              <IconButton icon="arrow-forward" label="Open call limit" onPress={() => nav.navigate('CallLimit')} size={38} iconSize={18} />
            </View>
            <View style={s.track} accessibilityLabel={cl ? `${cl.used} of ${cl.limit} calls used` : undefined}>
              <View style={[s.fill, { width: `${usedPct}%` }]} />
            </View>
            <View style={s.tiles}>
              {[['Used', stat(cl?.used)], ['Limit', stat(cl?.limit)], ['Left', stat(cl ? Math.max(cl.limit - cl.used, 0) : undefined)]].map(([k, v]) => (
                <View key={k} style={s.tile} accessible accessibilityLabel={`${k}: ${v}`}>
                  <Text style={s.tileLabel}>{k}</Text>
                  {calls.loading ? <Skeleton width={28} height={20} radius={6} style={{ marginTop: 6 }} /> : <Text style={s.tileValue}>{v}</Text>}
                </View>
              ))}
            </View>
          </Glass>
        </Reveal>

        <Reveal index={6} style={s.section}>
          <RecentCalls data={log.data} loading={log.loading} error={log.error} onRetry={log.retry} onViewLog={() => nav.navigate('Tabs', { screen: 'Calls' })} />
        </Reveal>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const useS = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: PAD, paddingTop: spacing.sm, paddingBottom: 130 }, // clears the floating tab bar
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: spacing.sm, marginBottom: 22 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hello: { fontSize: 12.5, color: colors.muted },
  name: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 1 },
  heading: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text, letterSpacing: -0.8 },
  lede: { fontSize: 13.5, color: colors.muted, marginTop: 4, marginBottom: 16 },
  searchErr: { marginTop: spacing.sm, marginLeft: 4, color: colors.error, fontSize: 13.5 },
  section: { marginTop: 14 },
  etag: { overflow: 'hidden' },
  etagStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 9, backgroundColor: colors.primary },
  strip: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 1.2, color: colors.onPrimary },
  etagBody: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  qrTile: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  go: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSolid, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  cardSub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minHeight: 112, padding: 14, justifyContent: 'space-between' },
  actionIcon: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: colors.text, marginTop: 14 },
  limit: { padding: 18 },
  limitHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.tile, marginTop: 16, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.primary },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tile: { flex: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  tileLabel: { fontSize: 12, color: colors.muted },
  tileValue: { fontFamily: fonts.monoBold, fontSize: 19, color: colors.text, marginTop: 4 },
}));

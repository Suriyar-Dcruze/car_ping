import React, { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon } from '../components/Icon';
import { PersonAvatar } from '../components/PersonAvatar';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { PressableScale, Reveal } from '../components/motion';
import { fonts, makeStyles, useTheme } from '../theme';
import { getConversations, Conversation } from '../api/messages';
import { onEvent } from '../api/socket';
import { useAsync } from '../hooks/useAsync';
import type { AppStackParams } from '../navigation';

/** "14:05" today, then "Yesterday", "Mon" this week, otherwise "12 Nov". */
export const shortTime = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  if (new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString() === d.toDateString()) return 'Yesterday';
  if (now.getTime() - d.getTime() < 6 * 864e5) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};


/**
 * One chat as a ticket card: a band with the plate (navy when unread), whose vehicle it's about and the time,
 * then the person, an unread dot and the last message (bold while unread).
 */
function ThreadCard({ c, index, onPress }: { c: Conversation; index: number; onPress: () => void }) {
  const { colors } = useTheme();
  const s = useS();
  const unread = c.unread > 0;
  const preview = c.lastMessage ? `${c.lastMessage.fromMe ? 'You: ' : ''}${c.lastMessage.body.replace(/\s+/g, ' ')}` : '';
  const role = c.role === 'owner' ? 'About your vehicle' : 'Vehicle owner';
  return (
    <Reveal index={index}>
      <PressableScale onPress={onPress} scaleTo={0.98} accessibilityRole="button"
        accessibilityLabel={`${c.peerLabel}, ${c.vehicle.registrationNumber}, ${role}${unread ? `, ${c.unread} unread` : ''}. ${preview}`}
        style={[s.card, unread && s.cardUnread]}>
        <View style={s.band}>
          <View style={[s.plate, unread && s.plateOn]}><Text style={[s.plateText, unread && s.plateTextOn]}>{c.vehicle.registrationNumber}</Text></View>
          <Text style={s.role} numberOfLines={1}>{role}</Text>
          {c.lastMessage ? <Text style={[s.time, unread && s.timeOn]}>{shortTime(c.lastMessage.at)}</Text> : null}
        </View>
        <View style={s.body}>
          {/* An illustrated person (the same one every time for this chat); real photos are never shared. */}
          <PersonAvatar seed={c.role === 'starter' ? `owner-${c.vehicle.registrationNumber}` : `chat-${c.id}`} size={46} ring={colors.sheet} style={s.avatar} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={s.nameRow}>
              <Text style={s.name} numberOfLines={1}>{c.peerLabel}</Text>
              {unread ? <View style={s.dot} /> : null}
            </View>
            <Text style={[s.preview, unread && s.previewOn]} numberOfLines={2}>{preview}</Text>
          </View>
          <Icon name="chevron-forward" size={18} color={colors.inactive} />
        </View>
      </PressableScale>
    </Reveal>
  );
}

/** Chats ("Card Stack"): every private chat the user is in, whether they contacted an owner or someone contacted them. */
export function MessagesScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const { colors } = useTheme();
  const s = useS();
  const { data, loading, error, retry } = useAsync(getConversations);
  const firstFocus = React.useRef(true);
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    void retry();
  }, [retry]));
  useEffect(() => onEvent('message:new', () => void retry()), [retry]);
  useEffect(() => onEvent('connect', () => void retry()), [retry]); // back online: catch up on what arrived

  const fresh = data?.reduce((n, c) => n + c.unread, 0) ?? 0;
  const badge = fresh ? (
    <View style={s.newPill} accessibilityLabel={`${fresh} new messages`}>
      <View style={s.newDot} />
      <Text style={s.newText}>{fresh} new</Text>
    </View>
  ) : null;

  let body: React.ReactNode;
  if (loading && !data) body = <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={128} radius={18} />)}</View>;
  else if (error && !data) body = <ErrorState error={error} onRetry={retry} />;
  else if (!data || data.length === 0) {
    body = <EmptyState icon="chatbubbles-outline" title="No messages yet" message="Message a vehicle owner from search or a scan. Chats about your own vehicles show up here too." />;
  } else {
    body = <View style={{ gap: 12 }}>{data.map((c, i) => <ThreadCard key={c.id} c={c} index={i} onPress={() => nav.navigate('Chat', { conversation: c })} />)}</View>;
  }

  return (
    <ScreenShell title="Chats" tab accessory={badge}>
      <View style={s.lockRow}>
        <Icon name="lock-closed-outline" size={12} color={colors.muted} />
        <Text style={s.lockText}>Private chats · phone numbers stay hidden</Text>
      </View>
      {body}
    </ScreenShell>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  newPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.accentSoft },
  newDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accentSolid },
  newText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.accent },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -10, marginBottom: 16 },
  lockText: { color: colors.muted, fontSize: 12.5 },
  card: { borderRadius: 18, overflow: 'hidden', backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border },
  cardUnread: {
    borderColor: colors.border, borderWidth: 1,
    shadowColor: '#000000', shadowOpacity: glass.shadowOpacity, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  band: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9,
    backgroundColor: colors.tile, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  plate: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  plateOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  plateText: { fontFamily: fonts.monoBold, fontSize: 11.5, letterSpacing: 0.6, color: colors.text },
  plateTextOn: { color: colors.onPrimary },
  role: { flex: 1, fontSize: 12.5, color: colors.muted },
  time: { fontSize: 12, color: colors.muted },
  timeOn: { fontFamily: fonts.monoBold, color: colors.text },
  body: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  avatar: { shadowColor: '#0B1730', shadowOpacity: 0.14, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontSize: 15.5, fontWeight: '600', color: colors.text },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accentSolid },
  preview: { fontSize: 14, lineHeight: 19, color: colors.muted, marginTop: 3 },
  previewOn: { color: colors.text, fontWeight: '600' },
}));

import React, { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { PressableScale, Reveal } from '../components/motion';
import { colors, spacing } from '../theme';
import { getConversations, Conversation } from '../api/messages';
import { onEvent } from '../api/socket';
import { useAsync } from '../hooks/useAsync';
import type { AppStackParams } from '../navigation';

/** "14:05" today, then "Yesterday", "Mon" this week, otherwise "12 Nov". */
export const shortTime = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString() === d.toDateString()) return 'Yesterday';
  if (now.getTime() - d.getTime() < 6 * 864e5) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

/** Initials from a masked label ("J*** D**" -> "JD"). */
const initials = (label: string) => label.split(/\s+/).map((w) => w[0]).filter((c) => c && /\p{L}/u.test(c)).slice(0, 2).join('').toUpperCase();

/** iMessage-style row: unread dot, grey initials avatar, bold name + time, two-line preview, hairline under the text. */
function ThreadRow({ c, index, last, onPress }: { c: Conversation; index: number; last: boolean; onPress: () => void }) {
  const unread = c.unread > 0;
  const preview = c.lastMessage ? `${c.lastMessage.fromMe ? 'You: ' : ''}${c.lastMessage.body.replace(/\s+/g, ' ')}` : '';
  const ini = initials(c.peerLabel);
  return (
    <Reveal index={index}>
      <PressableScale onPress={onPress} scaleTo={0.985} accessibilityRole="button"
        accessibilityLabel={`${c.peerLabel} about ${c.vehicle.registrationNumber}${unread ? `, ${c.unread} unread` : ''}. ${preview}`}
        style={s.row}>
        <View style={s.dotCol}>{unread ? <View style={s.dot} /> : null}</View>
        <View style={s.avatar}>
          {ini ? <Text style={s.avatarText}>{ini}</Text> : <Icon name="person" size={24} color="#FFFFFF" />}
        </View>
        <View style={[s.textCol, !last && s.divider]}>
          <View style={s.line}>
            <Text style={s.name} numberOfLines={1}>{c.peerLabel}</Text>
            {c.lastMessage ? <Text style={s.time}>{shortTime(c.lastMessage.at)}</Text> : null}
            <Icon name="chevron-forward" size={15} color="rgba(235,235,245,0.3)" />
          </View>
          <Text style={s.plate} numberOfLines={1}>{c.vehicle.registrationNumber} · {c.role === 'owner' ? 'About your vehicle' : 'Vehicle owner'}</Text>
          <Text style={[s.preview, unread && s.previewUnread]} numberOfLines={2}>{preview}</Text>
        </View>
      </PressableScale>
    </Reveal>
  );
}

/** Inbox: every private chat the user is in, whether they contacted an owner or someone contacted them. */
export function MessagesScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const { data, loading, error, retry } = useAsync(getConversations);
  const firstFocus = React.useRef(true);
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    void retry();
  }, [retry]));
  useEffect(() => onEvent('message:new', () => void retry()), [retry]);

  let body: React.ReactNode;
  if (loading && !data) body = <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={76} radius={24} />)}</View>;
  else if (error && !data) body = <ErrorState error={error} onRetry={retry} />;
  else if (!data || data.length === 0) {
    body = <EmptyState icon="chatbubbles-outline" title="No messages yet" message="Message a vehicle owner from search or a scan. Chats about your own vehicles show up here too." />;
  } else {
    body = <View style={s.list}>{data.map((c, i) => <ThreadRow key={c.id} c={c} index={i} last={i === data.length - 1} onPress={() => nav.navigate('Chat', { conversation: c })} />)}</View>;
  }

  return (
    <ScreenShell title="Chats" tab>
      <View style={s.lockRow}>
        <Icon name="lock-closed" size={13} color={colors.accent} />
        <Text style={s.lockText}>Private chats · phone numbers stay hidden</Text>
      </View>
      {body}
    </ScreenShell>
  );
}

const s = StyleSheet.create({
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(212,180,131,0.12)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(212,180,131,0.4)', marginBottom: 16 },
  lockText: { color: colors.accent, fontSize: 12.5, fontWeight: '600' },
  list: { marginHorizontal: -spacing.lg + 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 10 },
  dotCol: { width: 18, height: 52, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#0A84FF' },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#8E8E93', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '600' },
  textCol: { flex: 1, minWidth: 0, paddingBottom: 12, paddingRight: spacing.lg - 4 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(84,84,88,0.65)' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flex: 1, fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
  time: { fontSize: 15, color: 'rgba(235,235,245,0.6)' },
  plate: { fontSize: 12.5, color: 'rgba(235,235,245,0.6)', marginTop: 1, letterSpacing: 0.3 },
  preview: { fontSize: 15, lineHeight: 20, color: 'rgba(235,235,245,0.6)', marginTop: 2 },
  previewUnread: { color: '#FFFFFF' },
});

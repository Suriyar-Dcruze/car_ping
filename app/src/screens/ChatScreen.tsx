import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { Backdrop } from '../components/Backdrop';
import { Banner } from '../components/Banner';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { PressableScale, Reveal } from '../components/motion';
import { colors, fonts, spacing } from '../theme';
import { ApiError } from '../api/client';
import { onEvent } from '../api/socket';
import {
  ChatMessage, getConversation, getMessages, markConversationRead, MessageNewEvent, MessageReadEvent, sendMessage,
} from '../api/messages';
import { useCall } from '../call/CallContext';
import type { AppStackParams } from '../navigation';

type Item = ChatMessage & { pending?: 'sending' | 'failed' };

const MAX = 1000;
// iMessage dark palette: blue for what you send, graphite for what you receive.
const BLUE = '#0A84FF';
const GREY = '#26262A';
const GROUP_MS = 2 * 60_000; // bubbles closer than this from the same person stack as one group
const STAMP_MS = 15 * 60_000; // a centred time stamp after a gap this long

// One-tap starters for the usual reasons people contact an owner, and the usual replies.
const QUICK: Record<'starter' | 'owner', string[]> = {
  starter: ['Please move your vehicle, it is blocking mine', 'Your headlights are on', 'Your window is open', 'Your vehicle is in a no-parking spot'],
  owner: ['Coming in 2 minutes', 'On my way', 'Thanks for letting me know', 'Sorry, moving it now'],
};

// On web a multiline input is a <textarea>: it defaults to two rows, doesn't grow and draws a focus ring.
// Start at one row and grow with the text (native inputs already do this by themselves).
const WEB = Platform.OS === 'web';
const WEB_ONE_ROW = (WEB ? { rows: 1 } : {}) as object;

let seq = 0;
const tempId = () => `tmp-${++seq}`; // local id for a message until the server confirms it

const asError = (e: unknown) => (e instanceof ApiError ? e : new ApiError(500, 'Something went wrong. Please try again.'));
const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** iMessage-style stamp: bold day, regular time ("Today 2:05 PM", "Yesterday 9:10 AM", "Mon 12 Nov 4:30 PM"). */
const stamp = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const day = d.toDateString() === today.toDateString() ? 'Today'
    : d.toDateString() === yesterday.toDateString() ? 'Yesterday'
    : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return { day, time: clock(d) };
};
/** Initials from a masked label ("J*** D**" -> "JD"); falls back to a person glyph. */
const initials = (label: string) => label.split(/\s+/).map((w) => w[0]).filter((c) => c && /\p{L}/u.test(c)).slice(0, 2).join('').toUpperCase();

/** Adds a live message, skipping ones we already have and swapping it in for our own still-sending copy. */
function merge(list: Item[], m: ChatMessage): Item[] {
  if (list.some((x) => x.id === m.id)) return list;
  if (m.fromMe) {
    const i = list.findIndex((x) => x.pending === 'sending' && x.body === m.body);
    if (i >= 0) return [...list.slice(0, i), m, ...list.slice(i + 1)];
  }
  return [...list, m];
}

/** The little curl on the last bubble of a group; drawn for the right side and mirrored for the left. */
function Tail({ mine }: { mine: boolean }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20" style={[s.tail, mine ? { right: -5 } : { left: -5, transform: [{ scaleX: -1 }] }]} pointerEvents="none">
      <Path d="M0 0 H14 V9 C14 14 16 17.5 20 20 C15.5 20.4 11.5 19.2 9 17 C6.5 19 3.5 20 0 20 Z" fill={mine ? BLUE : GREY} />
    </Svg>
  );
}

type Row = { m: Item; stamp: boolean; first: boolean; last: boolean; status: string | null };

function Bubble({ row, onRetry }: { row: Row; onRetry: () => void }) {
  const { m } = row;
  const mine = m.fromMe;
  const failed = m.pending === 'failed';
  const st = row.stamp ? stamp(m.at) : null;
  // Inside a group the corners facing the sender's side tighten, like iMessage.
  const corners = mine
    ? { borderTopRightRadius: row.first ? 18 : 6, borderBottomRightRadius: row.last ? 18 : 6 }
    : { borderTopLeftRadius: row.first ? 18 : 6, borderBottomLeftRadius: row.last ? 18 : 6 };
  return (
    <View style={{ marginTop: row.first ? 10 : 2 }}>
      {st ? (
        <Text style={s.stamp}><Text style={s.stampDay}>{st.day}</Text> {st.time}</Text>
      ) : null}
      <View style={[s.bubbleRow, mine ? s.rowMine : s.rowTheirs]}>
        <PressableScale disabled={!failed} onPress={onRetry} scaleTo={0.97} haptic={failed}
          accessibilityRole={failed ? 'button' : undefined}
          accessibilityLabel={`${mine ? 'You' : 'They'} said: ${m.body}. ${clock(new Date(m.at))}${failed ? '. Not delivered, tap to retry' : ''}`}
          wrapStyle={s.bubbleWrap}
          style={[m.pending === 'sending' && { opacity: 0.6 }]}>
          {/* Tail first so the bubble (and its text) paints over it */}
          {row.last ? <Tail mine={mine} /> : null}
          <View style={[s.bubble, { backgroundColor: mine ? BLUE : GREY }, corners]}>
            <Text style={s.text} selectable>{m.body}</Text>
          </View>
        </PressableScale>
        {failed ? <Icon name="alert-circle" size={22} color={colors.error} style={{ marginLeft: 8 }} /> : null}
      </View>
      {row.status ? <Text style={[s.status, failed && { color: colors.error }]} accessibilityLiveRegion="polite">{row.status}</Text> : null}
    </View>
  );
}

/**
 * Private chat about one vehicle: Carping header on the ambient canvas, iMessage-style grouped bubbles with tails,
 * time stamps between bursts, Delivered/Read under your latest message and a pill composer.
 * Messages arrive live over socket.io; ours show straight away and can be retried if they fail.
 */
export function ChatScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { conversation: initial } = useRoute<RouteProp<AppStackParams, 'Chat'>>().params;
  const cid = initial.id;
  const [conv, setConv] = useState(initial);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [text, setText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [webInputH, setWebInputH] = useState<number | null>(null);
  const { startCall } = useCall();

  // With the keyboard up the home-indicator inset is covered, so the composer drops its bottom padding.
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const load = useCallback(async () => {
    try {
      const [page, c] = await Promise.all([getMessages(cid), getConversation(cid)]);
      setItems((prev) => [...page.messages, ...prev.filter((m) => m.pending)]); // keep anything still unsent
      setHasMore(page.hasMore);
      setConv(c);
    } catch (e) {
      setError(asError(e));
    } finally {
      setLoading(false);
    }
  }, [cid]);
  useEffect(() => { void load(); }, [load]);
  const retryLoad = () => { setLoading(true); setError(null); void load(); };

  useEffect(() => {
    const offs = [
      onEvent<MessageNewEvent>('message:new', ({ conversationId, message }) => {
        if (conversationId !== cid) return;
        setItems((prev) => merge(prev, message));
        if (!message.fromMe) void markConversationRead(cid).catch(() => {}); // we're looking at it
      }),
      onEvent<MessageReadEvent>('message:read', ({ conversationId }) => {
        if (conversationId === cid) setItems((prev) => prev.map((m) => (m.fromMe && !m.pending ? { ...m, read: true } : m)));
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [cid]);

  const loadOlder = async () => {
    const oldest = items.find((m) => !m.pending);
    if (!hasMore || loadingMore || !oldest) return;
    setLoadingMore(true);
    try {
      const page = await getMessages(cid, oldest.id);
      setItems((prev) => [...page.messages.filter((m) => !prev.some((x) => x.id === m.id)), ...prev]);
      setHasMore(page.hasMore);
    } catch { /* the user can scroll up again to retry */ } finally {
      setLoadingMore(false);
    }
  };

  const send = async (raw: string, retryId?: string) => {
    const body = raw.trim();
    if (!body) return;
    const localId = retryId ?? tempId();
    setNotice(null);
    setShowQuick(false);
    if (retryId) setItems((prev) => prev.map((m) => (m.id === retryId ? { ...m, pending: 'sending' } : m)));
    else {
      setItems((prev) => [...prev, { id: localId, body, fromMe: true, at: new Date().toISOString(), read: false, pending: 'sending' }]);
      setText('');
    }
    try {
      const m = await sendMessage(cid, body);
      // The live copy may have beaten the response here; either way end with exactly one real message.
      setItems((prev) => (prev.some((x) => x.id === m.id) ? prev.filter((x) => x.id !== localId) : prev.map((x) => (x.id === localId ? m : x))));
    } catch (e) {
      setItems((prev) => prev.map((x) => (x.id === localId ? { ...x, pending: 'failed' } : x)));
      setNotice(asError(e).message);
    }
  };

  const call = async () => {
    if (calling || !conv.vehicle.id) return;
    setCalling(true);
    setNotice(null);
    try { await startCall(conv.vehicle.id); } catch (e) { setNotice(e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.'); } finally { setCalling(false); }
  };

  // Grouping, stamps and the status line are worked out in time order, then flipped for the inverted list.
  const rows = useMemo<Row[]>(() => {
    const lastMine = [...items].reverse().find((m) => m.fromMe && !m.pending)?.id;
    const t = (m: Item) => new Date(m.at).getTime();
    return items.map((m, i) => {
      const prev = items[i - 1];
      const next = items[i + 1];
      const isStamp = !prev || t(m) - t(prev) >= STAMP_MS || new Date(prev.at).toDateString() !== new Date(m.at).toDateString();
      const nextStamp = !!next && (t(next) - t(m) >= STAMP_MS || new Date(next.at).toDateString() !== new Date(m.at).toDateString());
      const status = m.pending === 'failed' ? 'Not Delivered' : m.pending === 'sending' ? 'Sending…' : m.id === lastMine ? (m.read ? 'Read' : 'Delivered') : null;
      return {
        m,
        stamp: isStamp,
        first: isStamp || !prev || prev.fromMe !== m.fromMe || t(m) - t(prev) > GROUP_MS,
        last: !next || nextStamp || next.fromMe !== m.fromMe || t(next) - t(m) > GROUP_MS || !!status,
        status,
      };
    }).reverse();
  }, [items]);

  const canCall = conv.role === 'starter' && !!conv.vehicle.id;
  const trimmed = text.trim();
  const ini = initials(conv.peerLabel);
  // Suggestions open with "+", and show by themselves while a new thread is still empty.
  const quickOpen = !loading && !trimmed && (showQuick || (!items.length && !error));

  return (
    <View style={s.root}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {/* Header in the app's own style: glass back button, white initials disc, display-font name with plate chip, white call button */}
          <View style={s.head}>
            <IconButton icon="chevron-back" label="Go back" onPress={() => nav.goBack()} />
            <View style={s.contact} accessibilityRole="header" accessibilityLabel={`${conv.peerLabel}, ${conv.vehicle.registrationNumber}`}>
              <View style={s.avatar}>
                {ini ? <Text style={s.avatarText}>{ini}</Text> : <Icon name="person" size={22} color={colors.ink} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name} numberOfLines={1}>{conv.peerLabel}</Text>
                <View style={s.subRow}>
                  <View style={s.plate}><Text style={s.plateText}>{conv.vehicle.registrationNumber}</Text></View>
                  <Text style={s.sub} numberOfLines={1}>{conv.role === 'owner' ? 'About your vehicle' : 'Vehicle owner'}</Text>
                </View>
              </View>
            </View>
            {canCall ? (
              calling ? <View style={s.callSpin}><ActivityIndicator color={colors.ink} /></View>
                : <IconButton icon="call" label="Call the owner privately" tone="dark" onPress={call} />
            ) : null}
          </View>

          <View style={s.thread}>
            {loading && !items.length ? (
              <View style={s.skeletons}>
                <Skeleton width="58%" height={40} radius={18} />
                <Skeleton width="44%" height={40} radius={18} style={{ alignSelf: 'flex-end' }} />
                <Skeleton width="52%" height={40} radius={18} />
              </View>
            ) : error && !items.length ? (
              <View style={{ padding: spacing.lg }}><ErrorState error={error} onRetry={retryLoad} /></View>
            ) : !items.length ? (
              <Reveal style={s.empty}>
                <Icon name="lock-closed" size={18} color={colors.muted} />
                <Text style={s.emptyText}>
                  {conv.role === 'starter'
                    ? 'Messages are private. The owner gets yours instantly in Carping and never sees your number.'
                    : 'Messages about your vehicle will appear here.'}
                </Text>
              </Reveal>
            ) : (
              <FlatList
                inverted
                data={rows}
                keyExtractor={(r) => r.m.id}
                renderItem={({ item }) => <Bubble row={item} onRetry={() => void send(item.m.body, item.m.id)} />}
                contentContainerStyle={s.list}
                onEndReached={loadOlder}
                onEndReachedThreshold={0.3}
                ListFooterComponent={
                  <View>
                    {loadingMore ? <ActivityIndicator color={colors.muted} style={{ marginVertical: 12 }} /> : null}
                    {!hasMore ? <Text style={s.privacy}><Icon name="lock-closed" size={11} color={colors.muted} /> Private chat · numbers stay hidden</Text> : null}
                  </View>
                }
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                showsVerticalScrollIndicator={false}
              />
            )}
          </View>

          {notice ? <View style={s.notice}><Banner kind="error" text={notice} /></View> : null}

          {quickOpen ? (
            // flexGrow 0: a horizontal ScrollView otherwise stretches and pushes the thread up.
            <ScrollView horizontal style={s.quickBar} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.quick}>
              {QUICK[conv.role].map((q) => (
                <PressableScale key={q} onPress={() => void send(q)} scaleTo={0.95} accessibilityRole="button" accessibilityLabel={`Send: ${q}`} style={s.chip}>
                  <Text style={s.chipText}>{q}</Text>
                </PressableScale>
              ))}
            </ScrollView>
          ) : null}

          <View style={[s.composer, { paddingBottom: keyboard ? 8 : Math.max(insets.bottom, 8) }]}>
            <PressableScale onPress={() => setShowQuick((v) => !v)} scaleTo={0.9} accessibilityRole="button"
              accessibilityLabel={quickOpen ? 'Hide quick replies' : 'Show quick replies'} style={s.plus}>
              <Icon name={quickOpen ? 'close' : 'add'} size={22} color="rgba(255,255,255,0.75)" />
            </PressableScale>
            <View style={s.inputWrap}>
              <TextInput
                style={[s.input, WEB && s.inputWeb, WEB && webInputH ? { height: webInputH } : null]}
                value={text}
                onChangeText={(t) => { setText(t.slice(0, MAX)); if (!t) setWebInputH(null); }}
                onContentSizeChange={WEB ? (e) => setWebInputH(Math.min(e.nativeEvent.contentSize.height, 112)) : undefined}
                placeholder="Message"
                placeholderTextColor="rgba(235,235,245,0.3)"
                multiline
                maxLength={MAX}
                {...WEB_ONE_ROW}
                accessibilityLabel="Message"
              />
              {trimmed ? (
                <PressableScale onPress={() => void send(text)} scaleTo={0.88} accessibilityRole="button" accessibilityLabel="Send message" style={s.send}>
                  <Icon name="arrow-up" size={18} color="#FFFFFF" />
                </PressableScale>
              ) : null}
            </View>
          </View>
          {text.length > MAX - 100 ? <Text style={s.count}>{MAX - text.length} characters left</Text> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  contact: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.display, color: colors.ink, fontSize: 15, letterSpacing: -0.3 },
  name: { fontFamily: fonts.display, fontSize: 17, lineHeight: 23, color: colors.text, letterSpacing: -0.4 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  plate: {
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(212,180,131,0.14)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(212,180,131,0.45)',
  },
  plateText: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  sub: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  callSpin: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  thread: { flex: 1 },
  skeletons: { flex: 1, padding: spacing.md, gap: 10, justifyContent: 'flex-end' },
  list: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 },
  privacy: { alignSelf: 'center', textAlign: 'center', color: colors.muted, fontSize: 11.5, marginTop: 12, marginBottom: 4 },
  stamp: { alignSelf: 'center', color: 'rgba(235,235,245,0.6)', fontSize: 11.5, marginTop: 8, marginBottom: 8 },
  stampDay: { fontWeight: '600' },
  bubbleRow: { flexDirection: 'row', alignItems: 'center' },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  bubbleWrap: { maxWidth: '76%' },
  bubble: { minWidth: 36, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18 },
  tail: { position: 'absolute', bottom: 0 },
  text: { color: '#FFFFFF', fontSize: 16.5, lineHeight: 22 },
  status: { alignSelf: 'flex-end', marginTop: 3, marginRight: 2, fontSize: 11.5, fontWeight: '500', color: 'rgba(235,235,245,0.6)' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: spacing.xl },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.muted, textAlign: 'center' },
  notice: { paddingHorizontal: spacing.md, paddingBottom: 8 },
  quickBar: { flexGrow: 0, flexShrink: 0 },
  quick: { gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(10,132,255,0.6)' },
  chipText: { color: BLUE, fontSize: 14, fontWeight: '500' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 6 },
  plus: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(118,118,128,0.24)', alignItems: 'center', justifyContent: 'center' },
  inputWrap: {
    flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: 36, maxHeight: 130, borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(235,235,245,0.3)', paddingLeft: 14, paddingRight: 4,
  },
  input: { flex: 1, color: '#FFFFFF', fontSize: 16.5, lineHeight: 21, paddingTop: Platform.OS === 'ios' ? 8 : 6, paddingBottom: Platform.OS === 'ios' ? 8 : 6, maxHeight: 128 },
  inputWeb: { outlineStyle: 'none' } as object,
  send: { width: 28, height: 28, borderRadius: 14, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center', marginBottom: 3.5, marginLeft: 6 },
  count: { textAlign: 'right', paddingHorizontal: 16, paddingBottom: 4, fontSize: 11, color: colors.muted },
});

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { Banner } from '../components/Banner';
import { PhotoSourceSheet } from '../components/PhotoSourceSheet';
import { PersonAvatar } from '../components/PersonAvatar';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { PressableScale, Reveal } from '../components/motion';
import { fonts, makeStyles, spacing, useTheme } from '../theme';
import { ApiError, assetUrl } from '../api/client';
import { onEvent } from '../api/socket';
import {
  ChatMessage, getConversation, getMessages, markConversationRead, MessageNewEvent, MessageReadEvent, sendImage, sendMessage,
} from '../api/messages';
import { useCall } from '../call/CallContext';
import type { AppStackParams } from '../navigation';

// localUri: the picked photo, shown (and re-sent on retry) until the server copy arrives.
type Item = ChatMessage & { pending?: 'sending' | 'failed'; localUri?: string };

const MAX = 1000;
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

/** Adds a live message, skipping ones we already have and swapping it in for our own still-sending copy. */
function merge(list: Item[], m: ChatMessage): Item[] {
  if (list.some((x) => x.id === m.id)) return list;
  if (m.fromMe) {
    const i = list.findIndex((x) => x.pending === 'sending' && (m.image ? !!x.localUri : !x.localUri && x.body === m.body));
    if (i >= 0) return [...list.slice(0, i), m, ...list.slice(i + 1)];
  }
  return [...list, m];
}

type Row = { m: Item; stamp: boolean; first: boolean; last: boolean; status: string | null };

function Bubble({ row, onRetry, onOpenImage }: { row: Row; onRetry: () => void; onOpenImage: (uri: string) => void }) {
  const { colors } = useTheme();
  const s = useS();
  const { m } = row;
  const mine = m.fromMe;
  const failed = m.pending === 'failed';
  const st = row.stamp ? stamp(m.at) : null;
  const photo = m.localUri ?? assetUrl(m.image);
  // Inside a group the corners facing the sender's side tighten.
  const corners = mine
    ? { borderTopRightRadius: row.first ? 20 : 6, borderBottomRightRadius: row.last ? 20 : 6 }
    : { borderTopLeftRadius: row.first ? 20 : 6, borderBottomLeftRadius: row.last ? 20 : 6 };
  return (
    <View style={{ marginTop: row.first ? 10 : 2 }}>
      {st ? (
        <Text style={s.stamp}>{st.day} {st.time}</Text>
      ) : null}
      <View style={[s.bubbleRow, mine ? s.rowMine : s.rowTheirs]}>
        <PressableScale disabled={!failed && !photo} onPress={failed ? onRetry : () => photo && onOpenImage(photo)} scaleTo={0.97} haptic={failed}
          accessibilityRole={failed || photo ? 'button' : undefined}
          accessibilityLabel={`${mine ? 'You' : 'They'} ${photo ? 'sent a photo' : `said: ${m.body}`}. ${clock(new Date(m.at))}${failed ? '. Not delivered, tap to retry' : photo ? '. Tap to view' : ''}`}
          wrapStyle={s.bubbleWrap}
          style={[m.pending === 'sending' && { opacity: 0.6 }]}>
          <View style={[s.bubble, mine ? s.mine : s.theirs, corners, photo && s.photoBubble]}>
            {photo ? <Image source={{ uri: photo }} style={[s.photo, corners]} resizeMode="cover" /> : null}
            {m.body ? <Text style={[s.text, mine && s.textMine, photo && s.caption]} selectable>{m.body}</Text> : null}
            {m.pending === 'sending' && photo ? <ActivityIndicator color="#fff" style={s.photoSpin} /> : null}
          </View>
        </PressableScale>
        {failed ? <Icon name="alert-circle" size={22} color={colors.error} style={{ marginLeft: 8 }} /> : null}
      </View>
      {row.status ? <Text style={[s.status, failed && { color: colors.error }]} accessibilityLiveRegion="polite">{row.status}</Text> : null}
    </View>
  );
}

/**
 * Private chat about one vehicle ("Conversation"): a white header bar with the person, plate and call button; grouped
 * bubbles (cobalt for yours, white cards for theirs), time stamps between bursts, Delivered/Read under your latest
 * message, and a white composer tray with always-on quick replies, a + for photos, a pill input and a cobalt send button.
 * Messages arrive live over socket.io; ours show straight away and can be retried if they fail.
 */
export function ChatScreen() {
  const nav = useNavigation();
  const { colors } = useTheme();
  const s = useS();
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
  const [photoSheet, setPhotoSheet] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);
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

  // Photos show straight away from the local file; retry re-uploads the same file.
  const sendPhoto = async (uri: string, retryId?: string) => {
    const localId = retryId ?? tempId();
    setNotice(null);
    if (retryId) setItems((prev) => prev.map((m) => (m.id === retryId ? { ...m, pending: 'sending' } : m)));
    else setItems((prev) => [...prev, { id: localId, body: '', image: null, localUri: uri, fromMe: true, at: new Date().toISOString(), read: false, pending: 'sending' }]);
    try {
      const m = await sendImage(cid, uri);
      setItems((prev) => (prev.some((x) => x.id === m.id) ? prev.filter((x) => x.id !== localId) : prev.map((x) => (x.id === localId ? m : x))));
    } catch (e) {
      setItems((prev) => prev.map((x) => (x.id === localId ? { ...x, pending: 'failed' } : x)));
      setNotice(asError(e).message);
    }
  };

  const pickPhoto = async (source: 'camera' | 'library') => {
    setNotice(null);
    try {
      const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync()
        : WEB ? { granted: true } : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        const what = source === 'camera' ? 'camera' : 'photos';
        setNotice(`Permission to access your ${what} was denied.`);
        if (!WEB) Alert.alert('Permission needed', `Please allow access to your ${what} in Settings.`, [
          { text: 'Cancel', style: 'cancel' }, { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
      const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (!r.canceled && r.assets?.[0]) void sendPhoto(r.assets[0].uri);
    } catch {
      setNotice('Could not use that photo. Please try again.');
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
  // Quick replies stay above the composer the whole time.
  const quickOpen = !loading;

  return (
    <View style={[s.root, { paddingLeft: insets.left, paddingRight: insets.right }]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={[s.head, { paddingTop: insets.top + 10 }]}>
            <PressableScale onPress={() => nav.goBack()} hitSlop={8} scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Go back" style={s.back}>
              <Icon name="arrow-back" size={18} color={colors.text} />
            </PressableScale>
            <View style={s.contact} accessibilityRole="header" accessibilityLabel={`${conv.peerLabel}, ${conv.vehicle.registrationNumber}`}>
              <PersonAvatar seed={conv.role === 'starter' ? `owner-${conv.vehicle.registrationNumber}` : `chat-${cid}`} size={42} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name} numberOfLines={1}>{conv.peerLabel}</Text>
                <View style={s.subRow}>
                  <View style={s.plate}><Text style={s.plateText}>{conv.vehicle.registrationNumber}</Text></View>
                  <Text style={s.sub} numberOfLines={1}>· {conv.role === 'owner' ? 'About your vehicle' : 'Vehicle owner'}</Text>
                </View>
              </View>
            </View>
            {canCall ? (
              calling ? <View style={s.callSpin}><ActivityIndicator color={colors.onPrimary} /></View>
                : <IconButton icon="call" label="Call the owner privately" tone="dark" onPress={call} size={40} iconSize={18} />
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
                renderItem={({ item }) => (
                  <Bubble row={item} onOpenImage={setViewer}
                    onRetry={() => void (item.m.localUri ? sendPhoto(item.m.localUri, item.m.id) : send(item.m.body, item.m.id))} />
                )}
                contentContainerStyle={s.list}
                onEndReached={loadOlder}
                onEndReachedThreshold={0.3}
                ListFooterComponent={
                  <View>
                    {loadingMore ? <ActivityIndicator color={colors.muted} style={{ marginVertical: 12 }} /> : null}
                    {!hasMore ? (
                      <View style={s.privacy}>
                        <Icon name="lock-closed-outline" size={11} color={colors.muted} />
                        <Text style={s.privacyText}>Private chat · numbers stay hidden</Text>
                      </View>
                    ) : null}
                  </View>
                }
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                showsVerticalScrollIndicator={false}
              />
            )}
          </View>

          {notice ? <View style={s.notice}><Banner kind="error" text={notice} /></View> : null}

          <View style={[s.tray, { paddingBottom: keyboard ? 8 : Math.max(insets.bottom, 8) }]}>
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

          <View style={s.composer}>
            <PressableScale onPress={() => { Keyboard.dismiss(); setPhotoSheet(true); }} scaleTo={0.9} accessibilityRole="button"
              accessibilityLabel="Attach a photo" style={s.plus}>
              <Icon name="add" size={20} color={colors.text} />
            </PressableScale>
            <View style={s.inputWrap}>
              <TextInput
                style={[s.input, WEB && s.inputWeb, WEB && webInputH ? { height: webInputH } : null]}
                value={text}
                onChangeText={(t) => { setText(t.slice(0, MAX)); if (!t) setWebInputH(null); }}
                onContentSizeChange={WEB ? (e) => setWebInputH(Math.min(e.nativeEvent.contentSize.height, 112)) : undefined}
                placeholder="Message"
                placeholderTextColor={colors.muted}
                multiline
                maxLength={MAX}
                {...WEB_ONE_ROW}
                accessibilityLabel="Message"
              />
              <PressableScale onPress={() => void send(text)} disabled={!trimmed} haptic={!!trimmed} scaleTo={0.88} accessibilityRole="button"
                accessibilityLabel="Send message" accessibilityState={{ disabled: !trimmed }} style={[s.send, !trimmed && { opacity: 0.35 }]}>
                <Icon name="arrow-up" size={17} color={colors.onPrimary} />
              </PressableScale>
            </View>
          </View>
          {text.length > MAX - 100 ? <Text style={s.count}>{MAX - text.length} characters left</Text> : null}
          </View>
        </KeyboardAvoidingView>

        <PhotoSourceSheet title="Send a photo" visible={photoSheet} onClose={() => setPhotoSheet(false)}
          onCamera={() => void pickPhoto('camera')} onLibrary={() => void pickPhoto('library')} />

        <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)} statusBarTranslucent>
          <View style={s.viewer}>
            {viewer ? <Image source={{ uri: viewer }} style={s.viewerImg} resizeMode="contain" accessibilityLabel="Photo" /> : null}
            <PressableScale onPress={() => setViewer(null)} scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Close photo"
              style={[s.viewerClose, { top: insets.top + 12 }]}>
              <Icon name="close" size={22} color="#fff" />
            </PressableScale>
          </View>
        </Modal>
    </View>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  head: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.md, paddingBottom: 12,
    backgroundColor: colors.sheet, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  contact: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  name: { fontSize: 16.5, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  plate: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  plateText: { fontFamily: fonts.monoBold, color: colors.text, fontSize: 11, letterSpacing: 0.6 },
  sub: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  callSpin: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  thread: { flex: 1 },
  skeletons: { flex: 1, padding: spacing.md, gap: 10, justifyContent: 'flex-end' },
  list: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 },
  privacy: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'center', marginTop: 12, marginBottom: 4,
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  privacyText: { color: colors.muted, fontSize: 11.5 },
  stamp: { alignSelf: 'center', color: colors.link, fontSize: 11.5, fontWeight: '500', marginTop: 12, marginBottom: 10 },
  bubbleRow: { flexDirection: 'row', alignItems: 'center' },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  bubbleWrap: { maxWidth: '78%' },
  bubble: { minWidth: 36, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 },
  mine: { backgroundColor: colors.primary },
  theirs: { backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  text: { color: colors.text, fontSize: 15.5, lineHeight: 21 },
  textMine: { color: colors.onPrimary },
  photoBubble: { paddingHorizontal: 3, paddingVertical: 3, overflow: 'hidden' },
  photo: { width: 220, height: 220, backgroundColor: colors.tile, borderRadius: 17 },
  caption: { paddingHorizontal: 11, paddingTop: 7, paddingBottom: 6 },
  photoSpin: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center' },
  viewerImg: { width: '100%', height: '80%' },
  viewerClose: { position: 'absolute', right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  status: { alignSelf: 'flex-end', marginTop: 4, marginRight: 4, fontSize: 11.5, fontWeight: '600', color: colors.link },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: spacing.xl },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.muted, textAlign: 'center' },
  notice: { paddingHorizontal: spacing.md, paddingBottom: 8 },
  tray: { backgroundColor: colors.sheet, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10 },
  quickBar: { flexGrow: 0, flexShrink: 0 },
  quick: { gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  chipText: { color: colors.text, fontSize: 13 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12 },
  plus: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  inputWrap: {
    flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: 38, maxHeight: 130, borderRadius: 19,
    backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingLeft: 14, paddingRight: 4,
  },
  input: { flex: 1, color: colors.text, fontSize: 15.5, lineHeight: 21, paddingTop: Platform.OS === 'ios' ? 9 : 7, paddingBottom: Platform.OS === 'ios' ? 9 : 7, maxHeight: 128 },
  inputWeb: { outlineStyle: 'none' } as object,
  send: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 4, marginLeft: 6 },
  count: { textAlign: 'right', paddingHorizontal: 16, paddingTop: 4, fontSize: 11, color: colors.muted },
}));

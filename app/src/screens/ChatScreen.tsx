import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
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
  ChatMessage, getConversation, getMessages, isBlockedWords, markConversationRead, MessageDeliveredEvent, MessageNewEvent, MessageReadEvent,
  newClientId, sendImage, sendMessage,
} from '../api/messages';
import { useCall } from '../call/CallContext';
import type { AppStackParams } from '../navigation';

// A message on screen. While ours is sending its id is its clientId; localUri/mimeType: the picked photo, shown
// straight away and re-sent on retry.
type Item = ChatMessage & { pending?: 'sending' | 'failed'; localUri?: string; mimeType?: string | null };

const MAX = 1000;
const GROUP_MS = 2 * 60_000; // bubbles closer than this from the same person stack as one group
const PHOTO_MAX_SIDE = 1600; // photos are scaled down to this before sending (fast upload, well under the 5 MB cap)

// Threads already opened this session: reopening one shows it instantly and refreshes quietly in the background.
const threadCache = new Map<string, { items: ChatMessage[]; hasMore: boolean }>();

/** Adds or updates a message from the server: replaces our own "sending" copy (same clientId), never duplicates. */
function upsert(list: Item[], m: ChatMessage): Item[] {
  const i = list.findIndex((x) => x.id === m.id || (!!m.clientId && x.id === m.clientId));
  if (i >= 0) {
    const old = list[i];
    const same = old.id === m.id;
    // A late copy must not undo receipts we already have; keep showing our local photo file (no flicker).
    const next: Item = { ...m, delivered: !!(m.delivered || m.read || (same && old.delivered)), read: m.read || (same && old.read), localUri: old.localUri };
    return [...list.slice(0, i), next, ...list.slice(i + 1)];
  }
  // In time order, above our own still-sending messages (a message fetched after a reconnect can be older).
  const t = new Date(m.at).getTime();
  let j = list.length;
  while (j > 0 && (list[j - 1].pending || new Date(list[j - 1].at).getTime() > t)) j--;
  return [...list.slice(0, j), m, ...list.slice(j)];
}

/** Scales a picked photo down and re-encodes it as JPEG (also turns iPhone HEIC photos into something we accept). */
async function preparePhoto(a: ImagePicker.ImagePickerAsset): Promise<{ uri: string; mimeType: string | null }> {
  try {
    const ctx = ImageManipulator.manipulate(a.uri);
    if (Math.max(a.width, a.height) > PHOTO_MAX_SIDE) ctx.resize(a.width >= a.height ? { width: PHOTO_MAX_SIDE } : { height: PHOTO_MAX_SIDE });
    const out = await (await ctx.renderAsync()).saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
    return { uri: out.uri, mimeType: 'image/jpeg' };
  } catch {
    return { uri: a.uri, mimeType: a.mimeType ?? null }; // send the original; the server still checks it
  }
}

// One-tap starters for the usual reasons people contact an owner, and the usual replies.
const QUICK: Record<'starter' | 'owner', string[]> = {
  starter: ['Please move your vehicle, it is blocking mine', 'Your headlights are on', 'Your window is open', 'Your vehicle is in a no-parking spot'],
  owner: ['Coming in 2 minutes', 'On my way', 'Thanks for letting me know', 'Sorry, moving it now'],
};

// On web a multiline input is a <textarea>: it defaults to two rows, doesn't grow and draws a focus ring.
// Start at one row and grow with the text (native inputs already do this by themselves).
const WEB = Platform.OS === 'web';
const WEB_ONE_ROW = (WEB ? { rows: 1 } : {}) as object;

const asError = (e: unknown) => (e instanceof ApiError ? e : new ApiError(500, 'Something went wrong. Please try again.'));
/** The message's time in the viewer's own time zone ("2:05 PM"). */
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** Divider between days: "Today", "Yesterday", "Mon, 12 Nov" (with the year when it isn't this year). */
const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
};

/** Where one of our messages is: sending → sent (✓) → delivered (✓✓) → read (blue ✓✓), or failed. */
type Tick = 'sending' | 'failed' | 'sent' | 'delivered' | 'read';
const tickOf = (m: Item): Tick => m.pending ?? (m.read ? 'read' : m.delivered ? 'delivered' : 'sent');
const TICK_LABEL: Record<Tick, string> = { sending: 'Sending', failed: 'Not delivered, tap to retry', sent: 'Sent', delivered: 'Delivered', read: 'Read' };

type Row = { m: Item; day: string | null; first: boolean; last: boolean };

/** Time and (on your messages) the tick, in the bubble's bottom corner. Over a photo it sits on a dark pill. */
function Meta({ m, onPhoto }: { m: Item; onPhoto: boolean }) {
  const s = useS();
  const tick = m.fromMe ? tickOf(m) : null;
  const base = onPhoto ? '#FFFFFF' : m.fromMe ? 'rgba(255,255,255,0.75)' : undefined;
  return (
    <View style={[s.meta, onPhoto && s.metaOnPhoto]}>
      <Text style={[s.metaText, base ? { color: base } : null]}>{clock(m.at)}</Text>
      {tick && tick !== 'failed' ? (
        <Icon name={tick === 'sending' ? 'time-outline' : tick === 'sent' ? 'checkmark' : 'checkmark-done'} size={14}
          color={tick === 'read' ? '#7DD3FC' : base ?? '#FFFFFF'} />
      ) : null}
    </View>
  );
}

function Bubble({ row, onRetry, onOpenImage }: { row: Row; onRetry: () => void; onOpenImage: (uri: string) => void }) {
  const { colors } = useTheme();
  const s = useS();
  const { m } = row;
  const mine = m.fromMe;
  const failed = m.pending === 'failed';
  const photo = m.localUri ?? assetUrl(m.image);
  // A photo that can't be loaded shows a "tap to retry" tile instead of an empty bubble; `reload` re-requests it.
  const [broken, setBroken] = useState(false);
  const [reload, setReload] = useState(0);
  const photoSrc = photo && reload ? `${photo}${photo.includes('?') ? '&' : '?'}r=${reload}` : photo;
  const retryPhoto = () => { setBroken(false); setReload((n) => n + 1); };
  // Inside a group the corners facing the sender's side tighten.
  const corners = mine
    ? { borderTopRightRadius: row.first ? 20 : 6, borderBottomRightRadius: row.last ? 20 : 6 }
    : { borderTopLeftRadius: row.first ? 20 : 6, borderBottomLeftRadius: row.last ? 20 : 6 };
  return (
    <View style={{ marginTop: row.first ? 10 : 2 }}>
      {row.day ? <View style={s.dayWrap}><Text style={s.day}>{row.day}</Text></View> : null}
      <View style={[s.bubbleRow, mine ? s.rowMine : s.rowTheirs]}>
        <PressableScale disabled={!failed && !photo} onPress={failed ? onRetry : broken ? retryPhoto : () => photo && onOpenImage(photoSrc!)} scaleTo={0.97} haptic={failed}
          accessibilityRole={failed || photo ? 'button' : undefined}
          accessibilityLabel={`${mine ? 'You' : 'They'} ${photo ? 'sent a photo' : `said: ${m.body}`}. ${clock(m.at)}${mine ? `. ${TICK_LABEL[tickOf(m)]}` : ''}${photo && !failed ? (broken ? '. Photo unavailable, tap to retry' : '. Tap to view') : ''}`}
          wrapStyle={s.bubbleWrap}
          style={[m.pending === 'sending' && { opacity: 0.75 }]}>
          <View style={[s.bubble, mine ? s.mine : s.theirs, corners, photo && s.photoBubble]}>
            {photo ? (
              <View>
                {broken ? (
                  <View style={[s.photo, corners, s.photoBroken]}>
                    <Icon name="image-outline" size={28} color={colors.muted} />
                    <Text style={s.photoBrokenText}>Photo unavailable</Text>
                    <Text style={s.photoBrokenHint}>Tap to retry</Text>
                  </View>
                ) : (
                  <Image key={reload} source={{ uri: photoSrc! }} style={[s.photo, corners]} resizeMode="cover" onError={() => setBroken(true)} />
                )}
                {m.pending === 'sending' ? <ActivityIndicator color="#fff" style={s.photoSpin} /> : null}
                {!m.body ? <Meta m={m} onPhoto /> : null}
              </View>
            ) : null}
            {m.body ? (
              <View style={photo ? s.caption : null}>
                <Text style={[s.text, mine && s.textMine]} selectable>{m.body}</Text>
                <Meta m={m} onPhoto={false} />
              </View>
            ) : null}
          </View>
        </PressableScale>
        {failed ? <Icon name="alert-circle" size={22} color={colors.error} style={{ marginLeft: 8 }} /> : null}
      </View>
      {failed ? <Text style={[s.status, { color: colors.error }]} accessibilityLiveRegion="polite">Not delivered · tap to retry</Text> : null}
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
  const cached = threadCache.get(cid);
  const [items, setItems] = useState<Item[]>(() => cached?.items ?? []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<ApiError | null>(null);
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? false);
  const itemsRef = useRef<Item[]>(items);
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

  // Remember the thread (without unsent messages) so reopening it is instant.
  useEffect(() => {
    itemsRef.current = items;
    threadCache.set(cid, { items: items.filter((m) => !m.pending), hasMore });
  }, [cid, items, hasMore]);

  /**
   * Fetches the newest page and merges it in: used on open, after a reconnect and when the app comes back to the
   * foreground, so nothing sent while we were away is missed and receipts catch up. Shows a spinner only when
   * there is nothing on screen yet.
   */
  const sync = useCallback(async () => {
    try {
      const [page, c] = await Promise.all([getMessages(cid), getConversation(cid)]);
      const known = itemsRef.current;
      const overlaps = page.messages.some((m) => known.some((x) => x.id === m.id));
      if (!overlaps) {
        // First open, or more was missed than one page: start from this page (keep anything still unsent).
        setItems((cur) => [...page.messages, ...cur.filter((m) => m.pending)]);
        setHasMore(page.hasMore);
      } else {
        setItems((cur) => page.messages.reduce(upsert, cur));
      }
      setConv(c);
      setError(null);
    } catch (e) {
      if (!itemsRef.current.length) setError(asError(e));
    } finally {
      setLoading(false);
    }
  }, [cid]);
  useEffect(() => { void sync(); }, [sync]);
  const retryLoad = () => { setLoading(true); setError(null); void sync(); };

  useEffect(() => {
    const offs = [
      onEvent<MessageNewEvent>('message:new', ({ conversationId, message }) => {
        if (conversationId !== cid) return;
        setItems((prev) => upsert(prev, message));
        if (!message.fromMe) void markConversationRead(cid).catch(() => {}); // we're looking at it
      }),
      onEvent<MessageDeliveredEvent>('message:delivered', ({ conversationId, ids }) => {
        if (conversationId !== cid) return;
        const set = new Set(ids);
        setItems((prev) => prev.map((m) => (set.has(m.id) ? { ...m, delivered: true } : m)));
      }),
      onEvent<MessageReadEvent>('message:read', ({ conversationId }) => {
        if (conversationId === cid) setItems((prev) => prev.map((m) => (m.fromMe && !m.pending ? { ...m, delivered: true, read: true } : m)));
      }),
      // Back online after a drop: fetch what arrived meanwhile.
      onEvent('connect', () => void sync()),
    ];
    const app = AppState.addEventListener('change', (st) => { if (st === 'active') void sync(); });
    return () => { offs.forEach((off) => off()); app.remove(); };
  }, [cid, sync]);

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

  // The message shows at once; the server's copy (from the reply or the live event, whichever is first) replaces it
  // by clientId. A retry reuses the clientId, so the server never stores it twice.
  const send = async (raw: string, retryId?: string) => {
    const body = raw.trim();
    if (!body) return;
    const localId = retryId ?? newClientId();
    setNotice(null);
    if (retryId) setItems((prev) => prev.map((m) => (m.id === retryId ? { ...m, pending: 'sending' } : m)));
    else {
      setItems((prev) => [...prev, { id: localId, clientId: localId, body, fromMe: true, at: new Date().toISOString(), read: false, pending: 'sending' }]);
      setText('');
    }
    try {
      const m = await sendMessage(cid, body, localId);
      setItems((prev) => upsert(prev, { ...m, clientId: localId }));
    } catch (e) {
      if (isBlockedWords(e)) {
        // Not sent: take the bubble away, give the text back to edit, and say why.
        setItems((prev) => prev.filter((x) => x.id !== localId));
        setText((cur) => cur || body);
        setNotice(asError(e).message);
        return;
      }
      setItems((prev) => prev.map((x) => (x.id === localId ? { ...x, pending: 'failed' } : x)));
      setNotice(asError(e).message);
    }
  };

  // Photos show straight away from the local file; retry re-uploads the same file with the same clientId.
  const sendPhoto = async (uri: string, mimeType: string | null, retryId?: string) => {
    const localId = retryId ?? newClientId();
    setNotice(null);
    if (retryId) setItems((prev) => prev.map((m) => (m.id === retryId ? { ...m, pending: 'sending' } : m)));
    else setItems((prev) => [...prev, { id: localId, clientId: localId, body: '', image: null, localUri: uri, mimeType, fromMe: true, at: new Date().toISOString(), read: false, pending: 'sending' }]);
    try {
      const m = await sendImage(cid, uri, localId, mimeType);
      setItems((prev) => upsert(prev, { ...m, clientId: localId }));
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
      if (!r.canceled && r.assets?.[0]) {
        const p = await preparePhoto(r.assets[0]);
        void sendPhoto(p.uri, p.mimeType);
      }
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

  // Grouping and day dividers are worked out in time order, then flipped for the inverted list.
  const rows = useMemo<Row[]>(() => {
    const t = (m: Item) => new Date(m.at).getTime();
    const sameDay = (a: Item, b: Item) => new Date(a.at).toDateString() === new Date(b.at).toDateString();
    return items.map((m, i) => {
      const prev = items[i - 1];
      const next = items[i + 1];
      const newDay = !prev || !sameDay(prev, m);
      return {
        m,
        day: newDay ? dayLabel(m.at) : null,
        first: newDay || prev.fromMe !== m.fromMe || t(m) - t(prev) > GROUP_MS,
        last: !next || !sameDay(m, next) || next.fromMe !== m.fromMe || t(next) - t(m) > GROUP_MS || m.pending === 'failed',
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
                    onRetry={() => void (item.m.localUri ? sendPhoto(item.m.localUri, item.m.mimeType ?? null, item.m.id) : send(item.m.body, item.m.id))} />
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
  dayWrap: { alignSelf: 'center', marginTop: 12, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  day: { color: colors.muted, fontSize: 11.5, fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 3, marginTop: 2, marginBottom: -2 },
  metaOnPhoto: { position: 'absolute', right: 8, bottom: 8, marginTop: 0, marginBottom: 0, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)' },
  metaText: { fontSize: 11, color: colors.muted, fontVariant: ['tabular-nums'] },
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
  photoBroken: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  photoBrokenText: { fontSize: 13.5, fontWeight: '600', color: colors.text, marginTop: 4 },
  photoBrokenHint: { fontSize: 12, color: colors.muted },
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

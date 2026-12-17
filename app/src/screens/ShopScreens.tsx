import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { Button } from '../components/Button';
import { Banner } from '../components/Banner';
import { FormField } from '../components/FormField';
import { Icon } from '../components/Icon';
import { Segmented } from '../components/Segmented';
import { Skeleton } from '../components/LoadingState';
import { ErrorState } from '../components/ErrorState';
import { PressableScale, Reveal } from '../components/motion';
import { Sticker } from '../components/Sticker';
import { fonts, makeStyles, spacing, useTheme } from '../theme';
import { ApiError } from '../api/client';
import { getETagsByVehicle, getProfile } from '../api/home';
import {
  cancelOrder, cartStore, Catalog, CartLine, deliveryFee, getCatalog, getOrders, Order, OrderStatus, placeOrder, rupees, StickerKind, StickerStyle, useCart,
} from '../api/shop';
import { useAsync } from '../hooks/useAsync';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;
const WEB = Platform.OS === 'web';
const errText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
const confirm = (title: string, msg: string, yes: string, onYes: () => void) => {
  if (WEB) { if (window.confirm(`${title}\n\n${msg}`)) onYes(); return; }
  Alert.alert(title, msg, [{ text: 'Keep', style: 'cancel' }, { text: yes, style: 'destructive', onPress: onYes }]);
};

/** A row of colour dots; the chosen one gets a ring and a tick. */
function Swatches({ label, colors: list, value, onChange }: { label: string; colors: Catalog['backgrounds']; value: string; onChange: (hex: string) => void }) {
  const s = useS();
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={s.label}>{label} · <Text style={{ color: colors.text }}>{list.find((c) => c.hex === value)?.name}</Text></Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.swatches}>
        {list.map((c) => {
          const on = c.hex === value;
          return (
            <PressableScale key={c.hex} onPress={() => onChange(c.hex)} scaleTo={0.88} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={`${label}: ${c.name}`} style={[s.swatchRing, on && { borderColor: colors.text }]}>
              <View style={[s.swatch, { backgroundColor: c.hex }, c.hex === '#FFFFFF' && { borderWidth: 1, borderColor: colors.border }]}>
                {on ? <Icon name="checkmark" size={16} color={c.hex === '#FFFFFF' || c.hex === '#FACC15' || c.hex === '#A3E635' || c.hex === '#22D3EE' ? '#0B1120' : '#FFFFFF'} /> : null}
              </View>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

function Stepper({ value, min = 1, max, onChange, label }: { value: number; min?: number; max: number; onChange: (n: number) => void; label: string }) {
  const s = useS();
  const { colors } = useTheme();
  return (
    <View style={s.stepper} accessibilityLabel={`${label}: ${value}`}>
      <PressableScale onPress={() => onChange(Math.max(min, value - 1))} disabled={value <= min} scaleTo={0.85} accessibilityRole="button" accessibilityLabel={`Fewer ${label}`} style={[s.stepBtn, value <= min && { opacity: 0.35 }]}>
        <Icon name="remove" size={18} color={colors.text} />
      </PressableScale>
      <Text style={s.stepVal}>{value}</Text>
      <PressableScale onPress={() => onChange(Math.min(max, value + 1))} disabled={value >= max} scaleTo={0.85} accessibilityRole="button" accessibilityLabel={`More ${label}`} style={[s.stepBtn, value >= max && { opacity: 0.35 }]}>
        <Icon name="add" size={18} color={colors.text} />
      </PressableScale>
    </View>
  );
}

function Totals({ lines, catalog }: { lines: CartLine[]; catalog: Catalog }) {
  const s = useS();
  const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  const delivery = deliveryFee(subtotal, catalog.delivery);
  return (
    <View style={{ gap: 6, marginTop: 12 }}>
      <View style={s.sumRow}><Text style={s.sumK}>Stickers</Text><Text style={s.sumV}>{rupees(subtotal)}</Text></View>
      <View style={s.sumRow}><Text style={s.sumK}>Delivery</Text><Text style={s.sumV}>{delivery ? rupees(delivery) : 'Free'}</Text></View>
      {delivery ? <Text style={s.hint}>Free delivery on orders of {rupees(catalog.delivery.freeFrom)} or more</Text> : null}
      <View style={[s.sumRow, s.sumTotal]}><Text style={s.totalK}>Total (cash on delivery)</Text><Text style={s.totalV}>{rupees(subtotal + delivery)}</Text></View>
    </View>
  );
}

/**
 * Shop: design a colourful QR sticker (for one of your vehicles, or blank ones to activate later), see it live,
 * add it to the cart and check out (cash on delivery).
 */
export function ShopScreen() {
  const nav = useNavigation<Nav>();
  const s = useS();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const catalog = useAsync(getCatalog);
  const tags = useAsync(getETagsByVehicle);
  const cart = useCart();
  const [kind, setKind] = useState<StickerKind>('vehicle');
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [background, setBackground] = useState('#1B2F5B');
  const [accent, setAccent] = useState('#FACC15');
  const [style, setStyle] = useState<StickerStyle>('classic');
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  // Vehicles that can get a sticker: those with an active eTag.
  const vehicles = useMemo(() => (tags.data ?? []).map(({ vehicle, etags }) => ({
    vehicle, code: etags.find((t) => t.status === 'active')?.code ?? null,
  })), [tags.data]);
  // Until the customer taps one, the first vehicle that has an eTag is selected.
  const selectedId = vehicleId ?? vehicles.find((v) => v.code)?.vehicle.id ?? null;
  const picked = vehicles.find((v) => v.vehicle.id === selectedId);

  if (catalog.loading && !catalog.data) {
    return <ScreenShell title="Shop" tab><Skeleton height={420} radius={24} /></ScreenShell>;
  }
  if (!catalog.data) return <ScreenShell title="Shop" tab><ErrorState error={catalog.error!} onRetry={catalog.retry} /></ScreenShell>;
  const cat = catalog.data;
  const product = cat.products.find((p) => p.kind === kind)!;
  const copiesInCart = cart.reduce((n, l) => n + l.quantity, 0);
  const room = Math.max(0, cat.maxCopies - copiesInCart);
  const canAdd = room > 0 && (kind === 'blank' || !!picked?.code);
  const previewW = Math.min(230, width * 0.55);

  const add = () => {
    if (!canAdd) return;
    cartStore.add({
      kind, quantity: Math.min(quantity, room), style, background, accent, unitPrice: product.price,
      ...(kind === 'vehicle' ? { vehicleId: picked!.vehicle.id, registration: picked!.vehicle.registrationNumber, code: picked!.code! } : {}),
    });
    setQuantity(1);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  const ordersBtn = (
    <PressableScale onPress={() => nav.navigate('ShopOrders')} scaleTo={0.92} accessibilityRole="button" accessibilityLabel="My orders" style={s.ordersBtn}>
      <Icon name="receipt-outline" size={16} color={colors.text} />
      <Text style={s.ordersText}>My orders</Text>
    </PressableScale>
  );

  return (
    <ScreenShell title="Shop" tab accessory={ordersBtn}>
      <Text style={s.intro}>Colourful QR stickers for your vehicle. Pick your colours, see it live, pay cash on delivery.</Text>

      <Segmented<StickerKind>
        options={[{ value: 'vehicle', label: 'For my vehicle' }, { value: 'blank', label: 'Blank stickers' }]}
        value={kind}
        onChange={(k) => { setKind(k); setQuantity(1); }}
      />

      <Reveal>
        <View style={s.designer}>
          <View style={s.previewWrap}>
            <Sticker width={previewW} style={style} background={background} accent={accent}
              code={kind === 'vehicle' ? picked?.code ?? null : null}
              label={kind === 'vehicle' ? picked?.vehicle.registrationNumber ?? 'YOUR PLATE' : 'CRP-XXXXXXXX'} />
          </View>
          <Text style={s.productTitle}>{product.title} · <Text style={s.price}>{rupees(product.price)}</Text></Text>
          <Text style={s.productSub}>{product.subtitle}</Text>

          {kind === 'vehicle' ? (
            tags.loading && !tags.data ? <Skeleton height={44} radius={22} style={{ marginTop: 16 }} />
            : !vehicles.length ? (
              <View style={s.noVehicle}>
                <Text style={s.hint}>Add a vehicle first: its eTag QR and plate number go on the sticker.</Text>
                <Button title="Add Vehicle" variant="soft" onPress={() => nav.navigate('AddVehicle')} />
              </View>
            ) : (
              <View style={{ marginTop: 18 }}>
                <Text style={s.label}>Vehicle</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {vehicles.map(({ vehicle, code }) => {
                    const on = vehicle.id === selectedId;
                    return (
                      <PressableScale key={vehicle.id} onPress={() => code && setVehicleId(vehicle.id)} disabled={!code} scaleTo={0.94}
                        accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !code }}
                        accessibilityLabel={`${vehicle.registrationNumber}${code ? '' : ', no active eTag'}`}
                        style={[s.chip, on && s.chipOn, !code && { opacity: 0.45 }]}>
                        <Text style={[s.chipPlate, on && { color: colors.onPrimary }]}>{vehicle.registrationNumber}</Text>
                        {!code ? <Text style={s.chipNote}>No eTag</Text> : null}
                      </PressableScale>
                    );
                  })}
                </ScrollView>
              </View>
            )
          ) : (
            <Text style={[s.hint, { marginTop: 12 }]}>Each sticker gets its own code. Activate it in the app with Activate QR when you stick it on.</Text>
          )}

          <View style={{ marginTop: 18 }}>
            <Text style={s.label}>Style · <Text style={{ color: colors.text }}>{cat.styles.find((x) => x.id === style)?.name}</Text></Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8 }}>
              {cat.styles.map((st) => {
                const on = st.id === style;
                return (
                  <PressableScale key={st.id} onPress={() => setStyle(st.id)} scaleTo={0.94} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    accessibilityLabel={`Style: ${st.name}. ${st.description}`} style={[s.styleCard, on && s.styleCardOn]}>
                    <Sticker width={58} style={st.id} background={background} accent={accent} />
                    <Text style={[s.styleName, on && { color: colors.text }]} numberOfLines={1}>{st.name}</Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </View>
          {/* The neon style is always black; its glow comes from the accent colour. */}
          {style !== 'neon' ? <Swatches label="Background" colors={cat.backgrounds} value={background} onChange={setBackground} /> : null}
          <Swatches label={style === 'neon' ? 'Neon colour' : 'Accent'} colors={cat.accents} value={accent} onChange={setAccent} />

          <View style={s.addRow}>
            <Stepper value={Math.min(quantity, Math.max(1, room))} max={Math.max(1, room)} onChange={setQuantity} label="stickers" />
            <View style={{ flex: 1 }}>
              <Button title={added ? 'Added ✓' : room ? `Add · ${rupees(product.price * Math.min(quantity, room))}` : 'Cart is full'} onPress={add} disabled={!canAdd} />
            </View>
          </View>
          {!room ? <Text style={s.hint}>You can order up to {cat.maxCopies} stickers at a time.</Text> : null}
        </View>
      </Reveal>

      <Text style={s.section} accessibilityRole="header">Cart{copiesInCart ? ` · ${copiesInCart} sticker${copiesInCart === 1 ? '' : 's'}` : ''}</Text>
      {!cart.length ? (
        <View style={s.emptyCart}><Icon name="cart-outline" size={18} color={colors.muted} /><Text style={s.hint}>Your cart is empty. Design a sticker above and add it.</Text></View>
      ) : (
        <View style={s.card}>
          {cart.map((l, i) => (
            <View key={l.key} style={[s.line, i > 0 && s.lineSep]}>
              <Sticker width={46} style={l.style} background={l.background} accent={l.accent} code={l.code ?? null} label={l.registration ?? null} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.lineTitle} numberOfLines={1}>{l.kind === 'vehicle' ? l.registration : 'Blank stickers'} · {cat.styles.find((x) => x.id === l.style)?.name}</Text>
                <Text style={s.hint}>{rupees(l.unitPrice)} each · {rupees(l.unitPrice * l.quantity)}</Text>
              </View>
              <Stepper value={l.quantity} min={0} max={l.quantity + room} onChange={(n) => cartStore.setQuantity(l.key, n)} label={`${l.registration ?? 'blank'} stickers`} />
            </View>
          ))}
          <Totals lines={cart} catalog={cat} />
          <View style={{ marginTop: 16 }}><Button title="Checkout" variant="accent" onPress={() => nav.navigate('ShopCheckout')} /></View>
        </View>
      )}
    </ScreenShell>
  );
}

/** Checkout: delivery address (filled from the profile) and cash on delivery. */
export function ShopCheckoutScreen() {
  const nav = useNavigation<Nav>();
  const s = useS();
  const { colors } = useTheme();
  const cart = useCart();
  const catalog = useAsync(getCatalog);
  const [form, setForm] = useState({ name: '', phone: '', line1: '', city: '', state: '', pincode: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    getProfile().then((p) => setForm((f) => ({
      name: f.name || p.name || '',
      phone: f.phone || (p.mobile ?? '').replace(/^\+91/, ''),
      line1: f.line1 || p.address || '',
      city: f.city || p.city || '',
      state: f.state || p.state || '',
      pincode: f.pincode || p.pincode || '',
    }))).catch(() => {});
  }, []);

  if (!cart.length) {
    return (
      <ScreenShell title="Checkout">
        <EmptyState icon="cart-outline" title="Your cart is empty" message="Add a sticker in the Shop first.">
          <Button title="Back to Shop" onPress={() => nav.goBack()} />
        </EmptyState>
      </ScreenShell>
    );
  }

  const submit = async () => {
    setError(null);
    if (!form.name.trim() || !form.line1.trim() || !form.city.trim() || !form.state.trim()) { setError('Please fill in the delivery address.'); return; }
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/[\s-]/g, ''))) { setError('Please enter a valid 10-digit mobile number.'); return; }
    if (!/^[1-9]\d{5}$/.test(form.pincode.trim())) { setError('Please enter a valid 6-digit pincode.'); return; }
    setBusy(true);
    try {
      const order = await placeOrder(cart, form);
      cartStore.clear();
      nav.replace('ShopOrders', { placed: order.number });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenShell title="Checkout">
      <View style={s.card}>
        <Text style={s.cardTitle}>Order summary</Text>
        {cart.map((l) => (
          <View key={l.key} style={s.sumRow}>
            <Text style={s.sumK} numberOfLines={1}>{l.quantity} × {l.kind === 'vehicle' ? `${l.registration} sticker` : 'Blank sticker'}{catalog.data ? ` · ${catalog.data.styles.find((x) => x.id === l.style)?.name}` : ''}</Text>
            <Text style={s.sumV}>{rupees(l.unitPrice * l.quantity)}</Text>
          </View>
        ))}
        {catalog.data ? <Totals lines={cart} catalog={catalog.data} /> : <ActivityIndicator color={colors.muted} style={{ marginTop: 12 }} />}
      </View>

      <Text style={s.section} accessibilityRole="header">Delivery address</Text>
      <FormField label="Receiver's name" required value={form.name} onChangeText={set('name')} maxLength={80} autoComplete="name" />
      <FormField label="Mobile number" required prefix="+91" value={form.phone} onChangeText={(v) => set('phone')(v.replace(/[^\d]/g, '').slice(0, 10))} keyboardType="phone-pad" autoComplete="tel" />
      <FormField label="Address" required value={form.line1} onChangeText={set('line1')} maxLength={250} multiline placeholder="House no., street, area, landmark" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><FormField label="City" required value={form.city} onChangeText={set('city')} maxLength={60} /></View>
        <View style={{ flex: 1 }}><FormField label="Pincode" required value={form.pincode} onChangeText={(v) => set('pincode')(v.replace(/[^\d]/g, '').slice(0, 6))} keyboardType="number-pad" /></View>
      </View>
      <FormField label="State" required value={form.state} onChangeText={set('state')} maxLength={60} />

      <Text style={s.section} accessibilityRole="header">Payment</Text>
      <View style={[s.card, s.payRow]} accessibilityRole="radio" accessibilityState={{ selected: true }} accessibilityLabel="Cash on delivery, selected">
        <View style={s.payIcon}><Icon name="cash-outline" size={20} color={colors.text} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.lineTitle}>Cash on delivery</Text>
          <Text style={s.hint}>Pay in cash or UPI when the stickers arrive.</Text>
        </View>
        <Icon name="radio-button-on" size={22} color={colors.primary} />
      </View>

      {error ? <View style={{ marginTop: 14 }}><Banner kind="error" text={error} /></View> : null}
      <View style={{ marginTop: 18, marginBottom: spacing.lg }}>
        <Button title="Place order" variant="accent" onPress={submit} loading={busy} disabled={busy} />
      </View>
    </ScreenShell>
  );
}

const STEPS: OrderStatus[] = ['placed', 'printed', 'shipped', 'delivered'];
const STEP_LABEL: Record<OrderStatus, string> = { placed: 'Placed', printed: 'Printed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };

function OrderCard({ o, onCancel, cancelling }: { o: Order; onCancel: () => void; cancelling: boolean }) {
  const s = useS();
  const { colors } = useTheme();
  const at = STEPS.indexOf(o.status);
  const copies = o.items.reduce((n, i) => n + i.quantity, 0);
  return (
    <View style={s.card}>
      <View style={s.orderHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.orderNo}>{o.number}</Text>
          <Text style={s.hint}>{new Date(o.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} · {copies} sticker{copies === 1 ? '' : 's'}</Text>
        </View>
        <View style={[s.statusPill, o.status === 'cancelled' ? { backgroundColor: colors.errorBg } : o.status === 'delivered' ? { backgroundColor: colors.successBg } : null]}>
          <Text style={[s.statusText, o.status === 'cancelled' ? { color: colors.error } : o.status === 'delivered' ? { color: colors.success } : null]}>{STEP_LABEL[o.status]}</Text>
        </View>
      </View>

      {o.status !== 'cancelled' ? (
        <View style={s.steps} accessibilityLabel={`Progress: ${STEP_LABEL[o.status]}`}>
          {STEPS.map((st, i) => (
            <React.Fragment key={st}>
              {i > 0 ? <View style={[s.stepLine, i <= at && { backgroundColor: colors.primary }]} /> : null}
              <View style={{ alignItems: 'center', width: 62 }}>
                <View style={[s.stepDot, i <= at && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                  {i <= at ? <Icon name="checkmark" size={11} color={colors.onPrimary} /> : null}
                </View>
                <Text style={[s.stepText, i <= at && { color: colors.text }]}>{STEP_LABEL[st]}</Text>
              </View>
            </React.Fragment>
          ))}
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 12 }}>
        {o.items.map((i) => (
          <View key={i.id} style={{ alignItems: 'center', gap: 4 }}>
            <Sticker width={58} style={i.style} background={i.background} accent={i.accent} code={i.code ?? i.codes[0] ?? null} label={i.registration ?? i.codes[0] ?? null} />
            <Text style={s.hint}>{i.quantity} × {i.kind === 'vehicle' ? i.registration : 'blank'}</Text>
          </View>
        ))}
      </ScrollView>
      {o.items.some((i) => i.kind === 'blank') ? (
        <Text style={s.hint}>Blank sticker codes: <Text style={s.mono}>{o.items.flatMap((i) => i.codes).join(', ')}</Text></Text>
      ) : null}

      <View style={[s.sumRow, s.sumTotal]}><Text style={s.totalK}>Cash on delivery</Text><Text style={s.totalV}>{rupees(o.total)}</Text></View>
      <Text style={[s.hint, { marginTop: 6 }]}>{o.address.name} · +91 {o.address.phone}{'\n'}{o.address.line1}, {o.address.city}, {o.address.state} {o.address.pincode}</Text>
      {o.status === 'placed' ? (
        <View style={{ marginTop: 14 }}><Button title="Cancel order" variant="soft" onPress={onCancel} loading={cancelling} disabled={cancelling} /></View>
      ) : null}
    </View>
  );
}

/** My orders: each sticker order with its progress (Placed → Printed → Shipped → Delivered). */
export function ShopOrdersScreen() {
  const nav = useNavigation<Nav>();
  const placed = useRoute<RouteProp<AppStackParams, 'ShopOrders'>>().params?.placed;
  const { data, loading, error, retry } = useAsync(getOrders);
  const [updated, setUpdated] = useState<Record<string, Order>>({}); // orders changed here (cancelled) since loading
  const orders = data?.map((o) => updated[o.id] ?? o) ?? null;
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const cancel = (o: Order) => confirm('Cancel this order?', `${o.number} will be cancelled. Nothing is charged for cash on delivery.`, 'Cancel order', async () => {
    setCancelling(o.id);
    setNotice(null);
    try {
      const next = await cancelOrder(o.id);
      setUpdated((u) => ({ ...u, [o.id]: next }));
    } catch (e) {
      setNotice(errText(e));
    } finally {
      setCancelling(null);
    }
  });

  return (
    <ScreenShell title="My orders">
      {placed ? <View style={{ marginBottom: 14 }}><Banner kind="success" text={`Order ${placed} placed. Pay cash when it arrives; we'll notify you at every step.`} /></View> : null}
      {notice ? <View style={{ marginBottom: 14 }}><Banner kind="error" text={notice} /></View> : null}
      {loading && !orders ? <View style={{ gap: 12 }}><Skeleton height={220} radius={20} /><Skeleton height={220} radius={20} /></View>
        : error && !orders ? <ErrorState error={error} onRetry={retry} />
        : !orders?.length ? (
          <EmptyState icon="receipt-outline" title="No orders yet" message="Your QR sticker orders will show up here.">
            <Button title="Go to Shop" onPress={() => nav.navigate('Tabs', { screen: 'Shop' })} />
          </EmptyState>
        ) : (
          <View style={{ gap: 14 }}>
            {orders.map((o, i) => <Reveal key={o.id} index={i}><OrderCard o={o} onCancel={() => cancel(o)} cancelling={cancelling === o.id} /></Reveal>)}
          </View>
        )}
    </ScreenShell>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  intro: { fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: -6, marginBottom: 16 },
  ordersBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  ordersText: { fontSize: 13, fontWeight: '600', color: colors.text },
  designer: { marginTop: 16, padding: 18, borderRadius: 24, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardBorder },
  previewWrap: { alignItems: 'center', paddingVertical: 8 },
  productTitle: { marginTop: 16, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },
  price: { fontFamily: fonts.monoBold, color: colors.accent },
  productSub: { marginTop: 4, fontSize: 13, color: colors.muted, textAlign: 'center' },
  label: { fontSize: 12.5, fontWeight: '600', color: colors.muted, marginBottom: 8 },
  swatches: { gap: 10, paddingVertical: 2, paddingRight: 8 },
  styleCard: { width: 82, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', backgroundColor: colors.tile },
  styleCardOn: { borderColor: colors.text, backgroundColor: colors.card },
  styleName: { fontSize: 11, fontWeight: '600', color: colors.muted, textAlign: 'center', paddingHorizontal: 4 },
  swatchRing: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center' },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipPlate: { fontFamily: fonts.monoBold, fontSize: 13.5, letterSpacing: 0.8, color: colors.text },
  chipNote: { fontSize: 10.5, color: colors.muted, marginTop: 2 },
  noVehicle: { marginTop: 16, gap: 10 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4, borderRadius: 999, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  stepBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  stepVal: { minWidth: 22, textAlign: 'center', fontFamily: fonts.monoBold, fontSize: 15, color: colors.text },
  section: { fontSize: 14, fontWeight: '600', color: colors.muted, marginTop: 26, marginBottom: 10, marginLeft: 2 },
  emptyCart: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, borderRadius: 18, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  card: { padding: 16, borderRadius: 20, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardBorder },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  lineSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lineTitle: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12.5, lineHeight: 18, color: colors.muted },
  mono: { fontFamily: fonts.mono, color: colors.text },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  sumK: { flex: 1, fontSize: 13.5, color: colors.muted },
  sumV: { fontFamily: fonts.mono, fontSize: 13.5, color: colors.text },
  sumTotal: { marginTop: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  totalK: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  totalV: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.text },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  payIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  orderHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orderNo: { fontFamily: fonts.monoBold, fontSize: 15.5, color: colors.text, letterSpacing: 0.6 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.accentSoft },
  statusText: { fontSize: 12, fontWeight: '700', color: colors.accent },
  steps: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 16 },
  stepLine: { flex: 1, height: 2, marginTop: 9, backgroundColor: colors.fillStrong },
  stepDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.fillStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 11, color: colors.muted, marginTop: 4 },
}));

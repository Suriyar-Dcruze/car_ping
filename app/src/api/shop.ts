import { useSyncExternalStore } from 'react';
import { api } from './client';

/** Shop: colourful QR stickers, cash on delivery. Prices are in rupees. */
export type StickerKind = 'vehicle' | 'blank';
export type Swatch = { hex: string; name: string };
export type Catalog = {
  products: { kind: StickerKind; title: string; subtitle: string; price: number }[];
  backgrounds: Swatch[];
  accents: Swatch[];
  delivery: { fee: number; freeFrom: number };
  maxCopies: number;
};
export type OrderStatus = 'placed' | 'printed' | 'shipped' | 'delivered' | 'cancelled';
export type ShipAddress = { name: string; phone: string; line1: string; city: string; state: string; pincode: string };
export type OrderItem = {
  id: string; kind: StickerKind; vehicleId: string | null; registration: string | null; code: string | null; codes: string[];
  quantity: number; background: string; accent: string; unitPrice: number;
};
export type Order = {
  id: string; number: string; status: OrderStatus; paymentMethod: 'cod'; subtotal: number; delivery: number; total: number;
  address: ShipAddress; createdAt: string; statusChangedAt: string; items: OrderItem[];
};

/** A line in the cart: one design (colours + vehicle) and how many copies. */
export type CartLine = {
  key: string; kind: StickerKind; vehicleId?: string; registration?: string; code?: string;
  quantity: number; background: string; accent: string; unitPrice: number;
};

const get = <T,>(path: string) => api<T>(path, { method: 'GET', auth: true });
export const getCatalog = () => get<Catalog>('/api/shop/catalog');
export const getOrders = () => get<{ orders: Order[] }>('/api/shop/orders').then((r) => r.orders);
export const placeOrder = (lines: CartLine[], address: ShipAddress) =>
  api<{ order: Order }>('/api/shop/orders', {
    auth: true,
    body: {
      paymentMethod: 'cod',
      address,
      items: lines.map((l) => ({ kind: l.kind, vehicleId: l.vehicleId, quantity: l.quantity, background: l.background, accent: l.accent })),
    },
  }).then((r) => r.order);
export const cancelOrder = (id: string) => api<{ order: Order }>(`/api/shop/orders/${encodeURIComponent(id)}/cancel`, { auth: true, body: {} }).then((r) => r.order);

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const deliveryFee = (subtotal: number, c: Catalog['delivery']) => (subtotal >= c.freeFrom ? 0 : c.fee);

// ---- cart (kept in memory for the session, shared by the Shop and Checkout screens) ----
let cart: CartLine[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((fn) => fn());
export const cartStore = {
  add(line: Omit<CartLine, 'key'>) {
    // The same design again just adds copies.
    const same = cart.find((l) => l.kind === line.kind && l.vehicleId === line.vehicleId && l.background === line.background && l.accent === line.accent);
    cart = same
      ? cart.map((l) => (l === same ? { ...l, quantity: l.quantity + line.quantity } : l))
      : [...cart, { ...line, key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }];
    emit();
  },
  setQuantity(key: string, quantity: number) {
    cart = quantity <= 0 ? cart.filter((l) => l.key !== key) : cart.map((l) => (l.key === key ? { ...l, quantity } : l));
    emit();
  },
  clear() { cart = []; emit(); },
};
export const useCart = () => useSyncExternalStore((fn) => { subs.add(fn); return () => { subs.delete(fn); }; }, () => cart, () => cart);

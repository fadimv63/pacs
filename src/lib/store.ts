import { useSyncExternalStore } from 'react';
import { FLAVORS, TOPPINGS } from '../data/flavors';
import { FIRST_ORDER_NO, STORAGE_PREFIX } from '../config';
import type { Cart, Draft, Ledger, Line, Order, OrderItem } from '../types';
import { flavorById, linesJars, linesTotal, toppingName, unitPrice } from './pricing';

/*
 * Storage layer. Today this persists to localStorage (same device, tabs stay
 * in sync through the `storage` event). To go multi-device, replace
 * `createStore` for the ledger with a Supabase-backed version that keeps the
 * same get/set/subscribe shape. Nothing else in the app needs to change.
 */

export interface Store<T> {
  get: () => T;
  set: (v: T | ((p: T) => T)) => void;
  subscribe: (cb: () => void) => () => void;
}

function createStore<T>(key: string, fallback: () => T, normalize: (v: unknown) => T): Store<T> {
  const fullKey = `${STORAGE_PREFIX}.${key}`;
  const read = (): T => {
    try {
      const raw = localStorage.getItem(fullKey);
      if (raw) return normalize(JSON.parse(raw));
    } catch {
      /* storage blocked or corrupt: fall through to the default */
    }
    return fallback();
  };
  let value = read();
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((s) => s());
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === fullKey) {
        value = read();
        emit();
      }
    });
  }
  return {
    get: () => value,
    set: (v) => {
      value = typeof v === 'function' ? (v as (p: T) => T)(value) : v;
      try {
        localStorage.setItem(fullKey, JSON.stringify(value));
      } catch {
        /* keep in memory only */
      }
      emit();
    },
    subscribe: (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  };
}

export function useStore<T>(s: Store<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}

// ── Ledger (orders + stock) ─────────────────────────────────
const freshStock = () => Object.fromEntries(FLAVORS.map((f) => [f.id, f.initialStock]));

export const ledgerStore = createStore<Ledger>(
  'ledger',
  () => ({ orders: [], stock: freshStock(), nextNo: FIRST_ORDER_NO }),
  (v) => {
    const o = (v ?? {}) as Partial<Ledger>;
    return {
      orders: Array.isArray(o.orders) ? o.orders : [],
      stock: { ...freshStock(), ...(o.stock ?? {}) },
      nextNo: typeof o.nextNo === 'number' ? o.nextNo : FIRST_ORDER_NO,
    };
  },
);

// ── POS draft ticket ────────────────────────────────────────
export const emptyDraft = (method: Draft['method'] = 'UPI'): Draft => ({
  lines: [],
  name: '',
  phone: '',
  method,
  cash: null,
  upiOk: false,
  upiRef: '',
});

export const draftStore = createStore<Draft>(
  'draft',
  () => emptyDraft(),
  (v) => ({ ...emptyDraft(), ...((v ?? {}) as Partial<Draft>) }),
);

// ── Customer "your order" list ──────────────────────────────
export const cartStore = createStore<Cart>(
  'cart',
  () => ({ lines: [] }),
  (v) => {
    const o = (v ?? {}) as Partial<Cart>;
    return { lines: Array.isArray(o.lines) ? o.lines : [] };
  },
);

// ── Actions ─────────────────────────────────────────────────
export function stockLeft(ledger: Ledger, flavorId: string) {
  return Math.max(0, ledger.stock[flavorId] ?? 0);
}

export function placeOrder(d: Draft): { ok: true; order: Order } | { ok: false; error: string } {
  if (!d.lines.length) return { ok: false, error: 'Ticket is empty.' };
  const ledger = ledgerStore.get();
  const need: Record<string, number> = {};
  d.lines.forEach((l) => (need[l.flavorId] = (need[l.flavorId] ?? 0) + l.qty));
  for (const id of Object.keys(need)) {
    const left = stockLeft(ledger, id);
    if (need[id] > left) {
      return {
        ok: false,
        error: left === 0 ? `${flavorById(id).name} is sold out.` : `Only ${left} ${flavorById(id).name} left.`,
      };
    }
  }
  const items: OrderItem[] = d.lines.map((l) => {
    const unit = unitPrice(l.flavorId, l.size, l.toppings);
    return {
      flavorId: l.flavorId,
      name: flavorById(l.flavorId).name,
      size: l.size,
      sweetness: l.sweetness,
      toppings: l.toppings.map(toppingName),
      qty: l.qty,
      unit,
      total: unit * l.qty,
    };
  });
  const total = linesTotal(d.lines);
  const order: Order = {
    no: ledger.nextNo,
    createdAt: Date.now(),
    name: d.name.trim(),
    phone: d.phone.trim(),
    items,
    jars: linesJars(d.lines),
    method: d.method,
    total,
    cashReceived: d.method === 'Cash' ? d.cash ?? total : null,
    upiRef: d.method === 'UPI' ? d.upiRef.trim() : '',
    status: 'open',
  };
  ledgerStore.set((p) => ({
    orders: [...p.orders, order],
    nextNo: p.nextNo + 1,
    stock: Object.fromEntries(
      Object.entries(p.stock).map(([id, n]) => [id, n - (need[id] ?? 0)]),
    ),
  }));
  return { ok: true, order };
}

export function setOrderStatus(no: number, status: Order['status']) {
  ledgerStore.set((p) => {
    const o = p.orders.find((x) => x.no === no);
    if (!o || o.status === status) return p;
    const stock = { ...p.stock };
    // Voiding gives the jars back; un-voiding takes them again.
    if (status === 'void') o.items.forEach((i) => (stock[i.flavorId] = (stock[i.flavorId] ?? 0) + i.qty));
    if (o.status === 'void') o.items.forEach((i) => (stock[i.flavorId] = (stock[i.flavorId] ?? 0) - i.qty));
    return {
      ...p,
      stock,
      orders: p.orders.map((x) =>
        x.no === no
          ? { ...x, status, collectedAt: status === 'collected' ? Date.now() : undefined }
          : x,
      ),
    };
  });
}

export function markWaSent(no: number) {
  ledgerStore.set((p) => ({ ...p, orders: p.orders.map((o) => (o.no === no ? { ...o, waSent: true } : o)) }));
}

export function setStock(flavorId: string, n: number) {
  ledgerStore.set((p) => ({ ...p, stock: { ...p.stock, [flavorId]: Math.max(0, Math.round(n)) } }));
}

export function resetEverything() {
  ledgerStore.set({ orders: [], stock: freshStock(), nextNo: FIRST_ORDER_NO });
  draftStore.set(emptyDraft());
}

export const knownToppingIds: string[] = TOPPINGS.map((t) => t.id);

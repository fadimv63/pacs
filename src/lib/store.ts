import { STORAGE_PREFIX } from '../config';
import type { Cart, Draft } from '../types';
import type { Mem } from './mem';

/** Local, per-device state (customer cart, POS ticket in progress). Never holds orders. */
function createLocal<T>(key: string, fallback: () => T, normalize: (v: unknown) => T): Mem<T> {
  const fullKey = `${STORAGE_PREFIX}.${key}`;
  const read = (): T => {
    try {
      const raw = localStorage.getItem(fullKey);
      if (raw) return normalize(JSON.parse(raw));
    } catch {
      /* blocked or corrupt: use the default */
    }
    return fallback();
  };
  let value = read();
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((s) => s());
  window.addEventListener('storage', (e) => {
    if (e.key === fullKey) {
      value = read();
      emit();
    }
  });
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

export const emptyDraft = (method: Draft['method'] = 'UPI'): Draft => ({
  lines: [],
  name: '',
  phone: '',
  method,
  cash: null,
  upiOk: false,
  upiRef: '',
  clientId: '',
});

export const draftStore = createLocal<Draft>(
  'draft',
  () => emptyDraft(),
  (v) => {
    const d = { ...emptyDraft(), ...((v ?? {}) as Partial<Draft>) };
    if (!Array.isArray(d.lines)) d.lines = [];
    return d;
  },
);

export const cartStore = createLocal<Cart>(
  'cart',
  () => ({ lines: [] }),
  (v) => {
    const o = (v ?? {}) as Partial<Cart>;
    return { lines: Array.isArray(o.lines) ? o.lines : [] };
  },
);

export const newClientId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 3) | 8).toString(16);
      });

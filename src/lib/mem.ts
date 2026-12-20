import { useSyncExternalStore } from 'react';

export interface Mem<T> {
  get: () => T;
  set: (v: T | ((p: T) => T)) => void;
  subscribe: (cb: () => void) => () => void;
}

/** Tiny in-memory store (React 18+ external store). */
export function mem<T>(init: T): Mem<T> {
  let value = init;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v) => {
      value = typeof v === 'function' ? (v as (p: T) => T)(value) : v;
      subs.forEach((s) => s());
    },
    subscribe: (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  };
}

export function useMem<T>(m: Mem<T>): T {
  return useSyncExternalStore(m.subscribe, m.get, m.get);
}

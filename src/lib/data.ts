import type { Draft, Method, Order, OrderItem, SweetId } from '../types';
import { supabase } from './supabase';
import { mem } from './mem';

export interface ProductRow {
  id: string;
  name: string;
  price: number;
  stock: number;
}

export const productsStore = mem<{ map: Record<string, ProductRow> | null; error: string }>({ map: null, error: '' });
export const ordersStore = mem<{ list: Order[]; loaded: boolean; error: string }>({ list: [], loaded: false, error: '' });

type OrderRow = {
  no: number;
  code: string | null;
  created_at: string;
  customer_name: string;
  phone: string;
  items: { product_id: string; name: string; qty: number; unit: number; total: number; sweetness: SweetId }[];
  jars: number;
  total: number;
  method: Method;
  cash_received: number | null;
  upi_ref: string;
  status: Order['status'];
  collected_at: string | null;
  wa_sent: boolean;
};

function mapOrder(r: OrderRow): Order {
  const items: OrderItem[] = (r.items ?? []).map((i) => ({
    flavorId: i.product_id,
    name: i.name,
    qty: i.qty,
    unit: i.unit,
    total: i.total,
    sweetness: i.sweetness,
  }));
  return {
    no: r.no,
    code: r.code ?? String(r.no),
    createdAt: Date.parse(r.created_at),
    name: r.customer_name,
    phone: r.phone,
    items,
    jars: r.jars,
    method: r.method,
    total: r.total,
    cashReceived: r.cash_received,
    upiRef: r.upi_ref,
    status: r.status,
    collectedAt: r.collected_at ? Date.parse(r.collected_at) : undefined,
    waSent: r.wa_sent,
  };
}

const upsert = (list: Order[], o: Order) =>
  (list.some((x) => x.no === o.no) ? list.map((x) => (x.no === o.no ? o : x)) : [...list, o]).sort((a, b) => a.no - b.no);

const friendly = (e: { message?: string; code?: string } | null): string => {
  const m = e?.message ?? '';
  if (/failed to fetch|network|load failed|timeout/i.test(m)) return 'No connection. Your ticket is saved here. Try again.';
  if (e?.code === '42501' || /not allowed|jwt|permission/i.test(m)) return 'Session expired. Sign in again.';
  return m || 'Something went wrong.';
};

export async function refreshProducts() {
  if (!supabase) return;
  const { data, error } = await supabase.from('products').select('id,name,price,stock').order('sort');
  if (error || !data) {
    productsStore.set((p) => ({ ...p, error: friendly(error) }));
    return;
  }
  productsStore.set({ map: Object.fromEntries((data as ProductRow[]).map((r) => [r.id, r])), error: '' });
}

export async function refreshOrders() {
  if (!supabase) return;
  const { data, error } = await supabase.from('orders').select('*').order('no', { ascending: true }).limit(3000);
  if (error || !data) {
    ordersStore.set((s) => ({ ...s, error: friendly(error) }));
    return;
  }
  ordersStore.set({ list: (data as OrderRow[]).map(mapOrder), loaded: true, error: '' });
}

// ── live updates: realtime events + polling as a safety net ──
let stopCurrent: (() => void) | null = null;

export function stopLive() {
  stopCurrent?.();
  stopCurrent = null;
}

export function startLive(staff: boolean) {
  stopLive();
  if (!supabase) return;
  const sb = supabase;
  let t = 0;
  const kick = () => {
    window.clearTimeout(t);
    t = window.setTimeout(() => {
      void refreshProducts();
      if (staff) void refreshOrders();
    }, 250);
  };
  const channel = sb.channel(staff ? 'crumb-staff' : 'crumb-menu').on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, kick);
  if (staff) channel.on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, kick);
  channel.subscribe();
  const iv = window.setInterval(kick, staff ? 8000 : 20000);
  const vis = () => document.visibilityState === 'visible' && kick();
  document.addEventListener('visibilitychange', vis);
  window.addEventListener('online', kick);
  kick();
  stopCurrent = () => {
    window.clearTimeout(t);
    window.clearInterval(iv);
    document.removeEventListener('visibilitychange', vis);
    window.removeEventListener('online', kick);
    void sb.removeChannel(channel);
  };
}

export function clearStaffData() {
  ordersStore.set({ list: [], loaded: false, error: '' });
}

// ── staff actions (all writes go through the database functions) ──
export async function placeOrderRemote(d: Draft): Promise<{ ok: true; order: Order } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Not connected to the database.' };
  try {
    const { data, error } = await supabase.rpc('place_order', {
      p_client_id: d.clientId,
      p_name: d.name,
      p_phone: d.phone,
      p_method: d.method,
      p_cash: d.method === 'Cash' ? d.cash : null,
      p_upi_ref: d.method === 'UPI' ? d.upiRef : '',
      p_items: d.lines.map((l) => ({ product_id: l.flavorId, qty: l.qty, sweetness: l.sweetness })),
    });
    if (error || !data) return { ok: false, error: friendly(error) };
    const order = mapOrder(data as OrderRow);
    ordersStore.set((s) => ({ ...s, list: upsert(s.list, order) }));
    void refreshProducts();
    return { ok: true, order };
  } catch (e) {
    return { ok: false, error: friendly(e as Error) };
  }
}

/** Returns an error message, or '' on success. Updates the screen straight away and rolls back on failure. */
export async function setStatusRemote(no: number, status: Order['status']): Promise<string> {
  if (!supabase) return 'Not connected to the database.';
  ordersStore.set((s) => ({
    ...s,
    list: s.list.map((o) => (o.no === no ? { ...o, status, collectedAt: status === 'collected' ? Date.now() : undefined } : o)),
  }));
  try {
    const { data, error } = await supabase.rpc('set_order_status', { p_no: no, p_status: status });
    if (error || !data) {
      void refreshOrders();
      return friendly(error);
    }
    const order = mapOrder(data as OrderRow);
    ordersStore.set((s) => ({ ...s, list: upsert(s.list, order) }));
    void refreshProducts();
    return '';
  } catch (e) {
    void refreshOrders();
    return friendly(e as Error);
  }
}

export async function markWaSentRemote(no: number) {
  if (!supabase) return;
  ordersStore.set((s) => ({ ...s, list: s.list.map((o) => (o.no === no ? { ...o, waSent: true } : o)) }));
  await supabase.rpc('mark_wa_sent', { p_no: no });
}

export async function setStockRemote(id: string, n: number): Promise<string> {
  if (!supabase) return 'Not connected to the database.';
  const qty = Math.max(0, Math.min(9999, Math.round(n)));
  productsStore.set((s) => (s.map && s.map[id] ? { ...s, map: { ...s.map, [id]: { ...s.map[id], stock: qty } } } : s));
  const { data, error } = await supabase.from('products').update({ stock: qty }).eq('id', id).select('id');
  if (error || !data?.length) {
    void refreshProducts();
    return friendly(error) || 'Could not change stock.';
  }
  return '';
}

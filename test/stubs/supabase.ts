// TEST-ONLY in-memory fake of the parts of supabase-js that CRUMB uses. Never shipped.
type Json = Record<string, any>;
const KEY = 'fake.session';
const db: { products: Json[]; orders: Json[]; seq: number; ids: Record<string, number> } = {
  products: [
    { id: 'chocolate', name: 'Chocolate', price: 90, stock: 40, sort: 1 },
    { id: 'redvelvet', name: 'Red Velvet', price: 90, stock: 40, sort: 2 },
  ],
  orders: [],
  seq: 101,
  ids: {},
};
(window as any).__db = db;
const listeners = new Set<(e: string, s: any) => void>();
const loadSession = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
};
const emit = (e: string, s: any) => listeners.forEach((l) => l(e, s));
const staff = { user: { app_metadata: { role: 'staff' } } };
const isStaff = () => !!loadSession();

const q = (rows: () => Json[] | { error: any }) => {
  const o: any = {
    order: () => o,
    limit: () => o,
    select: () => o,
    eq: (_c: string, v: any) => ((o._eq = v), o),
    update: (patch: Json) => ((o._patch = patch), o),
    then: (res: any, rej: any) => {
      try {
        if (o._patch) {
          const hit = db.products.filter((p) => p.id === o._eq);
          if (!isStaff()) return res({ data: [], error: null });
          hit.forEach((p) => Object.assign(p, o._patch));
          return res({ data: hit.map((p) => ({ id: p.id })), error: null });
        }
        const r = rows();
        res(Array.isArray(r) ? { data: JSON.parse(JSON.stringify(r)), error: null } : { data: null, error: r.error });
      } catch (e) {
        rej(e);
      }
    },
  };
  return o;
};

const rpc = async (fn: string, a: Json) => {
  if (!isStaff()) return { data: null, error: { message: 'Not allowed', code: '42501' } };
  if (fn === 'place_order') {
    if (db.ids[a.p_client_id]) return { data: db.orders.find((o) => o.no === db.ids[a.p_client_id]), error: null };
    if ((window as any).__failNext) {
      (window as any).__failNext = false;
      return { data: null, error: { message: 'Failed to fetch' } };
    }
    if (!a.p_items.length) return { data: null, error: { message: 'Add at least one jar' } };
    let total = 0;
    let jars = 0;
    const items: Json[] = [];
    for (const it of a.p_items) {
      const p = db.products.find((x) => x.id === it.product_id);
      if (!p) return { data: null, error: { message: 'Unknown item' } };
      if (p.stock < it.qty) return { data: null, error: { message: `${p.name} has only ${p.stock} left` } };
      items.push({ product_id: p.id, name: p.name, qty: it.qty, unit: p.price, total: p.price * it.qty, sweetness: it.sweetness });
      total += p.price * it.qty;
      jars += it.qty;
    }
    if (a.p_method === 'Cash' && a.p_cash != null && a.p_cash < total) return { data: null, error: { message: 'Cash received is less than the total' } };
    for (const it of a.p_items) db.products.find((x) => x.id === it.product_id)!.stock -= it.qty;
    const digits = String(a.p_phone || '').replace(/\D/g, '');
    const o = {
      no: db.seq++, client_id: a.p_client_id, created_at: new Date().toISOString(), customer_name: String(a.p_name || '').trim(),
      phone: digits ? (digits.length === 10 ? '+91' + digits : '+' + digits) : '', items, jars, total, method: a.p_method,
      cash_received: a.p_cash, upi_ref: a.p_upi_ref || '', status: 'open', collected_at: null, wa_sent: false,
    };
    db.orders.push(o);
    db.ids[a.p_client_id] = o.no;
    return { data: o, error: null };
  }
  if (fn === 'set_order_status') {
    const o = db.orders.find((x) => x.no === a.p_no);
    if (!o) return { data: null, error: { message: 'Order not found' } };
    if (a.p_status === 'void' && o.status !== 'void') o.items.forEach((i: Json) => (db.products.find((p) => p.id === i.product_id)!.stock += i.qty));
    if (a.p_status !== 'void' && o.status === 'void') o.items.forEach((i: Json) => (db.products.find((p) => p.id === i.product_id)!.stock -= i.qty));
    o.status = a.p_status;
    o.collected_at = a.p_status === 'collected' ? new Date().toISOString() : null;
    return { data: o, error: null };
  }
  if (fn === 'mark_wa_sent') {
    const o = db.orders.find((x) => x.no === a.p_no);
    if (o) o.wa_sent = true;
    return { data: true, error: null };
  }
  return { data: null, error: { message: 'unknown' } };
};

export const createClient = (_u: string, _k: string) => ({
  auth: {
    getSession: async () => ({ data: { session: loadSession() } }),
    onAuthStateChange: (cb: any) => {
      listeners.add(cb);
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
    },
    signInWithPassword: async ({ password }: Json) => {
      if (password !== 'test1234') return { error: { status: 400, message: 'Invalid login credentials' } };
      sessionStorage.setItem(KEY, JSON.stringify(staff));
      emit('SIGNED_IN', staff);
      return { error: null };
    },
    signOut: async () => {
      sessionStorage.removeItem(KEY);
      emit('SIGNED_OUT', null);
      return { error: null };
    },
  },
  from: (t: string) => q(() => (t === 'orders' ? (isStaff() ? db.orders : { error: { message: 'denied', code: '42501' } }) : db.products)),
  rpc,
  channel: () => {
    const c: any = { on: () => c, subscribe: () => c };
    return c;
  },
  removeChannel: async () => undefined,
});

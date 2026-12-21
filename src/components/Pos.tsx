import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { BRAND, UPI, WHATSAPP } from '../config';
import { FLAVORS, SWEETNESS } from '../data/flavors';
import type { Flavor } from '../data/flavors';
import type { Draft, Line, Order, SweetId } from '../types';
import { draftStore, emptyDraft, newClientId } from '../lib/store';
import { useMem } from '../lib/mem';
import { Link } from '../lib/router';
import { signOut } from '../lib/auth';
import {
  markWaSentRemote,
  ordersStore,
  placeOrderRemote,
  productsStore,
  refreshOrders,
  refreshProducts,
  setStatusRemote,
  setStockRemote,
  startLive,
  stopLive,
} from '../lib/data';
import {
  addLine,
  changeQty,
  dayKey,
  flavorById,
  fmt,
  linesJars,
  linesTotal,
  makeLine,
  normalizePhone,
  priceOf,
  stockOf,
  sweetLabel,
  timeStr,
  waLink,
} from '../lib/pricing';
import { Check, ConfirmButton, Segmented, Sheet, Stepper, Toast, useMedia, useToast } from './ui';
import { JarArt } from './JarArt';

const flavorVars = (f: Flavor) =>
  ({ '--tile-bg': f.theme.bg, '--tile-fg': f.theme.fg, '--tile-accent': f.theme.accent }) as CSSProperties;

function useNow(ms: number) {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setN(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return n;
}

const todays = (orders: Order[]) => {
  const k = dayKey(Date.now());
  return orders.filter((o) => dayKey(o.createdAt) === k);
};

const itemsText = (o: Order) => o.items.map((i) => `${i.qty}× ${i.name}`).join(', ');
const itemMeta = (sw: SweetId) => (sw === 'standard' ? '' : `${sweetLabel(sw)} sweetness`);

/** Jars still available to put on the ticket: database stock minus what is already on it. */
const leftFor = (flavorId: string, lines: Line[]) => {
  const s = stockOf(flavorId);
  const inTicket = lines.filter((l) => l.flavorId === flavorId).reduce((a, l) => a + l.qty, 0);
  return s === null ? 99 - inTicket : s - inTicket;
};

function useConn() {
  const o = useMem(ordersStore);
  const p = useMem(productsStore);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const a = () => setOnline(true);
    const b = () => setOnline(false);
    window.addEventListener('online', a);
    window.addEventListener('offline', b);
    return () => {
      window.removeEventListener('online', a);
      window.removeEventListener('offline', b);
    };
  }, []);
  if (!online) return { ok: false, label: 'Offline' };
  if (o.error || p.error) return { ok: false, label: 'Sync problem' };
  if (!o.loaded) return { ok: false, label: 'Connecting…' };
  return { ok: true, label: 'Live' };
}

/* ═════════════════ SHELL ═════════════════ */
export default function PosShell({ tab }: { tab: 'counter' | 'collect' }) {
  const ledger = useMem(ordersStore);
  useMem(productsStore);
  const conn = useConn();
  const [summary, setSummary] = useState(false);
  useEffect(() => {
    startLive(true);
    return stopLive;
  }, []);
  const day = todays(ledger.list).filter((o) => o.status !== 'void');
  const revenue = day.reduce((a, o) => a + o.total, 0);
  const jars = day.reduce((a, o) => a + o.jars, 0);
  const open = ledger.list.filter((o) => o.status === 'open').length;

  return (
    <div className="pos">
      <header className="pos-head">
        <div className="pos-brand">
          <Link to="/pos" className="brand">{BRAND.name}</Link>
          <span className="micro">POS</span>
        </div>
        <nav className="pos-tabs" aria-label="POS screens">
          <Link to="/pos" aria-current={tab === 'counter' ? 'page' : undefined}>Counter</Link>
          <Link to="/collect" aria-current={tab === 'collect' ? 'page' : undefined}>
            Collect{open > 0 && <b className="num badge">{open}</b>}
          </Link>
        </nav>
        <span className="conn" data-ok={conn.ok} role="status">
          <i aria-hidden="true" />
          {conn.label}
        </span>
      </header>

      <button type="button" className="strip" onClick={() => setSummary(true)} aria-label="Open today's summary">
        <span className="micro">TODAY</span>
        <b className="num">{fmt(revenue)}</b>
        <span className="num">{jars} jars</span>
        <span className="num">{day.length} orders</span>
        <span className="strip-go" aria-hidden="true">Summary ›</span>
      </button>

      {tab === 'counter' ? <Counter /> : <Collect />}

      <Sheet open={summary} onClose={() => setSummary(false)} title="Today" className="sheet-dark sheet-wide">
        <Summary />
      </Sheet>
    </div>
  );
}

/* ═════════════════ COUNTER ═════════════════ */
function Counter() {
  const draft = useMem(draftStore);
  useMem(productsStore);
  const ledger = useMem(ordersStore);
  const [sweet, setSweet] = useState<SweetId>('standard');
  const [ticketOpen, setTicketOpen] = useState(false);
  const [done, setDone] = useState<Order | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();
  const mobile = useMedia('(max-width: 899px)');

  const total = linesTotal(draft.lines);
  const jars = linesJars(draft.lines);
  // any edit to the ticket starts a new idempotency key; a retry of the same ticket reuses it
  const setDraft = (p: Partial<Draft>) => draftStore.set((d) => ({ ...d, ...p, clientId: '' }));
  const qtyOf = (id: string) => draft.lines.filter((l) => l.flavorId === id).reduce((a, l) => a + l.qty, 0);

  const add = (f: Flavor) => {
    if (leftFor(f.id, draft.lines) <= 0) {
      showToast(`${f.name} is out of stock`);
      return;
    }
    draftStore.set((d) => ({ ...d, lines: addLine(d.lines, makeLine(f.id, sweet, 1)), clientId: '' }));
    setSweet('standard');
    setErr('');
    navigator.vibrate?.(8);
  };

  const complete = async () => {
    if (busy) return;
    setBusy(true);
    setErr('');
    const id = draft.clientId || newClientId();
    if (!draft.clientId) draftStore.set((d) => ({ ...d, clientId: id }));
    const r = await placeOrderRemote({ ...draft, clientId: id });
    setBusy(false);
    if (!r.ok) {
      setErr(r.error);
      return;
    }
    draftStore.set(emptyDraft(draft.method));
    setTicketOpen(false);
    setDone(r.order);
  };

  const ticket = (
    <Ticket draft={draft} total={total} jars={jars} err={err} busy={busy} onChange={setDraft} onComplete={complete} />
  );

  return (
    <main className="counter">
      <section className="tiles-col" aria-label="Flavors">
        <div className="mods" aria-label="Sweetness for the next jar">
          <div className="mods-row">
            <span className="micro">NEXT JAR</span>
            <Segmented<SweetId>
              small
              label="Sweetness"
              value={sweet}
              onChange={setSweet}
              options={SWEETNESS.map((s) => ({ value: s.id, label: s.label }))}
            />
            {sweet !== 'standard' && (
              <button type="button" className="link" onClick={() => setSweet('standard')}>
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="tiles">
          {FLAVORS.map((f) => {
            const left = leftFor(f.id, draft.lines);
            const inTicket = qtyOf(f.id);
            return (
              <article key={f.id} className="tile" style={flavorVars(f)} data-out={left <= 0}>
                <button type="button" className="tile-main" disabled={left <= 0} onClick={() => add(f)} aria-label={`Add ${f.name}`}>
                  <span className="tile-jar" aria-hidden="true"><JarArt f={f} /></span>
                  <span className="tile-info">
                    <span className="num tile-no">{f.no}</span>
                    <span className="serif tile-name">{f.name}</span>
                    <span className="tile-meta">
                      <b className="num">{fmt(priceOf(f.id))}</b>
                      <i className="num" data-low={left > 0 && left <= 5}>
                        {left <= 0 ? 'SOLD OUT' : stockOf(f.id) === null ? '' : `${left} left`}
                      </i>
                    </span>
                  </span>
                  {inTicket > 0 && <span className="num tile-qty">{inTicket}</span>}
                  <span className="tile-plus" aria-hidden="true">{left <= 0 ? '' : '+'}</span>
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {!mobile && <aside className="ticket" aria-label="Ticket">{ticket}</aside>}

      {mobile && (
        <>
          <button type="button" className="mbar" onClick={() => setTicketOpen(true)} aria-label="Open ticket">
            <span><b className="num">{jars}</b> {jars === 1 ? 'jar' : 'jars'}</span>
            <strong className="num">{fmt(total)}</strong>
            <span className="mbar-go">VIEW TICKET ›</span>
          </button>
          <Sheet open={ticketOpen} onClose={() => setTicketOpen(false)} title="Ticket" className="sheet-dark sheet-tall">
            {ticket}
          </Sheet>
        </>
      )}

      <Sheet open={!!done} onClose={() => setDone(null)} title="Order logged" className="sheet-dark">
        {done && <Done order={done} onNew={() => setDone(null)} />}
      </Sheet>

      <Toast msg={toast} style={{ bottom: mobile ? 84 : 24 }} />
    </main>
  );
}

/* ═════════════════ TICKET ═════════════════ */
function Ticket({
  draft,
  total,
  jars,
  err,
  busy,
  onChange,
  onComplete,
}: {
  draft: Draft;
  total: number;
  jars: number;
  err: string;
  busy: boolean;
  onChange: (p: Partial<Draft>) => void;
  onComplete: () => void;
}) {
  const received = draft.cash ?? total;
  const change = received - total;
  const cashShort = draft.method === 'Cash' && change < 0;
  const upiBlocked = draft.method === 'UPI' && !draft.upiOk;
  const phoneBad = draft.phone.trim() !== '' && !normalizePhone(draft.phone);
  const blocked = !draft.lines.length || cashShort || upiBlocked || busy;

  return (
    <div className="ticket-in">
      <div className="ticket-top">
        <span className="micro">TICKET</span>
        <b className="big">ID on save</b>
      </div>

      {!draft.lines.length ? (
        <p className="empty">Tap a flavor to start the ticket.</p>
      ) : (
        <ul className="tlines">
          {draft.lines.map((l: Line) => {
            const f = flavorById(l.flavorId);
            return (
              <li key={l.key}>
                <div className="tl-main">
                  <b className="serif">{f.name}</b>
                  <small>{itemMeta(l.sweetness)}</small>
                </div>
                <Stepper
                  label={`${f.name} quantity`}
                  value={l.qty}
                  min={0}
                  max={l.qty + Math.max(0, leftFor(l.flavorId, draft.lines))}
                  onChange={(n) => onChange({ lines: changeQty(draft.lines, l.key, n - l.qty) })}
                />
                <span className="num lt">{fmt(priceOf(l.flavorId) * l.qty)}</span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="tfields">
        <label className="fld">
          <span className="micro">NAME</span>
          <input
            className="field"
            value={draft.name}
            maxLength={40}
            autoComplete="off"
            placeholder="Optional"
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </label>
        <label className="fld">
          <span className="micro">WHATSAPP NUMBER</span>
          <input
            className="field num"
            value={draft.phone}
            inputMode="tel"
            autoComplete="off"
            maxLength={20}
            placeholder="Optional · 10 digits"
            aria-invalid={phoneBad}
            onChange={(e) => onChange({ phone: e.target.value })}
          />
          {phoneBad && <small className="warn">That number looks incomplete.</small>}
        </label>
      </div>

      <div className="pay">
        <span className="micro">PAYMENT</span>
        <Segmented<Draft['method']>
          label="Payment mode"
          value={draft.method}
          onChange={(m) => onChange({ method: m, cash: null, upiOk: false })}
          options={[
            { value: 'UPI', label: 'UPI' },
            { value: 'Cash', label: 'Cash' },
          ]}
        />
        {draft.method === 'Cash' ? (
          <div className="cash">
            <div className="quick">
              <button type="button" className="pill-btn" data-on={draft.cash === null} onClick={() => onChange({ cash: null })}>
                Exact
              </button>
              {[200, 500].map((v) => (
                <button key={v} type="button" className="pill-btn" data-on={draft.cash === v} onClick={() => onChange({ cash: v })}>
                  <span className="num">{fmt(v)}</span>
                </button>
              ))}
              <input
                className="field num cash-in"
                inputMode="numeric"
                aria-label="Cash received"
                placeholder="Other"
                maxLength={6}
                value={draft.cash !== null ? String(draft.cash) : ''}
                onChange={(e) => {
                  const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
                  onChange({ cash: Number.isFinite(n) ? n : null });
                }}
              />
            </div>
            <div className="change num" data-bad={cashShort}>
              {cashShort ? `Short ${fmt(-change)}` : `Change due ${fmt(change)}`}
            </div>
          </div>
        ) : (
          <div className="upi">
            <p>
              Pay to <b className="num">{UPI.id}</b> <small>({UPI.payee})</small>
            </p>
            <Check checked={draft.upiOk} onChange={(v) => onChange({ upiOk: v })}>
              Payment received in my UPI app
            </Check>
            <input
              className="field num"
              inputMode="numeric"
              maxLength={4}
              placeholder="Last 4 of UPI ref (optional)"
              aria-label="Last 4 digits of UPI reference"
              value={draft.upiRef}
              onChange={(e) => onChange({ upiRef: e.target.value.replace(/\D/g, '') })}
            />
          </div>
        )}
      </div>

      {err && <p className="warn" role="alert">{err}</p>}

      <div className="ttotal">
        <span>{jars} {jars === 1 ? 'jar' : 'jars'}</span>
        <strong className="num">{fmt(total)}</strong>
      </div>
      <button type="button" className="btn btn-primary btn-lg" disabled={blocked} onClick={onComplete}>
        {busy ? 'SAVING…' : 'COMPLETE & LOG SALE'}
      </button>
      {draft.lines.length > 0 && !busy && (
        <button type="button" className="link center" onClick={() => onChange({ lines: [] })}>
          Clear ticket
        </button>
      )}
    </div>
  );
}

function Done({ order, onNew }: { order: Order; onNew: () => void }) {
  const link = waLink(
    order.phone,
    WHATSAPP.message({ code: order.code, name: order.name, items: itemsText(order), total: fmt(order.total) }),
  );
  return (
    <div className="done">
      <span className="micro">ORDER ID</span>
      <b className="num huge">#{order.code}</b>
      <p className="done-name serif">{order.name || 'Guest'}</p>
      <p className="done-items">{itemsText(order)}</p>
      <p className="num done-total">{fmt(order.total)} · {order.method}</p>
      {link ? (
        <a
          className="btn btn-wa"
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void markWaSentRemote(order.no)}
        >
          Send on WhatsApp
        </a>
      ) : (
        <p className="muted">No WhatsApp number added, so the message is skipped.</p>
      )}
      <button type="button" className="btn btn-primary btn-lg" onClick={onNew}>
        NEW ORDER
      </button>
    </div>
  );
}

/* ═════════════════ COLLECT ═════════════════ */
function Collect() {
  const ledger = useMem(ordersStore);
  const now = useNow(20000);
  const [toast, showToast] = useToast();
  const setStatus = async (no: number, st: Order['status']) => {
    const e = await setStatusRemote(no, st);
    if (e) showToast(e);
  };
  const [q, setQ] = useState('');
  const open = ledger.list.filter((o) => o.status === 'open').sort((a, b) => a.createdAt - b.createdAt);
  const shown = q ? open.filter((o) => o.code.includes(q)) : open;
  const done = todays(ledger.list)
    .filter((o) => o.status === 'collected')
    .sort((a, b) => (b.collectedAt ?? 0) - (a.collectedAt ?? 0))
    .slice(0, 8);

  const toHand = useMemo(() => {
    const m: Record<string, number> = {};
    open.forEach((o) => o.items.forEach((i) => (m[i.flavorId] = (m[i.flavorId] ?? 0) + i.qty)));
    return m;
  }, [open]);

  return (
    <main className="collect">
      <div className="collect-top">
        <h1 className="mega small">COLLECTION</h1>
        <div className="tohand">
          <span className="micro">TO HAND OVER</span>
          {FLAVORS.map((f) => (
            <span key={f.id} className="num chip" style={{ background: f.theme.bg, color: f.theme.fg }}>
              {f.watermark} · {toHand[f.id] ?? 0}
            </span>
          ))}
        </div>
      </div>

      <label className="findbox">
        <span className="micro">FIND BY ORDER ID</span>
        <input
          className="field num"
          inputMode="numeric"
          maxLength={4}
          placeholder="4 digits"
          aria-label="Find order by ID"
          value={q}
          onChange={(e) => setQ(e.target.value.replace(/\D/g, ''))}
        />
      </label>

      {!shown.length ? (
        <p className="empty big-empty">{q ? `No open order with ID ${q}.` : 'No open orders. New orders from the counter show up here.'}</p>
      ) : (
        <div className="ocards">
          {shown.map((o) => {
            const mins = Math.max(0, Math.floor((now - o.createdAt) / 60000));
            return (
              <article key={o.no} className="ocard" data-late={mins >= 10}>
                <div className="ocard-top">
                  <b className="num ono">#{o.code}</b>
                  <span className="num age">{mins < 1 ? 'just now' : `${mins} min`}</span>
                </div>
                <p className="serif oname">{o.name || 'Guest'}</p>
                <ul className="oitems">
                  {o.items.map((i, k) => (
                    <li key={k}>
                      <b className="num">{i.qty}×</b>
                      <span>
                        {i.name}
                        <small>{itemMeta(i.sweetness)}</small>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="ocard-foot">
                  <span className="num">{fmt(o.total)} · {o.method}</span>
                  <button type="button" className="btn btn-primary" onClick={() => void setStatus(o.no, 'collected')}>
                    HAND OVER · DONE
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {done.length > 0 && (
        <section className="recent">
          <span className="micro">RECENTLY HANDED OVER</span>
          <ul>
            {done.map((o) => (
              <li key={o.no}>
                <b className="num">#{o.code}</b>
                <span>{o.name || 'Guest'} · {itemsText(o)}</span>
                <span className="num">{o.collectedAt ? timeStr(o.collectedAt) : ''}</span>
                <button type="button" className="link" onClick={() => void setStatus(o.no, 'open')}>Undo</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Toast msg={toast} style={{ bottom: 24 }} />
    </main>
  );
}

/* ═════════════════ SUMMARY ═════════════════ */
function csvCell(v: string | number) {
  let s = String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvText(orders: Order[]) {
  const head = ['Order ID', 'Seq', 'Date', 'Time', 'Name', 'Phone', 'Items', 'Jars', 'Payment', 'Total (INR)', 'Status', 'UPI ref'];
  const rows = orders.map((o) => [
    o.code,
    o.no,
    dayKey(o.createdAt),
    timeStr(o.createdAt),
    o.name,
    o.phone,
    itemsText(o),
    o.jars,
    o.method,
    o.total,
    o.status,
    o.upiRef,
  ]);
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

function exportCsv(orders: Order[]) {
  const csv = csvText(orders);
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${BRAND.name.toLowerCase()}-sales-${dayKey(Date.now())}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Summary() {
  const ledger = useMem(ordersStore);
  useMem(productsStore);
  const [msg, setMsg] = useState('');
  const run = async (p: Promise<string>) => setMsg(await p);
  const all = todays(ledger.list).sort((a, b) => b.createdAt - a.createdAt);
  const live = all.filter((o) => o.status !== 'void');
  const revenue = live.reduce((a, o) => a + o.total, 0);
  const jars = live.reduce((a, o) => a + o.jars, 0);
  const upi = live.filter((o) => o.method === 'UPI').reduce((a, o) => a + o.total, 0);
  const cash = revenue - upi;
  const upiPct = revenue ? Math.round((upi / revenue) * 100) : 0;
  const byFlavor = FLAVORS.map((f) => {
    const items = live.flatMap((o) => o.items).filter((i) => i.flavorId === f.id);
    return { f, qty: items.reduce((a, i) => a + i.qty, 0), rev: items.reduce((a, i) => a + i.total, 0) };
  });
  const maxQty = Math.max(1, ...byFlavor.map((b) => b.qty));
  const last = live[0];
  const [copied, setCopied] = useState(false);
  const copyCsv = async () => {
    try {
      await navigator.clipboard.writeText(csvText(all));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the download button is the fallback */
    }
  };

  return (
    <div className="summary">
      {(msg || ledger.error) && <p className="warn" role="alert">{msg || ledger.error}</p>}
      <div className="kpis">
        <div><span className="micro">REVENUE</span><b className="num">{fmt(revenue)}</b></div>
        <div><span className="micro">JARS SOLD</span><b className="num">{jars}</b></div>
        <div><span className="micro">ORDERS</span><b className="num">{live.length}</b></div>
      </div>

      <section>
        <span className="micro">UPI VS CASH</span>
        <div className="split" role="img" aria-label={`UPI ${upiPct} percent, cash ${100 - upiPct} percent`}>
          <i style={{ width: `${revenue ? upiPct : 50}%` }} />
        </div>
        <div className="split-l num">
          <span>UPI {fmt(upi)} · {upiPct}%</span>
          <span>Cash {fmt(cash)} · {revenue ? 100 - upiPct : 0}%</span>
        </div>
      </section>

      <section>
        <span className="micro">FLAVOR BREAKDOWN</span>
        <ul className="fb">
          {byFlavor.map(({ f, qty, rev }) => (
            <li key={f.id}>
              <span>{f.name}</span>
              <span className="num">{qty} · {fmt(rev)}</span>
              <div className="bar"><i style={{ width: `${(qty / maxQty) * 100}%`, background: f.theme.accent }} /></div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <span className="micro">STOCK (JARS LEFT)</span>
        <ul className="stock">
          {FLAVORS.map((f) => (
            <li key={f.id}>
              <span>{f.name}</span>
              <Stepper label={`${f.name} stock`} min={0} max={999} value={stockOf(f.id) ?? 0} onChange={(n) => void run(setStockRemote(f.id, n))} />
              <button type="button" className="link" onClick={() => void run(setStockRemote(f.id, 0))}>Sold out</button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <div className="sec-row">
          <span className="micro">RECENT ORDERS</span>
          <ConfirmButton disabled={!last} onConfirm={() => last && void run(setStatusRemote(last.no, 'void'))} confirmLabel="Tap again to void">
            Void last order
          </ConfirmButton>
        </div>
        {!all.length ? (
          <p className="empty">No orders yet today.</p>
        ) : (
          <ul className="recent-list">
            {all.map((o) => {
              const link = waLink(o.phone, WHATSAPP.message({ code: o.code, name: o.name, items: itemsText(o), total: fmt(o.total) }));
              return (
                <li key={o.no} data-void={o.status === 'void'}>
                  <b className="num">#{o.code}</b>
                  <div>
                    <span>{o.name || 'Guest'} · {itemsText(o)}</span>
                    <small className="num">{timeStr(o.createdAt)} · {o.method} · {o.status}{o.waSent ? ' · WhatsApp sent' : ''}</small>
                  </div>
                  <span className="num">{fmt(o.total)}</span>
                  <div className="row-actions">
                    {link && o.status !== 'void' && (
                      <a className="link" href={link} target="_blank" rel="noopener noreferrer" onClick={() => void markWaSentRemote(o.no)}>WhatsApp</a>
                    )}
                    {o.status === 'void' ? (
                      <button type="button" className="link" onClick={() => void run(setStatusRemote(o.no, 'open'))}>Restore</button>
                    ) : (
                      <ConfirmButton className="link-danger" confirmLabel="Void?" onConfirm={() => void run(setStatusRemote(o.no, 'void'))}>
                        Void
                      </ConfirmButton>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="sum-foot">
        <button type="button" className="btn btn-primary" disabled={!all.length} onClick={() => exportCsv(all)}>
          Export CSV
        </button>
        <button type="button" className="btn btn-ghost" disabled={!all.length} onClick={copyCsv}>
          {copied ? 'Copied' : 'Copy CSV'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => void Promise.all([refreshOrders(), refreshProducts()])}>
          Refresh
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </div>
  );
}

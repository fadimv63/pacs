import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { BRAND, STALL } from '../config';
import { CATEGORIES, FLAVORS } from '../data/flavors';
import type { Flavor } from '../data/flavors';
import { cartStore, ledgerStore, stockLeft, useStore } from '../lib/store';
import {
  addLine,
  changeQty,
  flavorById,
  fmt,
  linesJars,
  linesTotal,
  lineMeta,
  makeLine,
  toppingName,
  unitPrice,
} from '../lib/pricing';
import { GarnishShape, JarArt } from './JarArt';
import { Customizer, defaultSel } from './Customizer';
import type { Sel } from './Customizer';
import { Reveal, Sheet, Stepper, Toast, prefersReducedMotion, useMedia, useToast } from './ui';

const themeVars = (f: Flavor) =>
  ({
    '--bg': f.theme.bg,
    '--fg': f.theme.fg,
    '--accent': f.theme.accent,
    '--on-accent': f.theme.onAccent,
  }) as CSSProperties;

const scrollToId = (id: string) =>
  document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });

export default function MenuPage() {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const [sel, setSel] = useState<Sel>(defaultSel);
  const [sheet, setSheet] = useState<null | 'custom' | 'order' | 'nav' | 'search'>(null);
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('ALL');
  const [toast, showToast] = useToast();
  const [navMode, setNavMode] = useState<NavMode>('hero');
  const [active, setActive] = useState('showcase');
  const [out, setOut] = useState<{ f: Flavor; dir: number } | null>(null);
  const prevIdx = useRef(0);
  const outTimer = useRef(0);
  const heroRef = useRef<HTMLElement>(null);
  const wide = useMedia('(min-width: 900px)');

  const cart = useStore(cartStore);
  const ledger = useStore(ledgerStore);
  const f = FLAVORS[idx];
  const left = stockLeft(ledger, f.id);
  const cartJars = linesJars(cart.lines);

  const go = useCallback((delta: number) => {
    setDir(delta >= 0 ? 1 : -1);
    setIdx((i) => (i + delta + FLAVORS.length) % FLAVORS.length);
  }, []);
  const pick = (i: number) => {
    setDir(i >= idx ? 1 : -1);
    setIdx(i);
  };

  // keep the previous flavor on stage while it animates out
  useEffect(() => {
    if (prevIdx.current === idx) return;
    const prev = FLAVORS[prevIdx.current];
    prevIdx.current = idx;
    setOut({ f: prev, dir });
    window.clearTimeout(outTimer.current);
    outTimer.current = window.setTimeout(() => setOut(null), 600);
  }, [idx, dir]);
  useEffect(() => () => window.clearTimeout(outTimer.current), []);

  // keyboard ← →
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet) return;
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, sheet]);

  // parallax (pointer + scroll) and nav mode
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const reduce = prefersReducedMotion();
    let raf = 0;
    const update = () => {
      raf = 0;
      const sy = Math.min(1, Math.max(0, window.scrollY / window.innerHeight));
      if (!reduce) hero.style.setProperty('--sy', String(sy));
      let mode: NavMode = 'hero';
      let act = 'showcase';
      const probeNav = 32;
      const probeLink = window.innerHeight * 0.4;
      (['showcase', 'menu', 'story'] as const).forEach((id) => {
        const r = document.getElementById(id)?.getBoundingClientRect();
        if (!r) return;
        if (r.top <= probeNav && r.bottom > probeNav) mode = id === 'showcase' ? 'hero' : id === 'menu' ? 'paper' : 'dark';
        if (r.top <= probeLink && r.bottom > probeLink) act = id;
      });
      const ft = document.querySelector('.foot')?.getBoundingClientRect();
      if (ft && ft.top <= probeNav) mode = 'dark';
      if (ft && ft.top <= probeLink) act = 'story';
      setNavMode(mode);
      setActive(act);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onMove = (e: PointerEvent) => {
      if (reduce || e.pointerType !== 'mouse') return;
      const r = hero.getBoundingClientRect();
      hero.style.setProperty('--mx', String(((e.clientX - r.left) / r.width - 0.5) * 2));
      hero.style.setProperty('--my', String(((e.clientY - r.top) / r.height - 0.5) * 2));
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    hero.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('scroll', onScroll);
      hero.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // swipe / drag
  const drag = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.no-swipe')) return;
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
  };

  const addToOrder = (flavor: Flavor, s: Sel) => {
    const lf = stockLeft(ledgerStore.get(), flavor.id);
    const inCart = cart.lines.filter((l) => l.flavorId === flavor.id).reduce((a, l) => a + l.qty, 0);
    if (inCart + s.qty > lf) {
      showToast(lf === 0 ? `${flavor.name} is sold out` : `Only ${lf} ${flavor.name} left`);
      return;
    }
    cartStore.set((c) => ({ lines: addLine(c.lines, makeLine(flavor.id, s.size, s.sweet, s.tops, s.qty)) }));
    showToast(s.qty > 1 ? `${s.qty} × ${flavor.name} added to order` : `${flavor.name} added to order`);
    setSel((p) => ({ ...p, qty: 1 }));
    setSheet(null);
  };

  const visible = useMemo(() => FLAVORS.filter((x) => cat === 'ALL' || x.category === cat), [cat]);

  return (
    <div className="menu">
      <Nav
        f={f}
        mode={navMode}
        active={active}
        qty={cartJars}
        onOrder={() => setSheet('order')}
        onMenu={() => setSheet('nav')}
        onSearch={() => setSheet('search')}
      />

      {/* ───────── HERO ───────── */}
      <section
        id="showcase"
        ref={heroRef}
        className="hero"
        style={themeVars(f)}
        onPointerDown={onDown}
        onPointerUp={onUp}
        aria-roledescription="carousel"
        aria-label="Flavors"
      >
        {out && (
          <div className="hero-wm out" key={`wmo-${out.f.id}`} aria-hidden="true" style={{ '--dir': out.dir } as CSSProperties}>
            {out.f.watermark}
          </div>
        )}
        <div className="hero-wm" key={`wm-${f.id}`} aria-hidden="true" style={{ '--dir': dir } as CSSProperties}>
          {f.watermark}
        </div>

        <div className="hero-grid">
          <div className="hero-copy" key={`copy-${f.id}`} style={{ '--dir': dir } as CSSProperties}>
            <div className="hero-index num">
              <span>{f.no}</span>
              <i />
              <span>{String(FLAVORS.length).padStart(2, '0')}</span>
              <em>{BRAND.seasonTag}</em>
            </div>
            <h1 className="hero-title">{f.name}</h1>
            <p className="hero-tag">{f.tagline}</p>
            <p className="hero-desc">{f.description}</p>
            <ul className="pills">
              {f.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <div className="hero-price">
              <span>FROM</span>
              <strong className="num">{fmt(f.price)}</strong>
            </div>
          </div>

          <div className="hero-stage" aria-live="polite">
            {out && <StageLayer key={`out-${out.f.id}`} f={out.f} dir={out.dir} exit soldOut={false} />}
            <StageLayer key={`layer-${f.id}`} f={f} dir={dir} soldOut={left <= 0} />
          </div>

          {wide && (
            <aside className="hero-side no-swipe" aria-label="Customize">
              <Customizer f={f} sel={sel} setSel={setSel} left={left} onAdd={() => addToOrder(f, sel)} />
            </aside>
          )}
        </div>

        <div className="hero-dock">
          <div className="dock-row no-swipe">
            <button type="button" className="icon-btn arrow" aria-label="Previous flavor" onClick={() => go(-1)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="m10 3-5 5 5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className="thumbs" role="tablist" aria-label="Choose flavor">
              {FLAVORS.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={i === idx}
                  aria-label={x.name}
                  className="thumb"
                  data-on={i === idx}
                  style={{ background: x.theme.bg }}
                  onClick={() => pick(i)}
                >
                  <JarArt f={{ ...x, image: '' }} />
                </button>
              ))}
            </div>
            <button type="button" className="icon-btn arrow" aria-label="Next flavor" onClick={() => go(1)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          {!wide && (
            <button type="button" className="btn btn-hair cta no-swipe" disabled={left <= 0} onClick={() => setSheet('custom')}>
              {left <= 0 ? 'SOLD OUT' : 'CUSTOMIZE & ADD'}
            </button>
          )}

          <div className="progress num" aria-hidden="true">
            <span>{f.no}</span>
            <div className="progress-track">
              <i style={{ width: `${((idx + 1) / FLAVORS.length) * 100}%` }} />
            </div>
            <span>{String(FLAVORS.length).padStart(2, '0')}</span>
            <em className="hint-touch">SWIPE TO EXPLORE</em>
            <em className="hint-mouse">DRAG OR USE ← →</em>
          </div>
        </div>
      </section>

      {/* ───────── MENU GRID ───────── */}
      <section id="menu" className="paper menu-sec">
        <div className="wrap">
          <div className="menu-head">
            <Reveal as="h2" className="mega" y={28}>MENU</Reveal>
            <div className="filters" role="group" aria-label="Filter by type">
              {CATEGORIES.map((c) => (
                <button key={c} type="button" className="pill-btn" data-on={cat === c} aria-pressed={cat === c} onClick={() => setCat(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="cards">
            {visible.map((x, ci) => {
              const lf = stockLeft(ledger, x.id);
              return (
                <Reveal as="article" key={x.id} className="card" delay={ci * 80} y={24}>
                  <button
                    type="button"
                    className="card-stage"
                    style={{ background: x.theme.bg, color: x.theme.fg }}
                    aria-label={`Show ${x.name} in the showcase`}
                    onClick={() => {
                      pick(FLAVORS.indexOf(x));
                      scrollToId('showcase');
                    }}
                  >
                    <span className="card-wm" aria-hidden="true">{x.watermark}</span>
                    <span className="card-jar"><JarArt f={x} /></span>
                    <span className="card-no num">{x.no}</span>
                  </button>
                  <div className="card-body">
                    <span className="micro">{x.category}</span>
                    <div className="card-row">
                      <h3 className="serif">{x.name}</h3>
                      <strong className="num price">{fmt(x.price)}</strong>
                    </div>
                    <p>{x.description}</p>
                    <button
                      type="button"
                      className="btn btn-ink quick"
                      disabled={lf <= 0}
                      onClick={() => addToOrder(x, defaultSel())}
                    >
                      {lf <= 0 ? 'SOLD OUT' : 'QUICK ADD +'}
                    </button>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ───────── STORY ───────── */}
      <section id="story" className="story">
        <div className="wrap">
          <Reveal as="blockquote" y={24}>
            “{BRAND.quote.before}
            <Reveal as="em" className="rv-inline" delay={120} y={24}>{BRAND.quote.accent}</Reveal>”
          </Reveal>
          <div className="stats">
            <Reveal delay={0} y={20}>
              <strong className="num">3</strong>
              <span>SIGNATURE FLAVORS</span>
            </Reveal>
            <Reveal delay={100} y={20}>
              <strong className="num">200ml</strong>
              <span>GLASS JAR, CHILLED</span>
            </Reveal>
            <Reveal delay={200} y={20}>
              <strong className="num">30s</strong>
              <span>FROM ORDER TO SPOON</span>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ───────── FOOTER ───────── */}
      <footer className="foot">
        <Reveal className="foot-mark" y={32} aria-hidden="true" style={{ color: f.theme.accent }}>
          {BRAND.name}
        </Reveal>
        <div className="wrap foot-info">
          <div>
            <span className="micro">STALL LOCATION</span>
            <p>{STALL.location}</p>
          </div>
          <div>
            <span className="micro">HOURS</span>
            <p>{STALL.hours}</p>
          </div>
          <div>
            <span className="micro">INSTAGRAM</span>
            <p>
              <a href={`https://instagram.com/${STALL.instagram}`} target="_blank" rel="noopener noreferrer">@{STALL.instagram}</a>
            </p>
          </div>
          <div>
            <span className="micro">CONTACT</span>
            <p>
              <a href={`tel:${STALL.contact.replace(/\s/g, '')}`}>{STALL.contact}</a>
            </p>
          </div>
        </div>
      </footer>

      {/* ───────── SHEETS ───────── */}
      <Sheet open={sheet === 'custom' && !wide} onClose={() => setSheet(null)} title={f.name} style={themeVars(f)} className="sheet-themed">
        <Customizer bare f={f} sel={sel} setSel={setSel} left={left} onAdd={() => addToOrder(f, sel)} />
      </Sheet>

      <Sheet open={sheet === 'order'} onClose={() => setSheet(null)} title={`Your order · ${cartJars}`} className="sheet-dark">
        <OrderList />
      </Sheet>

      <Sheet open={sheet === 'nav'} onClose={() => setSheet(null)} title={BRAND.name} className="sheet-dark">
        <nav className="drawer-nav">
          {[
            ['Showcase', 'showcase'],
            ['Menu', 'menu'],
            ['Story', 'story'],
          ].map(([label, id]) => (
            <button key={id} type="button" onClick={() => { setSheet(null); setTimeout(() => scrollToId(id), 60); }}>
              {label}
            </button>
          ))}
          <a href="#pos">POS</a>
        </nav>
      </Sheet>

      <Sheet open={sheet === 'search'} onClose={() => setSheet(null)} title="Search" className="sheet-dark">
        <SearchBox
          onPick={(i) => {
            pick(i);
            setSheet(null);
            window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
          }}
          open={sheet === 'search'}
        />
      </Sheet>

      <Toast msg={toast} style={{ bottom: wide ? 28 : 168 }} />
    </div>
  );
}

type NavMode = 'hero' | 'paper' | 'dark';

/** One flavor's jar + floating garnishes. The outgoing flavor renders a second copy with `exit`. */
function StageLayer({ f, dir, exit, soldOut }: { f: Flavor; dir: number; exit?: boolean; soldOut: boolean }) {
  return (
    <div className={`layer${exit ? ' out' : ''}`} style={{ '--dir': dir } as CSSProperties} aria-hidden={exit || undefined}>
      <div className="garnishes" aria-hidden="true">
        {f.garnish.map((g, i) => (
          <div
            key={i}
            className="garnish"
            style={
              {
                left: `${g.x}%`,
                top: `${g.y}%`,
                '--size': `${g.size}px`,
                '--d': g.depth,
                '--fy': g.depth > 40 ? 80 : 32,
                '--i': i,
                '--rot': `${g.rot}deg`,
                '--delay': `${g.delay}s`,
              } as CSSProperties
            }
          >
            <div className="garnish-in">
              <GarnishShape g={g} />
            </div>
          </div>
        ))}
      </div>
      <div className="jar">
        <div className="jar-bob">
          <JarArt f={f} />
        </div>
        {soldOut && <span className="soldout-badge">SOLD OUT</span>}
      </div>
    </div>
  );
}

function Nav({
  f,
  mode,
  active,
  qty,
  onOrder,
  onMenu,
  onSearch,
}: {
  f: Flavor;
  mode: NavMode;
  active: string;
  qty: number;
  onOrder: () => void;
  onMenu: () => void;
  onSearch: () => void;
}) {
  const style =
    mode === 'paper'
      ? ({ '--fg': '#18120E', '--accent': '#18120E', '--on-accent': '#F6F2EB', '--navbg': 'rgba(246,242,235,0.94)' } as CSSProperties)
      : mode === 'dark'
        ? ({ '--fg': '#F4EFEA', '--accent': '#E6B88A', '--on-accent': '#26140D', '--navbg': 'rgba(20,15,12,0.94)' } as CSSProperties)
        : ({ ...themeVars(f), '--navbg': 'transparent' } as CSSProperties);
  return (
    <header className="nav" data-mode={mode} style={style}>
      <a className="brand" href="#home" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); }}>
        {BRAND.name}
      </a>
      <nav className="nav-links" aria-label="Sections">
        <button type="button" data-active={active === 'showcase'} onClick={() => scrollToId('showcase')}>Showcase</button>
        <button type="button" data-active={active === 'menu'} onClick={() => scrollToId('menu')}>Menu</button>
        <button type="button" data-active={active === 'story'} onClick={() => scrollToId('story')}>Story</button>
        <a href="#pos">POS</a>
      </nav>
      <div className="nav-right">
        <button type="button" className="icon-btn nav-search" aria-label="Search flavors" onClick={onSearch}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <a className="pill-btn nav-pos" href="#pos">POS</a>
        <button type="button" className="btn btn-primary order-pill" onClick={onOrder}>
          Order · <span className="num">{qty}</span>
        </button>
        <button type="button" className="icon-btn nav-burger" aria-label="Open menu" onClick={onMenu}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M2 5h12M2 11h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  );
}

function OrderList() {
  const cart = useStore(cartStore);
  const jars = linesJars(cart.lines);
  if (!cart.lines.length)
    return <p className="empty">Nothing here yet. Add a jar from the showcase or the menu.</p>;
  return (
    <>
      <ul className="olist">
        {cart.lines.map((l) => {
          const fl = flavorById(l.flavorId);
          return (
            <li key={l.key}>
              <div>
                <b className="serif">{fl.name}</b>
                <small>{lineMeta(l.size, l.sweetness, l.toppings.map(toppingName))}</small>
              </div>
              <Stepper
                label={`${fl.name} quantity`}
                value={l.qty}
                min={0}
                onChange={(n) => cartStore.set((c) => ({ lines: changeQty(c.lines, l.key, n - l.qty) }))}
              />
              <span className="num lt">{fmt(unitPrice(l.flavorId, l.size, l.toppings) * l.qty)}</span>
            </li>
          );
        })}
      </ul>
      <div className="otot">
        <span>{jars} {jars === 1 ? 'jar' : 'jars'}</span>
        <strong className="num">{fmt(linesTotal(cart.lines))}</strong>
      </div>
      <p className="onote">
        Show this list at the stall counter. Ordering and payment happen with the stall team, and you will get an order number.
      </p>
      <button type="button" className="btn btn-ghost" onClick={() => cartStore.set({ lines: [] })}>
        Clear list
      </button>
    </>
  );
}

function SearchBox({ onPick, open }: { onPick: (i: number) => void; open: boolean }) {
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setQ('');
      setTimeout(() => ref.current?.focus(), 250);
    }
  }, [open]);
  const res = FLAVORS.map((f, i) => ({ f, i })).filter(({ f }) =>
    (f.name + ' ' + f.tags.join(' ') + ' ' + f.category + ' ' + f.description).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <input
        ref={ref}
        className="field"
        type="search"
        placeholder="Search flavors, e.g. caramel"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search flavors"
      />
      <ul className="olist sresults">
        {res.map(({ f, i }) => (
          <li key={f.id}>
            <button type="button" onClick={() => onPick(i)}>
              <b className="serif">{f.name}</b>
              <small>{f.category} · {fmt(f.price)}</small>
            </button>
          </li>
        ))}
        {!res.length && <li className="empty">No match.</li>}
      </ul>
    </>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { AnimatePresence, MotionConfig, motion, useMotionValue, useScroll, useSpring, useTransform } from 'framer-motion';
import type { MotionValue, Variants } from 'framer-motion';
import { BRAND, STALL } from '../config';
import { FLAVORS } from '../data/flavors';
import type { Flavor, GarnishSpec } from '../data/flavors';
import { cartStore } from '../lib/store';
import { useMem } from '../lib/mem';
import { startLive, stopLive } from '../lib/data';
import {
  addLine,
  changeQty,
  flavorById,
  fmt,
  linesJars,
  linesTotal,
  makeLine,
  priceOf,
  qtyInLines,
  stockOf,
  sweetLabel,
  useProducts,
} from '../lib/pricing';
import { GarnishShape, JarArt } from './JarArt';
import { Customizer, defaultSel } from './Customizer';
import type { Sel } from './Customizer';
import { Reveal, Sheet, Stepper, Toast, prefersReducedMotion, useMedia, useToast } from './ui';

const EASE = [0.22, 1, 0.36, 1] as const;
type NavMode = 'hero' | 'paper' | 'dark';

const themeVars = (f: Flavor) =>
  ({ '--bg': f.theme.bg, '--fg': f.theme.fg, '--accent': f.theme.accent, '--on-accent': f.theme.onAccent }) as CSSProperties;

const scrollToId = (id: string) =>
  document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });

/* ── animation variants (direction-aware: `custom` is +1 / -1) ── */
const jarV: Variants = {
  enter: (d: number) => ({ opacity: 0, x: d * 36, scale: 0.92 }),
  center: { opacity: 1, x: 0, scale: 1, transition: { type: 'spring', stiffness: 200, damping: 22 } },
  exit: (d: number) => ({ opacity: 0, x: d * -36, scale: 0.92, transition: { duration: 0.4, ease: EASE } }),
};
const wmV: Variants = {
  enter: (d: number) => ({ opacity: 0, x: d * 24 }),
  center: { opacity: 0.07, x: 0, transition: { duration: 0.55, ease: EASE } },
  exit: (d: number) => ({ opacity: 0, x: d * -24, transition: { duration: 0.4, ease: EASE } }),
};
const copyV: Variants = {
  enter: {},
  center: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};
const riseV: Variants = {
  enter: { opacity: 0, y: 14 },
  center: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};
const groupV: Variants = {
  enter: {},
  center: { transition: { staggerChildren: 0.06 } },
  exit: { transition: { staggerChildren: 0.03 } },
};

/** One floating piece. Front pieces fly in from "outside the screen" (big and soft), back pieces drop in from far away (small). */
function Garnish({ g, i, dir, mx, my }: { g: GarnishSpec; i: number; dir: number; mx: MotionValue<number>; my: MotionValue<number> }) {
  const front = g.layer === 'front';
  const sign = front ? -1 : 1;
  const px = useTransform(mx, (v) => v * g.depth * sign);
  const py = useTransform(my, (v) => v * g.depth * sign);
  const rest = g.o ?? 1;
  const variants: Variants = front
    ? {
        enter: (d: number) => ({ opacity: 0, scale: 1.9, x: d * 44, y: -30, rotate: d * 8 }),
        center: { opacity: rest, scale: 1, x: 0, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 120, damping: 16 } },
        exit: (d: number) => ({ opacity: 0, scale: 1.4, x: d * -44, rotate: d * -8, transition: { duration: 0.4, ease: EASE } }),
      }
    : {
        enter: (d: number) => ({ opacity: 0, scale: 0.4, x: d * 20, y: -90 }),
        center: { opacity: rest, scale: 1, x: 0, y: 0, transition: { type: 'spring', stiffness: 90, damping: 14 } },
        exit: { opacity: 0, scale: 0.5, y: 30, transition: { duration: 0.35, ease: EASE } },
      };
  return (
    <motion.div
      className={`garnish g-${g.layer}`}
      style={{ '--gx': `${g.x}%`, '--gy': `${g.y}%`, '--gmx': `${g.mx}%`, '--gmy': `${g.my}%`, '--size': `${g.size}px`, x: px, y: py } as never}
    >
      <motion.div
        className="garnish-fx"
        variants={variants}
        custom={dir}
        style={g.blur ? { filter: `blur(${g.blur}px)` } : undefined}
        transition={{ delay: i * 0.04 }}
      >
        <div className="garnish-in" style={{ '--rot': `${g.rot}deg`, '--delay': `${g.delay}s` } as CSSProperties}>
          <GarnishShape g={g} />
        </div>
      </motion.div>
    </motion.div>
  );
}

function GarnishLayer({
  f,
  layer,
  dir,
  mx,
  my,
  y,
}: {
  f: Flavor;
  layer: 'back' | 'front';
  dir: number;
  mx: MotionValue<number>;
  my: MotionValue<number>;
  y: MotionValue<number>;
}) {
  return (
    <motion.div className={`g-layer g-${layer}`} style={{ y }} variants={groupV} initial="enter" animate="center" exit="exit">
      {f.garnish.map((g, i) => (g.layer === layer ? <Garnish key={i} g={g} i={i} dir={dir} mx={mx} my={my} /> : null))}
    </motion.div>
  );
}

export default function MenuPage() {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const [sel, setSel] = useState<Sel>(defaultSel);
  const [sheet, setSheet] = useState<null | 'custom' | 'cart' | 'nav' | 'search'>(null);
  const [toast, showToast] = useToast();
  const [navMode, setNavMode] = useState<NavMode>('hero');
  const [active, setActive] = useState('showcase');
  const heroRef = useRef<HTMLElement>(null);
  const wide = useMedia('(min-width: 900px)');

  useProducts(); // re-render when live prices / stock change
  const cart = useMem(cartStore);
  const f = FLAVORS[idx];
  const left = stockOf(f.id);
  const soldOut = left !== null && left <= 0;
  const cartJars = linesJars(cart.lines);

  useEffect(() => {
    startLive(false);
    return stopLive;
  }, []);

  const go = useCallback((delta: number) => {
    setDir(delta >= 0 ? 1 : -1);
    setIdx((i) => (i + delta + FLAVORS.length) % FLAVORS.length);
  }, []);
  const pick = (i: number) => {
    setDir(i >= idx ? 1 : -1);
    setIdx(i);
  };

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

  /* scroll-linked exit: 0 → 1 while the hero scrolls away */
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const jarY = useTransform(scrollYProgress, [0, 1], [0, -48]);
  const jarScale = useTransform(scrollYProgress, [0, 1], [1, 0.94]);
  const backY = useTransform(scrollYProgress, [0, 1], [0, -32]);
  const frontY = useTransform(scrollYProgress, [0, 1], [0, -80]);
  const copyOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.15]);

  /* pointer parallax (mouse only) */
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const smx = useSpring(mx, { stiffness: 60, damping: 18 });
  const smy = useSpring(my, { stiffness: 60, damping: 18 });
  const jarPx = useTransform(smx, (v) => v * -10);
  const jarPy = useTransform(smy, (v) => v * -6);
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width - 0.5) * 2);
    my.set(((e.clientY - r.top) / r.height - 0.5) * 2);
  };

  /* nav colour mode + active link follow the section under the nav */
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      let mode: NavMode = 'hero';
      let act = 'showcase';
      const probeNav = 32;
      const probeLink = window.innerHeight * 0.4;
      (['showcase', 'menu'] as const).forEach((id) => {
        const r = document.getElementById(id)?.getBoundingClientRect();
        if (!r) return;
        if (r.top <= probeNav && r.bottom > probeNav) mode = id === 'showcase' ? 'hero' : 'paper';
        if (r.top <= probeLink && r.bottom > probeLink) act = id;
      });
      const ft = document.querySelector('.foot')?.getBoundingClientRect();
      if (ft && ft.top <= probeNav) mode = 'dark';
      setNavMode(mode);
      setActive(act);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  /* swipe / drag to change flavor */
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

  const addToCart = (flavor: Flavor, s: Sel) => {
    const lf = stockOf(flavor.id);
    const inCart = qtyInLines(cart.lines, flavor.id);
    if (lf !== null && inCart + s.qty > lf) {
      showToast(lf === 0 ? `${flavor.name} is sold out` : `Only ${lf} ${flavor.name} left`);
      return;
    }
    cartStore.set((c) => ({ lines: addLine(c.lines, makeLine(flavor.id, s.sweet, s.qty)) }));
    showToast(s.qty > 1 ? `${s.qty} × ${flavor.name} added to cart` : `${flavor.name} added to cart`);
    setSel((p) => ({ ...p, qty: 1 }));
    setSheet(null);
  };

  const footItems = [
    { label: 'LOCATION', value: `${STALL.location}, ${STALL.address}` },
    { label: 'HOURS', value: STALL.hours },
    STALL.instagram && { label: 'INSTAGRAM', value: `@${STALL.instagram}`, href: `https://instagram.com/${STALL.instagram}` },
    STALL.contact && { label: 'CONTACT', value: STALL.contact, href: `tel:${STALL.contact.replace(/\s/g, '')}` },
  ].filter(Boolean) as { label: string; value: string; href?: string }[];

  return (
    <MotionConfig reducedMotion="user">
      <div className="menu">
        <Nav f={f} mode={navMode} active={active} qty={cartJars} onCart={() => setSheet('cart')} onMenu={() => setSheet('nav')} onSearch={() => setSheet('search')} />

        {/* ───────── SHOWCASE ───────── */}
        <section
          id="showcase"
          ref={heroRef}
          className="hero"
          style={themeVars(f)}
          onPointerDown={onDown}
          onPointerUp={onUp}
          onPointerMove={onMove}
          aria-roledescription="carousel"
          aria-label="Flavors"
        >
          <AnimatePresence custom={dir}>
            <motion.div key={`wm-${f.id}`} className="hero-wm" aria-hidden="true" custom={dir} variants={wmV} initial="enter" animate="center" exit="exit">
              {f.watermark}
            </motion.div>
          </AnimatePresence>

          <AnimatePresence custom={dir}>
            <GarnishLayer key={`b-${f.id}`} f={f} layer="back" dir={dir} mx={smx} my={smy} y={backY} />
          </AnimatePresence>

          <div className="hero-grid">
            <motion.div className="hero-copy-wrap" style={{ opacity: copyOpacity }}>
              <AnimatePresence mode="popLayout" custom={dir}>
                <motion.div key={f.id} className="hero-copy" variants={copyV} initial="enter" animate="center" exit="exit">
                  <motion.div variants={riseV} className="hero-index num">
                    <span>{f.no}</span>
                    <i />
                    <span>{String(FLAVORS.length).padStart(2, '0')}</span>
                    <em>{BRAND.seasonTag}</em>
                  </motion.div>
                  <motion.h1 variants={riseV} className="hero-title">{f.name}</motion.h1>
                  <motion.p variants={riseV} className="hero-tag">{f.tagline}</motion.p>
                  <motion.p variants={riseV} className="hero-desc">{f.description}</motion.p>
                  <motion.ul variants={riseV} className="pills">
                    {f.tags.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </motion.ul>
                  <motion.div variants={riseV} className="hero-price">
                    <span>ONLY</span>
                    <strong className="num">{fmt(priceOf(f.id))}</strong>
                    <span>EACH</span>
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </motion.div>

            <div className="hero-stage" aria-live="polite">
              <motion.div className="jar-scroll" style={{ y: jarY, scale: jarScale }}>
                <AnimatePresence custom={dir}>
                  <motion.div key={f.id} className="layer" custom={dir} variants={jarV} initial="enter" animate="center" exit="exit">
                    <motion.div className="jar" style={{ x: jarPx, y: jarPy }}>
                      <div className="jar-bob">
                        <JarArt f={f} />
                      </div>
                      {soldOut && <span className="soldout-badge">SOLD OUT</span>}
                    </motion.div>
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            </div>

            {wide && (
              <aside className="hero-side no-swipe" aria-label="Customize">
                <Customizer f={f} sel={sel} setSel={setSel} left={left} onAdd={() => addToCart(f, sel)} />
              </aside>
            )}
          </div>

          <AnimatePresence custom={dir}>
            <GarnishLayer key={`f-${f.id}`} f={f} layer="front" dir={dir} mx={smx} my={smy} y={frontY} />
          </AnimatePresence>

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
                    <JarArt f={x} />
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
              <button type="button" className="btn btn-hair cta no-swipe" disabled={soldOut} onClick={() => setSheet('custom')}>
                {soldOut ? 'SOLD OUT' : 'CUSTOMIZE & ADD'}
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

        {/* ───────── MENU ───────── */}
        <section id="menu" className="paper menu-sec">
          <div className="wrap">
            <div className="menu-head">
              <Reveal as="h2" className="mega" y={28}>
                MENU
              </Reveal>
              <Reveal as="p" className="menu-note" y={20} delay={0.08}>
                One size, two flavors. {fmt(priceOf(FLAVORS[0].id))} each.
              </Reveal>
            </div>
            <div className="cards">
              {FLAVORS.map((x, ci) => {
                const lf = stockOf(x.id);
                const out = lf !== null && lf <= 0;
                return (
                  <Reveal as="article" key={x.id} className="card" delay={ci * 0.08} y={24} whileTap={{ scale: 0.98 }}>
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
                      <div className="card-row">
                        <h3 className="serif">{x.name}</h3>
                        <strong className="num price">{fmt(priceOf(x.id))}</strong>
                      </div>
                      <span className="micro">{x.tagline}</span>
                      <p>{x.description}</p>
                      <button type="button" className="btn btn-ink quick" disabled={out} onClick={() => addToCart(x, defaultSel())}>
                        {out ? 'SOLD OUT' : 'QUICK ADD +'}
                      </button>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* ───────── FOOTER ───────── */}
        <footer className="foot">
          <Reveal className="foot-mark" y={32} duration={0.7} aria-hidden="true" style={{ color: f.theme.accent }}>
            {BRAND.name}
          </Reveal>
          <div className="wrap foot-info">
            {footItems.map((it) => (
              <div key={it.label}>
                <span className="micro">{it.label}</span>
                <p>{it.href ? <a href={it.href} target={it.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">{it.value}</a> : it.value}</p>
              </div>
            ))}
          </div>
        </footer>

        {/* ───────── SHEETS ───────── */}
        <Sheet open={sheet === 'custom' && !wide} onClose={() => setSheet(null)} title={f.name} style={themeVars(f)} className="sheet-themed">
          <Customizer bare f={f} sel={sel} setSel={setSel} left={left} onAdd={() => addToCart(f, sel)} />
        </Sheet>

        <Sheet open={sheet === 'cart'} onClose={() => setSheet(null)} title={`Your cart · ${cartJars}`} className="sheet-dark">
          <CartList />
        </Sheet>

        <Sheet open={sheet === 'nav'} onClose={() => setSheet(null)} title={BRAND.name} className="sheet-dark">
          <nav className="drawer-nav">
            {[
              ['Showcase', 'showcase'],
              ['Menu', 'menu'],
            ].map(([label, id]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSheet(null);
                  setTimeout(() => scrollToId(id), 60);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        </Sheet>

        <Sheet open={sheet === 'search'} onClose={() => setSheet(null)} title="Search" className="sheet-dark">
          <SearchBox
            open={sheet === 'search'}
            onPick={(i) => {
              pick(i);
              setSheet(null);
              window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
            }}
          />
        </Sheet>

        <Toast msg={toast} style={{ bottom: wide ? 28 : 168 }} />
      </div>
    </MotionConfig>
  );
}

function Nav({
  f,
  mode,
  active,
  qty,
  onCart,
  onMenu,
  onSearch,
}: {
  f: Flavor;
  mode: NavMode;
  active: string;
  qty: number;
  onCart: () => void;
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
      <a
        className="brand"
        href="/"
        onClick={(e) => {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        }}
      >
        {BRAND.name}
      </a>
      <nav className="nav-links" aria-label="Sections">
        <button type="button" data-active={active === 'showcase'} onClick={() => scrollToId('showcase')}>Showcase</button>
        <button type="button" data-active={active === 'menu'} onClick={() => scrollToId('menu')}>Menu</button>
      </nav>
      <div className="nav-right">
        <button type="button" className="icon-btn nav-search" aria-label="Search flavors" onClick={onSearch}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className="btn btn-primary order-pill" onClick={onCart}>
          Cart · <span className="num">{qty}</span>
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

function CartList() {
  const cart = useMem(cartStore);
  useProducts();
  const jars = linesJars(cart.lines);
  if (!cart.lines.length) return <p className="empty">Your cart is empty. Add a jar from the showcase or the menu.</p>;
  return (
    <>
      <ul className="olist">
        {cart.lines.map((l) => {
          const fl = flavorById(l.flavorId);
          return (
            <li key={l.key}>
              <div>
                <b className="serif">{fl.name}</b>
                <small>{sweetLabel(l.sweetness)} sweetness</small>
              </div>
              <Stepper
                label={`${fl.name} quantity`}
                value={l.qty}
                min={0}
                onChange={(n) => cartStore.set((c) => ({ lines: changeQty(c.lines, l.key, n - l.qty) }))}
              />
              <span className="num lt">{fmt(priceOf(l.flavorId) * l.qty)}</span>
            </li>
          );
        })}
      </ul>
      <div className="otot">
        <span>{jars} {jars === 1 ? 'jar' : 'jars'}</span>
        <strong className="num">{fmt(linesTotal(cart.lines))}</strong>
      </div>
      <p className="onote">Show this cart at the stall counter. Ordering and payment happen with the stall team, and you will get an order number.</p>
      <button type="button" className="btn btn-ghost" onClick={() => cartStore.set({ lines: [] })}>
        Clear cart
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
      const t = setTimeout(() => ref.current?.focus(), 250);
      return () => clearTimeout(t);
    }
  }, [open]);
  const res = FLAVORS.map((f, i) => ({ f, i })).filter(({ f }) =>
    (f.name + ' ' + f.tags.join(' ') + ' ' + f.description).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <input
        ref={ref}
        className="field"
        type="search"
        placeholder="Search flavors"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search flavors"
      />
      <ul className="olist sresults">
        {res.map(({ f, i }) => (
          <li key={f.id}>
            <button type="button" onClick={() => onPick(i)}>
              <b className="serif">{f.name}</b>
              <small>{f.tagline} · {fmt(priceOf(f.id))}</small>
            </button>
          </li>
        ))}
        {!res.length && <li className="empty">No match.</li>}
      </ul>
    </>
  );
}

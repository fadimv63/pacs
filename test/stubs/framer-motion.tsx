// TEST-ONLY stand-in for framer-motion (no animation). Never shipped: used by `node build.mjs --stubs`.
import { createElement, forwardRef } from 'react';
import type { ReactNode } from 'react';

const MOTION = new Set(['initial', 'animate', 'exit', 'variants', 'custom', 'transition', 'whileInView', 'whileTap', 'whileHover', 'viewport', 'layout', 'onAnimationComplete']);
const cache: Record<string, unknown> = {};
const make = (tag: string) =>
  forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    const p: Record<string, unknown> = {};
    for (const k in props) if (!MOTION.has(k)) p[k] = props[k];
    const st = (p.style ?? {}) as Record<string, unknown>;
    const clean: Record<string, unknown> = {};
    for (const k in st) {
      const v = st[k];
      if (v && typeof v === 'object' && 'get' in (v as object)) continue;
      clean[k] = v;
    }
    p.style = clean;
    return createElement(tag, { ...p, ref });
  });
export const motion = new Proxy({}, { get: (_t, tag: string) => (cache[tag] ??= make(tag)) }) as Record<string, ReturnType<typeof make>>;
export const AnimatePresence = ({ children }: { children?: ReactNode }) => <>{children}</>;
export const MotionConfig = ({ children }: { children?: ReactNode }) => <>{children}</>;
const mv = (v = 0) => ({ get: () => v, set: () => undefined, on: () => () => undefined });
export const useMotionValue = (v = 0) => mv(v);
export const useSpring = (x: unknown) => x;
export const useTransform = (..._a: unknown[]) => mv(0);
export const useScroll = (_o?: unknown) => ({ scrollYProgress: mv(0), scrollY: mv(0) });
export type MotionValue<T> = { get: () => T };
export type Variants = Record<string, unknown>;

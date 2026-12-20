import { FLAVORS, SWEETNESS } from '../data/flavors';
import type { Flavor } from '../data/flavors';
import type { Line, SweetId } from '../types';
import { WHATSAPP } from '../config';
import { productsStore } from './data';
import { useMem } from './mem';

export const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export const flavorById = (id: string): Flavor => FLAVORS.find((f) => f.id === id) ?? FLAVORS[0];

/** Database price when loaded, config price until then. */
export const priceOf = (id: string): number => productsStore.get().map?.[id]?.price ?? flavorById(id).price;

/** Jars left, or null when stock is unknown (not loaded): unknown never blocks customers. */
export const stockOf = (id: string): number | null => {
  const m = productsStore.get().map;
  return m && m[id] ? m[id].stock : null;
};

/** Subscribe a component to price/stock changes. */
export const useProducts = () => useMem(productsStore);

export const lineKey = (flavorId: string, sweetness: SweetId) => `${flavorId}|${sweetness}`;

export function makeLine(flavorId: string, sweetness: SweetId, qty = 1): Line {
  return { key: lineKey(flavorId, sweetness), flavorId, sweetness, qty };
}

export function addLine(lines: Line[], line: Line): Line[] {
  const i = lines.findIndex((l) => l.key === line.key);
  if (i === -1) return [...lines, line];
  return lines.map((l, j) => (j === i ? { ...l, qty: l.qty + line.qty } : l));
}

export function changeQty(lines: Line[], key: string, delta: number): Line[] {
  return lines.map((l) => (l.key === key ? { ...l, qty: l.qty + delta } : l)).filter((l) => l.qty > 0);
}

export const linesTotal = (lines: Line[]) => lines.reduce((a, l) => a + priceOf(l.flavorId) * l.qty, 0);
export const linesJars = (lines: Line[]) => lines.reduce((a, l) => a + l.qty, 0);
export const qtyInLines = (lines: Line[], flavorId: string) =>
  lines.filter((l) => l.flavorId === flavorId).reduce((a, l) => a + l.qty, 0);

export const sweetLabel = (id: SweetId) => SWEETNESS.find((s) => s.id === id)?.label ?? id;

export function normalizePhone(p: string): string {
  let d = p.replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10) d = WHATSAPP.countryCode + d;
  return d.length >= 11 && d.length <= 15 ? d : '';
}

export function waLink(phone: string, text: string): string | null {
  const d = normalizePhone(phone);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null;
}

export const pad = (n: number) => String(n).padStart(2, '0');
export const timeStr = (t: number) => {
  const d = new Date(t);
  const h = d.getHours();
  return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
};
export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

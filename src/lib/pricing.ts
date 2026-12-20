import { FLAVORS, SIZES, SWEETNESS, TOPPINGS } from '../data/flavors';
import type { Flavor } from '../data/flavors';
import type { Line, SizeId, SweetId } from '../types';
import { WHATSAPP } from '../config';

export const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export const flavorById = (id: string): Flavor => FLAVORS.find((f) => f.id === id) ?? FLAVORS[0];

export function unitPrice(flavorId: string, size: SizeId, toppings: string[]): number {
  const f = flavorById(flavorId);
  const s = SIZES.find((x) => x.id === size)?.add ?? 0;
  const t = toppings.reduce((a, id) => a + (TOPPINGS.find((x) => x.id === id)?.price ?? 0), 0);
  return f.price + s + t;
}

export const lineKey = (flavorId: string, size: SizeId, sweetness: SweetId, toppings: string[]) =>
  [flavorId, size, sweetness, [...toppings].sort().join('+')].join('|');

export function makeLine(
  flavorId: string,
  size: SizeId,
  sweetness: SweetId,
  toppings: string[],
  qty = 1,
): Line {
  const t = [...toppings].sort();
  return { key: lineKey(flavorId, size, sweetness, t), flavorId, size, sweetness, toppings: t, qty };
}

export function addLine(lines: Line[], line: Line): Line[] {
  const i = lines.findIndex((l) => l.key === line.key);
  if (i === -1) return [...lines, line];
  return lines.map((l, j) => (j === i ? { ...l, qty: l.qty + line.qty } : l));
}

export function changeQty(lines: Line[], key: string, delta: number): Line[] {
  return lines
    .map((l) => (l.key === key ? { ...l, qty: l.qty + delta } : l))
    .filter((l) => l.qty > 0);
}

export const linesTotal = (lines: Line[]) =>
  lines.reduce((a, l) => a + unitPrice(l.flavorId, l.size, l.toppings) * l.qty, 0);

export const linesJars = (lines: Line[]) => lines.reduce((a, l) => a + l.qty, 0);

export const sizeLabel = (id: SizeId) => SIZES.find((s) => s.id === id)?.label ?? id;
export const sweetLabel = (id: SweetId) => SWEETNESS.find((s) => s.id === id)?.label ?? id;
export const toppingName = (id: string) => TOPPINGS.find((t) => t.id === id)?.name ?? id;

/** Small meta line: "Regular · Standard · Extra Ganache, Choco Chips" */
export function lineMeta(size: SizeId, sweetness: SweetId, toppingNames: string[]): string {
  const parts = [sizeLabel(size), sweetLabel(sweetness)];
  if (toppingNames.length) parts.push(toppingNames.join(', '));
  return parts.join(' · ');
}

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

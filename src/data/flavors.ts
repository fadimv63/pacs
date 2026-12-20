// ─────────────────────────────────────────────────────────────
// The flavors. `id` must match the products table in supabase/schema.sql.
// Images: public/jars/*.webp (transparent). Empty string = built-in SVG jar.
// ─────────────────────────────────────────────────────────────

export type GarnishKind = 'shard' | 'crumb' | 'cream' | 'snow';

export interface GarnishSpec {
  kind: GarnishKind;
  layer: 'back' | 'front'; // back = behind the text and jar, front = in front of the jar
  x: number; // % of the hero, desktop
  y: number;
  mx: number; // % of the hero, mobile
  my: number;
  size: number; // px
  depth: number; // pointer-parallax strength in px
  rot: number; // deg
  delay: number; // s, bobbing offset
  blur?: number; // px, static depth-of-field for pieces close to the camera
  o?: number; // resting opacity
  c: string;
  c2: string;
}

export interface Flavor {
  id: 'chocolate' | 'redvelvet';
  no: string;
  name: string;
  watermark: string;
  tagline: string;
  description: string;
  tags: string[];
  price: number; // fallback only: the database price wins once loaded
  theme: { bg: string; fg: string; accent: string; onAccent: string };
  image: string;
  art: { layers: string[]; lid: string; top: 'nibs' | 'crumble' | 'berry' };
  garnish: GarnishSpec[];
}

export const FLAVORS: Flavor[] = [
  {
    id: 'chocolate',
    no: '01',
    name: 'Chocolate',
    watermark: 'CHOCOLATE',
    tagline: 'RICH & CREAMY.',
    description: 'Chocolate sponge layered with creamy filling and a crumble top, tied up with a ribbon.',
    tags: ['CHOCOLATE SPONGE', 'CREAMY', 'CRUMBLE'],
    price: 90,
    theme: { bg: '#2A170E', fg: '#F6EFE6', accent: '#E9C38F', onAccent: '#2A170E' },
    image: '/jars/chocolate.webp',
    art: { layers: ['#3B2012', '#C9935A', '#2A140B', '#C9935A', '#4A2A19'], lid: '#E9C38F', top: 'crumble' },
    garnish: [
      { kind: 'crumb', layer: 'back', x: 21, y: 75, mx: 70, my: 31, size: 58, depth: 14, rot: 20, delay: 0.2, o: 0.9, c: '#C98B3C', c2: '#7A4A18' },
      { kind: 'shard', layer: 'back', x: 33, y: 24, mx: 86, my: 20, size: 40, depth: 10, rot: -25, delay: 1.1, o: 0.7, c: '#1F0F09', c2: '#8A5A3A' },
      { kind: 'snow', layer: 'back', x: 60, y: 14, mx: 14, my: 24, size: 30, depth: 8, rot: 0, delay: 0.6, o: 0.45, c: '#F6EFE6', c2: '#F6EFE6' },
      { kind: 'shard', layer: 'front', x: 43, y: 30, mx: 9, my: 48, size: 78, depth: 36, rot: -20, delay: 0, blur: 2, c: '#2A140B', c2: '#8A5A3A' },
      { kind: 'crumb', layer: 'front', x: 67, y: 68, mx: 88, my: 58, size: 64, depth: 30, rot: 35, delay: 1.4, c: '#C98B3C', c2: '#7A4A18' },
      { kind: 'cream', layer: 'front', x: 41, y: 79, mx: 12, my: 80, size: 70, depth: 44, rot: -10, delay: 2.1, blur: 3, c: '#F6E9D2', c2: '#FFFFFF' },
    ],
  },
  {
    id: 'redvelvet',
    no: '02',
    name: 'Red Velvet',
    watermark: 'VELVET',
    tagline: 'SOFT & DREAMY.',
    description: 'Soft red sponge layered with white cream and red velvet crumbs, tied up with a ribbon.',
    tags: ['RED SPONGE', 'WHITE CREAM', 'VELVET CRUMBS'],
    price: 90,
    theme: { bg: '#5B0F1A', fg: '#FFF1EE', accent: '#FF7B7B', onAccent: '#2A0508' },
    image: '/jars/redvelvet.webp',
    art: { layers: ['#FFF4EE', '#A5101E', '#FFF4EE', '#A5101E', '#FFF4EE'], lid: '#FF7B7B', top: 'crumble' },
    garnish: [
      { kind: 'crumb', layer: 'back', x: 21, y: 75, mx: 70, my: 31, size: 58, depth: 14, rot: -15, delay: 0.2, o: 0.9, c: '#B3121F', c2: '#7A0A14' },
      { kind: 'cream', layer: 'back', x: 33, y: 24, mx: 86, my: 20, size: 44, depth: 10, rot: 12, delay: 1.1, o: 0.7, c: '#FFF1EE', c2: '#FFFFFF' },
      { kind: 'snow', layer: 'back', x: 60, y: 14, mx: 14, my: 24, size: 30, depth: 8, rot: 0, delay: 0.6, o: 0.45, c: '#FFF1EE', c2: '#FFF1EE' },
      { kind: 'crumb', layer: 'front', x: 43, y: 30, mx: 9, my: 48, size: 76, depth: 36, rot: 25, delay: 0, blur: 2, c: '#C2182A', c2: '#7A0A14' },
      { kind: 'crumb', layer: 'front', x: 67, y: 68, mx: 88, my: 58, size: 60, depth: 30, rot: -35, delay: 1.4, c: '#A5101E', c2: '#7A0A14' },
      { kind: 'cream', layer: 'front', x: 41, y: 79, mx: 12, my: 80, size: 70, depth: 44, rot: 8, delay: 2.1, blur: 3, c: '#FFF1EE', c2: '#FFFFFF' },
    ],
  },
];

// Kept in the UI but unavailable for now. Set `available: true` to turn one on
// (note: the database prices only the jar itself, see README before enabling).
export const SIZES = [
  { id: 'regular', label: 'Regular', detail: '200ml', add: 0, available: true },
  { id: 'large', label: 'Large', detail: '350ml', add: 80, available: false },
] as const;

export const SWEETNESS = [
  { id: 'light', label: 'Light' },
  { id: 'standard', label: 'Standard' },
  { id: 'rich', label: 'Rich' },
] as const;

export const TOPPINGS = [
  { id: 'ganache', name: 'Extra Ganache', price: 30, available: false },
  { id: 'chips', name: 'Choco Chips', price: 25, available: false },
  { id: 'nuts', name: 'Roasted Nuts', price: 35, available: false },
  { id: 'spoon', name: 'Gold Spoon Pack', price: 15, available: false },
] as const;

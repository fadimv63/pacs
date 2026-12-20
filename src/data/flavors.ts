// ─────────────────────────────────────────────────────────────
// The 3 flavors. Swap names, prices, colors and images here and
// both the menu page and the POS update automatically.
// ─────────────────────────────────────────────────────────────

export type GarnishKind = 'nib' | 'shard' | 'cookie' | 'caramel' | 'berry' | 'leaf';

export interface GarnishSpec {
  kind: GarnishKind;
  x: number; // % of stage width
  y: number; // % of stage height
  size: number; // px (desktop); scaled down on mobile in CSS
  depth: number; // parallax strength in px
  rot: number; // deg
  delay: number; // s, bobbing offset
  c: string;
  c2: string;
}

export interface Flavor {
  id: 'choco' | 'biscoff' | 'berry';
  no: string;
  name: string;
  watermark: string;
  category: 'CHOCOLATE' | 'CARAMEL' | 'FRUITY';
  tagline: string;
  description: string;
  tags: string[];
  price: number; // base price, Regular jar
  initialStock: number; // jars available at the start of the day
  theme: { bg: string; fg: string; accent: string; onAccent: string };
  // DROP IN: put a transparent PNG/WebP in /public/jars and set the path,
  // e.g. '/jars/choco.png'. Empty string = the built-in SVG jar is used.
  image: string;
  art: {
    layers: string[]; // top → bottom
    lid: string;
    top: 'nibs' | 'crumble' | 'berry';
  };
  garnish: GarnishSpec[];
}

export const FLAVORS: Flavor[] = [
  {
    id: 'choco',
    no: '01',
    name: 'Belgian Dark Choco',
    watermark: 'CHOCO',
    category: 'CHOCOLATE',
    tagline: 'RICH, DARK, UNAPOLOGETIC.',
    description:
      'Layers of 70% dark chocolate ganache, moist fudge sponge, and toasted cocoa nibs sealed in a chilled glass jar.',
    tags: ['70% DARK', 'FUDGE SPONGE', 'COCOA NIBS'],
    price: 180,
    initialStock: 40,
    theme: { bg: '#26140D', fg: '#F4EFEA', accent: '#E6B88A', onAccent: '#26140D' },
    image: '',
    art: {
      layers: ['#3B2012', '#1F0F09', '#5A3420', '#1F0F09', '#4A2A19'],
      lid: '#E6B88A',
      top: 'nibs',
    },
    garnish: [
      { kind: 'nib', x: 14, y: 30, size: 46, depth: 30, rot: -18, delay: 0, c: '#4A2A19', c2: '#8A5A3A' },
      { kind: 'shard', x: 80, y: 20, size: 54, depth: 46, rot: 24, delay: 0.8, c: '#1F0F09', c2: '#8A5A3A' },
      { kind: 'nib', x: 76, y: 66, size: 34, depth: 22, rot: 40, delay: 1.5, c: '#5A3420', c2: '#E6B88A' },
      { kind: 'shard', x: 10, y: 72, size: 62, depth: 60, rot: -30, delay: 2.1, c: '#38200F', c2: '#8A5A3A' },
    ],
  },
  {
    id: 'biscoff',
    no: '02',
    name: 'Lotus Biscoff Crunch',
    watermark: 'BISCOFF',
    category: 'CARAMEL',
    tagline: 'SPICED CARAMEL IN EVERY SPOON.',
    description:
      'Whipped mascarpone cream layered with caramelized biscuit butter, brown sugar sponge, and crushed Biscoff crumble.',
    tags: ['CARAMELIZED', 'MASCARPONE', 'CRUMBLE'],
    price: 210,
    initialStock: 40,
    theme: { bg: '#4A2E14', fg: '#FFF7ED', accent: '#F3C48A', onAccent: '#2E1B08' },
    image: '',
    art: {
      layers: ['#E9D3B0', '#B8772E', '#F6E6CB', '#8A5A24', '#E9D3B0'],
      lid: '#F3C48A',
      top: 'crumble',
    },
    garnish: [
      { kind: 'cookie', x: 12, y: 26, size: 52, depth: 34, rot: -14, delay: 0.2, c: '#C98B3C', c2: '#7A4A18' },
      { kind: 'caramel', x: 82, y: 24, size: 40, depth: 48, rot: 18, delay: 1, c: '#E3A04A', c2: '#FFF7ED' },
      { kind: 'cookie', x: 78, y: 70, size: 36, depth: 20, rot: 32, delay: 1.7, c: '#D9A057', c2: '#7A4A18' },
      { kind: 'caramel', x: 9, y: 70, size: 56, depth: 62, rot: -24, delay: 2.4, c: '#B8772E', c2: '#FFF7ED' },
    ],
  },
  {
    id: 'berry',
    no: '03',
    name: 'Strawberry Shortcake',
    watermark: 'BERRY',
    category: 'FRUITY',
    tagline: 'FRESH, LIGHT, LAYERED.',
    description:
      'Slow-cooked strawberry compote folded into vanilla bean chantilly and airy chiffon sponge.',
    tags: ['REAL BERRY', 'CHANTILLY', 'CHIFFON'],
    price: 190,
    initialStock: 40,
    theme: { bg: '#5C1D2E', fg: '#FDEBEE', accent: '#E84A69', onAccent: '#2A0A14' },
    image: '',
    art: {
      layers: ['#FBEFE6', '#D6395A', '#FFF8EE', '#E8607C', '#F8E4C9'],
      lid: '#E84A69',
      top: 'berry',
    },
    garnish: [
      { kind: 'berry', x: 13, y: 28, size: 50, depth: 32, rot: -16, delay: 0, c: '#E84A69', c2: '#FDEBEE' },
      { kind: 'leaf', x: 82, y: 22, size: 44, depth: 50, rot: 30, delay: 0.9, c: '#7FA86B', c2: '#3E6A34' },
      { kind: 'berry', x: 79, y: 68, size: 34, depth: 22, rot: 28, delay: 1.6, c: '#D6395A', c2: '#FDEBEE' },
      { kind: 'leaf', x: 9, y: 72, size: 60, depth: 60, rot: -34, delay: 2.2, c: '#6C9A5A', c2: '#3E6A34' },
    ],
  },
];

export const SIZES = [
  { id: 'regular', label: 'Regular', detail: '200ml', add: 0 },
  { id: 'large', label: 'Large', detail: '350ml', add: 80 },
] as const;

export const SWEETNESS = [
  { id: 'light', label: 'Light' },
  { id: 'standard', label: 'Standard' },
  { id: 'rich', label: 'Rich' },
] as const;

export const TOPPINGS = [
  { id: 'ganache', name: 'Extra Ganache', price: 30 },
  { id: 'chips', name: 'Choco Chips', price: 25 },
  { id: 'nuts', name: 'Roasted Nuts', price: 35 },
  { id: 'spoon', name: 'Gold Spoon Pack', price: 15 },
] as const;

export const CATEGORIES = ['ALL', 'CHOCOLATE', 'CARAMEL', 'FRUITY'] as const;

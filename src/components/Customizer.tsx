import { SIZES, SWEETNESS, TOPPINGS } from '../data/flavors';
import type { Flavor } from '../data/flavors';
import type { SizeId, SweetId } from '../types';
import { fmt, unitPrice } from '../lib/pricing';
import { Check, Segmented, Stepper } from './ui';

export interface Sel {
  size: SizeId;
  sweet: SweetId;
  tops: string[];
  qty: number;
}

export const defaultSel = (): Sel => ({ size: 'regular', sweet: 'standard', tops: [], qty: 1 });

export function Customizer({
  f,
  sel,
  setSel,
  onAdd,
  left,
  bare,
}: {
  f: Flavor;
  sel: Sel;
  setSel: (s: Sel) => void;
  onAdd: () => void;
  left: number;
  bare?: boolean;
}) {
  const soldOut = left <= 0;
  const total = unitPrice(f.id, sel.size, sel.tops) * sel.qty;
  const toggle = (id: string, on: boolean) =>
    setSel({ ...sel, tops: on ? [...sel.tops, id] : sel.tops.filter((t) => t !== id) });

  return (
    <div className={`cust ${bare ? 'cust-bare' : ''}`}>
      {!bare && <h3 className="cust-title">MAKE IT YOURS</h3>}

      <div className="cust-group">
        <span className="cust-label">JAR SIZE</span>
        <Segmented<SizeId>
          label="Jar size"
          value={sel.size}
          onChange={(v) => setSel({ ...sel, size: v })}
          options={SIZES.map((s) => ({
            value: s.id,
            label: s.label,
            sub: s.add ? `${s.detail}, +${fmt(s.add)}` : s.detail,
          }))}
        />
      </div>

      <div className="cust-group">
        <span className="cust-label">SWEETNESS</span>
        <Segmented<SweetId>
          label="Sweetness"
          value={sel.sweet}
          onChange={(v) => setSel({ ...sel, sweet: v })}
          options={SWEETNESS.map((s) => ({ value: s.id, label: s.label }))}
        />
      </div>

      <div className="cust-group">
        <span className="cust-label">TOPPINGS</span>
        <div className="cust-tops">
          {TOPPINGS.map((t) => (
            <Check key={t.id} checked={sel.tops.includes(t.id)} onChange={(v) => toggle(t.id, v)} price={`+${fmt(t.price)}`}>
              {t.name}
            </Check>
          ))}
        </div>
      </div>

      <div className="cust-foot">
        <Stepper label="Quantity" value={sel.qty} onChange={(n) => setSel({ ...sel, qty: n })} max={Math.max(1, Math.min(20, left))} />
        <button type="button" className="btn btn-primary cust-add" disabled={soldOut} onClick={onAdd}>
          <span>{soldOut ? 'SOLD OUT' : 'ADD TO ORDER'}</span>
          {!soldOut && <span className="num">{fmt(total)}</span>}
        </button>
      </div>
    </div>
  );
}

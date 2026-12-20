import { SIZES, SWEETNESS, TOPPINGS } from '../data/flavors';
import type { Flavor } from '../data/flavors';
import type { SweetId } from '../types';
import { fmt, priceOf } from '../lib/pricing';
import { Check, Segmented, Stepper } from './ui';

export interface Sel {
  sweet: SweetId;
  qty: number;
}

export const defaultSel = (): Sel => ({ sweet: 'standard', qty: 1 });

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
  left: number | null; // null = stock unknown
  bare?: boolean;
}) {
  const soldOut = left !== null && left <= 0;
  const total = priceOf(f.id) * sel.qty;

  return (
    <div className={`cust ${bare ? 'cust-bare' : ''}`}>
      {!bare && <h3 className="cust-title">MAKE IT YOURS</h3>}

      <div className="cust-group">
        <span className="cust-label">JAR SIZE</span>
        <Segmented<string>
          label="Jar size"
          value="regular"
          onChange={() => undefined}
          options={SIZES.map((s) => ({
            value: s.id,
            label: s.label,
            sub: s.available ? s.detail : 'Unavailable',
            disabled: !s.available,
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
            <Check key={t.id} checked={false} disabled={!t.available} onChange={() => undefined} price={t.available ? `+${fmt(t.price)}` : 'Unavailable'}>
              {t.name}
            </Check>
          ))}
        </div>
      </div>

      <div className="cust-foot">
        <Stepper label="Quantity" value={sel.qty} onChange={(n) => setSel({ ...sel, qty: n })} max={Math.max(1, Math.min(20, left ?? 20))} />
        <button type="button" className="btn btn-primary cust-add" disabled={soldOut} onClick={onAdd}>
          <span>{soldOut ? 'SOLD OUT' : 'ADD TO CART'}</span>
          {!soldOut && <span className="num">{fmt(total)}</span>}
        </button>
      </div>
    </div>
  );
}

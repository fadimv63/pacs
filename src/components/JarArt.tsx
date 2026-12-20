import { useState } from 'react';
import type { Flavor, GarnishSpec } from '../data/flavors';

/** Stylised SVG jar cake built from the flavor's own colors. */
function JarSvg({ f }: { f: Flavor }) {
  const { layers, lid, top } = f.art;
  const bodyTop = 78;
  const bottom = 296;
  const fillTop = 128;
  const n = layers.length;
  const step = (bottom - fillTop) / n;
  const cid = `clip-${f.id}`;

  return (
    <svg viewBox="0 0 240 330" className="jar-svg" role="img" aria-label={`${f.name} jar cake`}>
      <defs>
        <clipPath id={cid}>
          <rect x="50" y={bodyTop} width="140" height={bottom - bodyTop} rx="26" />
        </clipPath>
      </defs>
      <ellipse cx="120" cy="308" rx="72" ry="7" fill="#000" opacity=".28" />
      {/* glass body */}
      <rect x="50" y={bodyTop} width="140" height={bottom - bodyTop} rx="26" fill="#fff" opacity=".07" />
      <g clipPath={`url(#${cid})`}>
        {layers.map((c, i) => {
          const y = fillTop + step * i;
          const a = i % 2 ? -7 : 7;
          return (
            <path
              key={i}
              fill={c}
              d={`M44 ${y} C 80 ${y - a}, 110 ${y + a}, 140 ${y} S 180 ${y - a}, 196 ${y} L196 ${bottom + 4} L44 ${bottom + 4} Z`}
            />
          );
        })}
        {top === 'nibs' && (
          <g fill="#2A140B">
            {[
              [66, 124, 8], [82, 119, 6], [100, 126, 9], [118, 120, 7], [134, 126, 8],
              [152, 119, 6], [168, 125, 9], [92, 112, 5], [146, 112, 5],
            ].map(([x, y, s], i) => (
              <path key={i} d={`M${x} ${y} l${s} -${s * 0.6} l${s * 0.8} ${s * 0.7} l-${s * 0.5} ${s * 0.7} z`} />
            ))}
          </g>
        )}
        {top === 'crumble' && (
          <g>
            {[
              [64, 124, 10, '#C98B3C'], [84, 118, 8, '#E3A04A'], [106, 124, 11, '#B8772E'],
              [128, 117, 8, '#D9A057'], [148, 124, 10, '#C98B3C'], [168, 119, 9, '#E3A04A'],
              [96, 110, 6, '#D9A057'], [138, 108, 6, '#B8772E'],
            ].map(([x, y, s, c], i) => (
              <rect key={i} x={x as number} y={y as number} width={s as number} height={(s as number) * 0.7} rx="2" fill={c as string} transform={`rotate(${i * 23} ${x} ${y})`} />
            ))}
          </g>
        )}
        {top === 'berry' && (
          <g>
            {[
              [78, 120], [112, 116], [148, 121], [168, 126],
            ].map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y}) rotate(${i * 18 - 20})`}>
                <path d="M0 14C-9 8 -13 2 -11 -4c2-5 8-5 11-1 3-4 9-4 11 1 2 6-2 12-11 18Z" fill="#E84A69" />
                <path d="M-4 -3l2 2M3 -2l2 2M0 4l2 2" stroke="#FDEBEE" strokeWidth="1.4" strokeLinecap="round" />
              </g>
            ))}
            <path d="M104 112c4-8 12-9 18-5" stroke="#6C9A5A" strokeWidth="4" strokeLinecap="round" fill="none" />
          </g>
        )}
      </g>
      {/* glass outline + highlights */}
      <rect x="50" y={bodyTop} width="140" height={bottom - bodyTop} rx="26" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2" />
      <rect x="61" y="96" width="9" height="170" rx="4.5" fill="#fff" opacity=".2" />
      <rect x="176" y="110" width="4" height="120" rx="2" fill="#fff" opacity=".12" />
      {/* lid */}
      <rect x="44" y="52" width="152" height="30" rx="8" fill={lid} />
      <rect x="44" y="52" width="152" height="9" rx="4" fill="#fff" opacity=".22" />
      <rect x="44" y="76" width="152" height="3" fill="#000" opacity=".12" />
      {/* ribbon bow, in the flavor's accent */}
      <rect x="44" y="64" width="152" height="6" fill={f.theme.fg} opacity=".9" />
      <g transform="translate(120 67)">
        <ellipse cx="-14" cy="0" rx="14" ry="8" transform="rotate(-18 -14 0)" fill={f.theme.fg} />
        <ellipse cx="14" cy="0" rx="14" ry="8" transform="rotate(18 14 0)" fill={f.theme.fg} />
        <ellipse cx="-14" cy="0" rx="8" ry="3.5" transform="rotate(-18 -14 0)" fill={f.theme.bg} opacity=".25" />
        <ellipse cx="14" cy="0" rx="8" ry="3.5" transform="rotate(18 14 0)" fill={f.theme.bg} opacity=".25" />
        <circle cx="0" cy="0" r="5" fill={f.theme.fg} />
        <circle cx="0" cy="0" r="2" fill={f.theme.bg} opacity=".3" />
      </g>
    </svg>
  );
}

/** Real photo if one is set and loads, otherwise the SVG jar. */
export function JarArt({ f }: { f: Flavor }) {
  const [failed, setFailed] = useState(false);
  if (f.image && !failed) {
    return <img className="jar-img" src={f.image} alt={`${f.name} jar cake`} draggable={false} onError={() => setFailed(true)} />;
  }
  return <JarSvg f={f} />;
}

export function GarnishShape({ g }: { g: GarnishSpec }) {
  const { kind, c, c2 } = g;
  switch (kind) {
    case 'nib':
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M5 23 14 7l17 4 5 16-15 9Z" fill={c} />
          <path d="M14 7l7 14 15 6" stroke={c2} strokeWidth="1.5" fill="none" opacity=".6" />
        </svg>
      );
    case 'shard':
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M4 30 22 4l14 22-8 8Z" fill={c} />
          <path d="M22 4 18 28" stroke={c2} strokeWidth="1.5" opacity=".5" />
        </svg>
      );
    case 'cookie':
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <rect x="5" y="9" width="30" height="22" rx="5" fill={c} />
          <path d="M5 14h30M5 26h30" stroke={c2} strokeWidth="1" opacity=".35" />
          {[[12, 20], [20, 18], [27, 22], [16, 24]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="1.5" fill={c2} opacity=".7" />
          ))}
        </svg>
      );
    case 'caramel':
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <rect x="8" y="8" width="24" height="24" rx="4" fill={c} transform="rotate(12 20 20)" opacity=".95" />
          <path d="M11 13 22 10l7 3" stroke={c2} strokeWidth="1.6" opacity=".45" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'berry':
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 37C10 29 4 22 6 15c2-6 10-6 14-1 4-5 12-5 14 1 2 7-4 14-14 22Z" fill={c} />
          {[[14, 18], [22, 16], [18, 24], [26, 22], [20, 30]].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="1" ry="1.6" fill={c2} opacity=".85" />
          ))}
          <path d="M13 12c3-4 6-3 7 0 1-3 5-4 8 0-4 1-6 1-8 0-2 1-4 1-7 0Z" fill="#6C9A5A" />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M5 35C5 17 17 5 35 5c0 18-11 30-30 30Z" fill={c} />
          <path d="M7 33C16 24 24 16 32 8" stroke={c2} strokeWidth="1.5" fill="none" opacity=".7" />
        </svg>
      );
  }
}

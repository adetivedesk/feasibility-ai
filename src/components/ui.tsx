import { useEffect, useState, type ReactNode } from 'react';
import { SENS_STEPS } from '../engine/feasibility.ts';
import type { EvidenceTag, MonthRow } from '../engine/types.ts';
import { pct, qar } from '../lib/format.ts';
import type { VersionStatus } from '../lib/model.ts';

export const TAG_NAMES: Record<EvidenceTag, string> = { given: 'Given', sourced: 'Sourced', estimate: 'Our estimate' };

export function Tag({ tag }: { tag: EvidenceTag }) {
  return <span className={`tag t-${tag}`}>{TAG_NAMES[tag]}</span>;
}

// Page explanation behind an "i" icon: shows on hover, keyboard focus or tap.
export function Info({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={`info ${open ? 'open' : ''}`} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label="About this section" aria-expanded={open} onClick={() => setOpen((o) => !o)} onBlur={() => setOpen(false)}>
        i
      </button>
      <span className="tip" role="tooltip">
        {children}
      </span>
    </span>
  );
}

export function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'up' | 'dn' }) {
  return (
    <div className="kpi">
      <span>{label}</span>
      <b>{value}</b>
      {sub !== undefined && <em className={tone}>{sub}</em>}
    </div>
  );
}

export function StatusChip({ status }: { status: VersionStatus }) {
  const cls = status === 'Issued' || status === 'Reviewed' ? 'ok' : status === 'Held for review' ? 'bad' : status === 'Locked' ? 'blue' : '';
  return <span className={`chip ${cls}`}>{status === 'Locked' ? '🔒 Locked' : status}</span>;
}

export function Bars({ rows, cur }: { rows: [string, number][]; cur?: string }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r[1])));
  return (
    <div>
      {rows.map(([k, v]) => (
        <div className="barrow" key={k}>
          <span>{k}</span>
          <div className="b" style={{ width: `${Math.max(1, (Math.abs(v) / max) * 100)}%`, background: v < 0 ? 'var(--bad)' : undefined }} />
          <span className="v">{qar(v, cur)}</span>
        </div>
      ))}
    </div>
  );
}

// Cumulative cash flow: unlevered after-tax and equity, monthly.
export function CashChart({ months, startLabel }: { months: MonthRow[]; startLabel?: (t: number) => string }) {
  const W = 800;
  const H = 260;
  const L = 72;
  const R = 12;
  const T = 14;
  const B = 34;
  const a = months.map((m) => m.cumAfterTax);
  const e = months.map((m) => m.cumEquity);
  const lo = Math.min(0, ...a, ...e);
  const hi = Math.max(0, ...a, ...e);
  const x = (t: number) => L + (t / (months.length - 1)) * (W - L - R);
  const y = (v: number) => T + ((hi - v) / (hi - lo || 1)) * (H - T - B);
  const path = (arr: number[]) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const step = niceStep((hi - lo) / 4);
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const years = months.filter((m) => m.t % 12 === 0);
  return (
    <div className="fig">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cumulative cash flow chart">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={v === 0 ? 1.5 : 1} />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="15" fill="var(--mute)">
              {(v / 1e6).toFixed(0)}M
            </text>
          </g>
        ))}
        {years.map((m) => (
          <text key={m.t} x={x(m.t)} y={H - 10} textAnchor="middle" fontSize="15" fill="var(--mute)">
            {startLabel ? startLabel(m.t) : `M${m.t}`}
          </text>
        ))}
        <path d={`${path(a)}L${x(a.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="var(--m)" opacity=".12" />
        <path d={path(a)} fill="none" stroke="var(--m)" strokeWidth="2.5" />
        <path d={path(e)} fill="none" stroke="var(--gold)" strokeWidth="2" strokeDasharray="5 4" />
      </svg>
      <div className="row note" style={{ gap: 16 }}>
        <span>
          <b style={{ color: 'var(--m)' }}>━</b> Cumulative unlevered cash flow after tax
        </span>
        <span>
          <b style={{ color: 'var(--gold)' }}>┅</b> Cumulative equity cash flow
        </span>
      </div>
    </div>
  );
}

function niceStep(raw: number) {
  if (raw <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

export function Heat({ grid, metric, hurdle, mark }: { grid: { irr: number | null; rlv: number }[][]; metric: 'irr' | 'rlv'; hurdle: number; mark?: [number, number] }) {
  const color = (v: number | null) => {
    if (v === null) return 'var(--bad2)';
    if (metric === 'irr') return v < 0 ? 'var(--bad2)' : v < hurdle ? 'var(--gold2)' : 'var(--ok2)';
    return v < hurdle ? 'var(--bad2)' : 'var(--ok2)';
  };
  return (
    <div>
      <div className="heat">
        <div className="h">cost ↓ / rev →</div>
        {SENS_STEPS.map((r) => (
          <div key={r} className="h">
            {r.toFixed(1)}x
          </div>
        ))}
        {grid.map((row, i) => [
          <div key={`h${i}`} className="h">
            {SENS_STEPS[i].toFixed(1)}x
          </div>,
          ...row.map((c, j) => {
            const v = metric === 'irr' ? c.irr : c.rlv;
            return (
              <div key={`${i}-${j}`} style={{ background: color(v) }} className={mark && mark[0] === i && mark[1] === j ? 'me' : ''}>
                {v === null ? 'n/a' : metric === 'irr' ? pct(v) : `${(v / 1e6).toFixed(1)}M`}
              </div>
            );
          }),
        ])}
      </div>
      <p className="note" style={{ margin: '6px 0 0' }}>
        {metric === 'irr' ? `Green: at or above the ${pct(hurdle, 0)} hurdle. Gold: positive but below it. Red: negative.` : `Green: residual land value covers the land price of ${qar(hurdle)}.`}
      </p>
    </div>
  );
}

export function useToast(): [ReactNode, (m: string) => void] {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!msg) return;
    const h = setTimeout(() => setMsg(''), 2600);
    return () => clearTimeout(h);
  }, [msg]);
  return [msg ? <div className="toast" role="status">{msg}</div> : null, setMsg];
}

export function NumIn({ value, onChange, step, pctMode, id }: { value: number; onChange: (v: number) => void; step?: number; pctMode?: boolean; id?: string }) {
  const shown = pctMode ? +(value * 100).toFixed(4) : value;
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      step={step ?? 'any'}
      value={Number.isFinite(shown) ? shown : 0}
      onChange={(e) => {
        const v = parseFloat(e.target.value);
        onChange(Number.isFinite(v) ? (pctMode ? v / 100 : v) : 0);
      }}
    />
  );
}

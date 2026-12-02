import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { runFeasibility, sensitivity } from '../engine/feasibility.ts';
import type { FeasibilityInputs } from '../engine/types.ts';
import { StatusChip } from '../components/ui.tsx';
import { dateTime, pct, qar } from '../lib/format.ts';
import type { Project, Version } from '../lib/model.ts';
import { buildSlides, viable } from '../lib/report.ts';
import { useStore } from '../lib/store.tsx';

// Flattens inputs to "path → value" so two versions can be compared field by field.
function flat(inp: FeasibilityInputs): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (o: unknown, path: string) => {
    if (o && typeof o === 'object' && !Array.isArray(o)) Object.entries(o).forEach(([k, v]) => walk(v, path ? `${path}.${k}` : k));
    else if (!Array.isArray(o)) out[path] = String(o);
  };
  const { assets, tags, ...rest } = inp;
  walk(rest, '');
  assets.forEach((a) => {
    if (!a.include) return;
    Object.entries(a).forEach(([k, v]) => !['id', 'source', 'tag', 'type', 'cls'].includes(k) && (out[`${a.type} · ${k}`] = String(v)));
  });
  Object.entries(tags).forEach(([k, t]) => (out[`evidence · ${k}`] = t.tag));
  return out;
}

export function wordDiff(a: string, b: string) {
  if (a === b) return <>{a}</>;
  const A = a.split(' ');
  const B = b.split(' ');
  let i = 0;
  while (i < A.length && i < B.length && A[i] === B[i]) i++;
  let j = 0;
  while (j < A.length - i && j < B.length - i && A[A.length - 1 - j] === B[B.length - 1 - j]) j++;
  return (
    <>
      {A.slice(0, i).join(' ')} <del>{A.slice(i, A.length - j).join(' ')}</del> <ins>{B.slice(i, B.length - j).join(' ')}</ins> {A.slice(A.length - j).join(' ')}
    </>
  );
}

export function VersionsPage() {
  const { id } = useParams();
  const { project, setStatus } = useStore();
  const p = project(id!)!;
  const fv = p.versions.filter((v) => v.kind === 'feasibility');
  const issued = [...fv].reverse().find((v) => v.status === 'Issued' || v.status === 'Locked');
  const [a, setA] = useState(issued && issued.id !== fv[fv.length - 1]?.id ? issued.id : fv[Math.max(0, fv.length - 2)]?.id);
  const [b, setB] = useState(fv[fv.length - 1]?.id);
  const A = fv.find((v) => v.id === a) ?? fv[0];
  const B = fv.find((v) => v.id === b) ?? fv[fv.length - 1];

  return (
    <>
      <h1>Versions and compare: every change is kept</h1>
      <p className="lead">Each model run is a version with its inputs, results and report text. Compare any two to see what moved. A version whose conclusion flipped is held until a person reviews it.</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Version</th>
              <th>Label</th>
              <th>Saved</th>
              <th className="n">IRR</th>
              <th className="n">Land value</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {[...fv].reverse().map((v) => {
              const r = runFeasibility(v.inputs!);
              return (
                <tr key={v.id}>
                  <td>v{v.n}</td>
                  <td>
                    {v.label}
                    {v.lockedFor && <div className="note">for {v.lockedFor}</div>}
                  </td>
                  <td className="note">
                    {dateTime(v.createdAt)} · {v.by}
                  </td>
                  <td className="n">{pct(r.irr)}</td>
                  <td className={`n ${r.rlv < r.land ? 'dn' : ''}`}>{qar(r.rlv)}</td>
                  <td>
                    <StatusChip status={v.status} />
                  </td>
                  <td>
                    {v.status === 'Held for review' && (
                      <button className="btn sm" onClick={() => setStatus(p.id, v.id, 'Reviewed', 'conclusion change accepted')}>
                        Review and accept
                      </button>
                    )}
                    {(v.status === 'Reviewed' || v.status === 'Draft') && (
                      <button className="btn ghost sm" onClick={() => setStatus(p.id, v.id, 'Issued')}>
                        Issue update
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {fv.length < 2 ? (
        <div className="card" style={{ marginTop: 16 }}>
          Only one version so far. <Link to="../whatif">Ask a what-if</Link> or <Link to="../inputs">change an input</Link> to create version 2.
        </div>
      ) : (
        <>
          <h2>Compare</h2>
          <div className="fields" style={{ maxWidth: 680 }}>
            <div>
              <label htmlFor="ca">From</label>
              <select id="ca" value={A.id} onChange={(e) => setA(e.target.value)}>
                {fv.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.n} · {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cb">To</label>
              <select id="cb" value={B.id} onChange={(e) => setB(e.target.value)}>
                {fv.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.n} · {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Compare p={p} A={A} B={B} />
        </>
      )}

      <h2>Who changed what, and when</h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>What</th>
            </tr>
          </thead>
          <tbody>
            {[...p.audit].reverse().map((e, i) => (
              <tr key={i}>
                <td className="note" style={{ whiteSpace: 'nowrap' }}>
                  {dateTime(e.at)}
                </td>
                <td>{e.by}</td>
                <td>{e.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Compare({ p, A, B }: { p: Project; A: Version; B: Version }) {
  const ra = useMemo(() => runFeasibility(A.inputs!), [A]);
  const rb = useMemo(() => runFeasibility(B.inputs!), [B]);
  const sa = useMemo(() => buildSlides(p, A, ra, sensitivity(A.inputs!)), [p, A, ra]);
  const sb = useMemo(() => buildSlides(p, B, rb, sensitivity(B.inputs!)), [p, B, rb]);
  const fa = flat(A.inputs!);
  const fb = flat(B.inputs!);
  const keys = [...new Set([...Object.keys(fa), ...Object.keys(fb)])].filter((k) => fa[k] !== fb[k]);
  const flipped = viable(ra, A.inputs!) !== viable(rb, B.inputs!);
  const res: [string, number | null, number | null, (x: number) => string, boolean][] = [
    ['Unlevered IRR', ra.irr, rb.irr, (x) => pct(x), true],
    ['Equity IRR', ra.equityIrr, rb.equityIrr, (x) => pct(x), true],
    ['Profit on cost', ra.profitOnCost, rb.profitOnCost, (x) => pct(x), true],
    ['Residual land value', ra.rlv, rb.rlv, qar, true],
    ['Total value', ra.totalValue, rb.totalValue, qar, true],
    ['Development cost', ra.tdc, rb.tdc, qar, false],
    ['Peak equity', ra.peakEquity, rb.peakEquity, qar, false],
  ];
  const changedSlides = sa.map((s) => [s, sb.find((x) => x.id === s.id)] as const).filter(([s, t]) => t && s.title !== t.title && s.id !== 'cover');
  return (
    <>
      {flipped && (
        <div className="issue" style={{ marginTop: 14 }}>
          <b>The conclusion flipped between v{A.n} and v{B.n}.</b> {viable(rb, B.inputs!) ? 'The scheme now clears the hurdle and supports the land price.' : 'The scheme no longer supports the land price at the hurdle rate.'}
        </div>
      )}
      <div className="grid2" style={{ marginTop: 14 }}>
        <div className="card">
          <h3>Inputs that changed ({keys.length})</h3>
          {keys.length === 0 ? (
            <p className="note">No input changed.</p>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Input</th>
                    <th className="n">v{A.n}</th>
                    <th className="n">v{B.n}</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td className="n">{fa[k] ?? '–'}</td>
                      <td className="n">{fb[k] ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="card">
          <h3>Results</h3>
          <table>
            <thead>
              <tr>
                <th>Result</th>
                <th className="n">v{A.n}</th>
                <th className="n">v{B.n}</th>
                <th className="n">Change</th>
              </tr>
            </thead>
            <tbody>
              {res.map(([k, x, y, f, good]) => {
                const d = (y ?? 0) - (x ?? 0);
                const tone = Math.abs(d) < 1e-9 ? '' : d > 0 === good ? 'up' : 'dn';
                return (
                  <tr key={k}>
                    <td>{k}</td>
                    <td className="n">{x === null ? 'n/a' : f(x)}</td>
                    <td className="n">{y === null ? 'n/a' : f(y)}</td>
                    <td className={`n ${tone}`}>{Math.abs(d) < 1e-9 ? '–' : `${d > 0 ? '+' : '−'}${f(Math.abs(d)).replace('QAR ', '')}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <h2>Report sentences that changed</h2>
      <div className="card">
        {changedSlides.length === 0 ? (
          <p className="note" style={{ margin: 0 }}>
            No slide title changed.
          </p>
        ) : (
          changedSlides.map(([s, t]) => (
            <p key={s.id} style={{ margin: '6px 0' }}>
              <b>{s.id}</b> {wordDiff(s.title, t!.title)}
            </p>
          ))
        )}
      </div>
    </>
  );
}

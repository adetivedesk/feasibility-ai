import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { defaultInputs } from '../engine/defaults.ts';
import { runFeasibility } from '../engine/feasibility.ts';
import type { AssetRow, CaseName, EvidenceTag, FeasibilityInputs } from '../engine/types.ts';
import { Kpi, NumIn, TAG_NAMES, useToast } from '../components/ui.tsx';
import { num, pct, qar } from '../lib/format.ts';
import { lastIssued } from '../lib/model.ts';
import { countTags } from '../lib/report.ts';
import { useStore } from '../lib/store.tsx';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

// Shared inputs that carry an evidence tag. [path, label, unit, isPercent]
const SHARED: [string, string, string, boolean][] = [
  ['plotArea', 'Plot area', 'sqm', false],
  ['far', 'Plot ratio (FAR)', 'x', false],
  ['shared.landPrice', 'Land price', 'QAR / plot sqm', false],
  ['shared.landAcqPct', 'Land acquisition costs', '% of land', true],
  ['shared.infraCost', 'Infrastructure and other costs', 'QAR', false],
  ['shared.salesMktPct', 'Sales and marketing', '% of sales', true],
  ['shared.discountRate', 'Discount rate (hurdle)', '% a year', true],
  ['shared.escalation', 'Income escalation', '% a year', true],
  ['shared.exitCostPct', 'Exit / disposal costs', '% of exit value', true],
  ['timing.predev', 'Predevelopment', 'months', false],
  ['timing.construction', 'Construction', 'months', false],
  ['timing.infraMonths', 'Infrastructure spend period', 'months', false],
  ['timing.handoverLag', 'Handover lag after completion', 'months', false],
  ['timing.exitMonth', 'Hold / exit month', 'month', false],
  ['finance.ltc', 'Loan to cost', '%', true],
  ['finance.interest', 'Interest rate', '% a year', true],
  ['finance.commitFee', 'Loan commitment fee', '% of facility', true],
  ['finance.taxRate', 'Corporate income tax', '%', true],
  ['payPlan.booking', 'Booking payment', '% of price', true],
  ['payPlan.construction', 'Construction instalments', '% of price', true],
  ['payPlan.handover', 'Handover payment', '% of price', true],
];

const get = (o: unknown, path: string): number => path.split('.').reduce<any>((a, k) => a?.[k], o) as number; // eslint-disable-line @typescript-eslint/no-explicit-any
function set(o: FeasibilityInputs, path: string, v: number) {
  const ks = path.split('.');
  let t: any = o; // eslint-disable-line @typescript-eslint/no-explicit-any
  ks.slice(0, -1).forEach((k) => (t = t[k]));
  t[ks[ks.length - 1]] = v;
}

const COLS: [keyof AssetRow, string, boolean?][] = [
  ['units', 'Units / keys'],
  ['areaPerUnit', 'Net sqm / unit'],
  ['efficiency', 'Net-to-gross', true],
  ['hardCost', 'Hard cost QAR/GFA sqm'],
  ['softPct', 'Soft %', true],
  ['contPct', 'Contingency %', true],
  ['salePrice', 'Sale price QAR/net sqm'],
  ['selloutMonths', 'Sell-out months'],
  ['launchMonth', 'Launch month'],
  ['rent', 'Rent / ADR'],
  ['otherPct', 'Other income %', true],
  ['occupancy', 'Stabilised occupancy %', true],
  ['opexRatio', 'Opex ratio %', true],
  ['rampMonths', 'Ramp-up months'],
  ['exitCap', 'Exit cap rate %', true],
];

export function InputsPage() {
  const { id } = useParams();
  const { project, saveDraft, runAndSave } = useStore();
  const p = project(id!)!;
  const nav = useNavigate();
  const [inp, setInp] = useState<FeasibilityInputs>(() => clone(p.draft ?? defaultInputs()));
  const [label, setLabel] = useState(p.versions.length ? '' : 'First study');
  const [toast, say] = useToast();
  const [showAll, setShowAll] = useState(false);
  const r = useMemo(() => runFeasibility(inp), [inp]);
  const ref = lastIssued(p);
  const tags = countTags(inp);

  useEffect(() => {
    const h = setTimeout(() => saveDraft(p.id, inp), 500);
    return () => clearTimeout(h);
  }, [inp]); // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (fn: (x: FeasibilityInputs) => void) =>
    setInp((prev) => {
      const n = clone(prev);
      fn(n);
      return n;
    });
  const updRow = (rid: string, k: keyof AssetRow, v: unknown) => upd((x) => Object.assign(x.assets.find((a) => a.id === rid)!, { [k]: v }));
  const failing = r.checks.filter((c) => !c.ok);
  const rows = showAll ? inp.assets : inp.assets.filter((a) => a.include);

  return (
    <>
      <h1>Intake and data: every input carries its evidence</h1>
      <p className="lead">
        Enter the site and the scheme. Each input is tagged as given by the client, sourced from public data, or our estimate. The model recalculates as you type; save a version when the inputs are ready.
        {ref && ` Changes made after an issued version are saved as a new version; if the conclusion flips, it is held for review.`}
      </p>

      <div className="kpis" style={{ position: 'sticky', top: 58, zIndex: 3, background: 'var(--bg)', paddingBlock: 8 }}>
        <Kpi label="Unlevered IRR after tax" value={pct(r.irr)} sub={`hurdle ${pct(inp.shared.discountRate, 0)}`} tone={(r.irr ?? -1) >= inp.shared.discountRate ? 'up' : 'dn'} />
        <Kpi label="Residual land value" value={qar(r.rlv)} sub={`${r.rlv >= r.land ? '+' : '−'}${qar(Math.abs(r.rlv - r.land))} vs land`} tone={r.rlv >= r.land ? 'up' : 'dn'} />
        <Kpi label="Profit on cost" value={pct(r.profitOnCost)} />
        <Kpi label="Site capacity used" value={pct(r.requiredGfa / Math.max(1, r.maxGfa), 0)} sub={`${num(r.requiredGfa)} of ${num(r.maxGfa)} sqm`} tone={r.requiredGfa <= r.maxGfa ? undefined : 'dn'} />
        <Kpi label="Model checks" value={`${r.checks.length - failing.length} / ${r.checks.length}`} sub={failing[0]?.name ?? 'all pass'} tone={failing.length ? 'dn' : 'up'} />
      </div>

      <h2>Project and site</h2>
      <div className="card fields">
        <div>
          <label htmlFor="loc">Location / submarket</label>
          <input id="loc" value={inp.location} onChange={(e) => upd((x) => void (x.location = e.target.value))} />
        </div>
        <div>
          <label htmlFor="sd">Start date (month 0, land close)</label>
          <input id="sd" type="date" value={inp.startDate} onChange={(e) => upd((x) => void (x.startDate = e.target.value))} />
        </div>
        <div>
          <label htmlFor="case">Case</label>
          <select id="case" value={inp.selectedCase} onChange={(e) => upd((x) => void (x.selectedCase = e.target.value as CaseName))}>
            <option>Base</option>
            <option>Downside</option>
            <option>Upside</option>
          </select>
        </div>
        <div>
          <label htmlFor="tax">Tax profile</label>
          <select id="tax" value={inp.taxable ? 'Taxable' : 'Exempt'} onChange={(e) => upd((x) => void (x.taxable = e.target.value === 'Taxable'))}>
            <option value="Taxable">Taxable</option>
            <option value="Exempt">Qatari / GCC owned (exempt)</option>
          </select>
        </div>
      </div>

      <div className="row between" style={{ marginTop: 26 }}>
        <h2 style={{ margin: 0 }}>Asset table</h2>
        <label className="row" style={{ gap: 6, margin: 0 }}>
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show rows not included
        </label>
      </div>
      <p className="note">Rent basis: residential QAR per unit per month; hospitality ADR per key per night; retail and office QAR per sqm per month. Sell rows use the sale price; Hold rows use rent, occupancy and exit cap rate.</p>
      <div className="scroll card" style={{ padding: 0 }}>
        <table style={{ minWidth: 1700 }}>
          <thead>
            <tr>
              <th>Asset type</th>
              <th>Include</th>
              <th>Strategy</th>
              {COLS.map(([, l]) => (
                <th key={l} className="n">
                  {l}
                </th>
              ))}
              <th>Evidence</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} style={{ opacity: a.include ? 1 : 0.55 }}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <b>{a.type}</b>
                  <div className="note">{a.cls}</div>
                </td>
                <td>
                  <input type="checkbox" aria-label={`Include ${a.type}`} checked={a.include} onChange={(e) => updRow(a.id, 'include', e.target.checked)} />
                </td>
                <td>
                  <select aria-label={`Strategy ${a.type}`} value={a.strategy} onChange={(e) => updRow(a.id, 'strategy', e.target.value)}>
                    <option>Sell</option>
                    <option>Hold</option>
                  </select>
                </td>
                {COLS.map(([k, l, isPct]) => {
                  const unused = (a.strategy === 'Sell' && ['rent', 'otherPct', 'occupancy', 'opexRatio', 'rampMonths', 'exitCap'].includes(k)) || (a.strategy === 'Hold' && ['salePrice', 'selloutMonths', 'launchMonth'].includes(k));
                  return (
                    <td key={k} className="n" style={{ background: unused ? 'var(--panel)' : undefined }}>
                      <NumIn value={a[k] as number} pctMode={isPct} onChange={(v) => updRow(a.id, k, v)} id={`${a.id}-${k}`} />
                      <span hidden>{l}</span>
                    </td>
                  );
                })}
                <td>
                  <select aria-label={`Evidence ${a.type}`} value={a.tag} onChange={(e) => updRow(a.id, 'tag', e.target.value)}>
                    {Object.entries(TAG_NAMES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input aria-label={`Source ${a.type}`} value={a.source} onChange={(e) => updRow(a.id, 'source', e.target.value)} style={{ minWidth: 260 }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Shared inputs and data library</h2>
      <p className="note">
        {tags.given} given · {tags.sourced} sourced · {tags.estimate} our estimate. In the backend phase, AI reads uploaded market reports and proposes values here; a person approves each one.
      </p>
      <div className="scroll card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Input</th>
              <th className="n">Value</th>
              <th>Unit</th>
              <th>Evidence</th>
              <th>Source and date</th>
            </tr>
          </thead>
          <tbody>
            {SHARED.map(([path, l, unit, isPct]) => {
              const t = inp.tags[path] ?? { tag: 'estimate' as EvidenceTag, source: '' };
              return (
                <tr key={path}>
                  <td>{l}</td>
                  <td className="n" style={{ width: 140 }}>
                    <NumIn id={`in-${path}`} value={get(inp, path)} pctMode={isPct} onChange={(v) => upd((x) => set(x, path, v))} />
                  </td>
                  <td className="note">{unit}</td>
                  <td style={{ width: 150 }}>
                    <select aria-label={`Evidence for ${l}`} value={t.tag} onChange={(e) => upd((x) => void (x.tags[path] = { ...t, tag: e.target.value as EvidenceTag }))}>
                      {Object.entries(TAG_NAMES).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input aria-label={`Source for ${l}`} value={t.source} placeholder="Where this number comes from" onChange={(e) => upd((x) => void (x.tags[path] = { ...t, source: e.target.value }))} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <details style={{ marginTop: 16 }}>
        <summary>Case drivers (Downside / Upside factors)</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Case</th>
                <th className="n">Sale price</th>
                <th className="n">Income</th>
                <th className="n">Hard cost</th>
                <th className="n">Absorption</th>
                <th className="n">Occupancy</th>
              </tr>
            </thead>
            <tbody>
              {(['Base', 'Downside', 'Upside'] as CaseName[]).map((c) => (
                <tr key={c}>
                  <td>{c}</td>
                  {(['price', 'income', 'cost', 'absorption', 'occupancy'] as const).map((k) => (
                    <td key={k} className="n">
                      <NumIn value={inp.cases[c][k]} onChange={(v) => upd((x) => void (x.cases[c][k] = v))} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="card" style={{ marginTop: 22 }}>
        <div className="row">
          <div style={{ flex: '1 1 260px' }}>
            <label htmlFor="vl">Version label</label>
            <input id="vl" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Design freeze, QS cost update" />
          </div>
          <button
            className="btn"
            style={{ alignSelf: 'end' }}
            onClick={() => {
              const v = runAndSave(p.id, inp, label || `Update ${p.versions.length + 1}`);
              say(`Saved as version ${v.n}${v.status === 'Held for review' ? ': conclusion flipped, held for review' : ''}`);
              nav(`/p/${p.id}/results`);
            }}
          >
            Run model and save version {p.versions.length + 1}
          </button>
          <button className="btn ghost" style={{ alignSelf: 'end' }} onClick={() => setInp(clone(ref?.inputs ?? defaultInputs()))}>
            {ref ? `Reset to v${ref.n}` : 'Reset to workbook defaults'}
          </button>
        </div>
        {failing.length > 0 && <p className="dn" style={{ marginBottom: 0 }}>Fix before relying on results: {failing.map((c) => c.name).join('; ')}.</p>}
      </div>
      {toast}
    </>
  );
}

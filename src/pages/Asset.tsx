import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { defaultValuationCases, uid } from '../engine/defaults.ts';
import { runFeasibility } from '../engine/feasibility.ts';
import type { CaseName, RentRollRow, ValuationCase, ValuationInputs } from '../engine/types.ts';
import { runValuation } from '../engine/valuation.ts';
import { Kpi, NumIn, StatusChip, useToast } from '../components/ui.tsx';
import { dateStr, num, pct, qar } from '../lib/format.ts';
import { lastIssued, type AssetState } from '../lib/model.ts';
import { useStore } from '../lib/store.tsx';

const CASES: CaseName[] = ['Downside', 'Base', 'Upside'];
const ASSUMP: [keyof ValuationCase, string, boolean][] = [
  ['rentLevel', 'Rent level vs rent roll', true],
  ['vacancy', 'Vacancy and bad debt', true],
  ['otherIncome', 'Other income a year', false],
  ['otherGrowth', 'Other income growth', true],
  ['fixedOpex', 'Fixed operating costs a year', false],
  ['opexPct', 'Operating costs, % of income', true],
  ['fixedGrowth', 'Fixed cost growth', true],
  ['repairPct', 'Repair reserve, % of income', true],
  ['marketGrowth', 'Market rent growth', true],
  ['freezeYears', 'Rent freeze (years)', false],
  ['discount', 'Discount rate', true],
  ['exitYield', 'Exit yield', true],
  ['holdYears', 'Holding period (years, 1–10)', false],
  ['sellingCost', 'Selling costs at exit', true],
];

function assetFromProject(name: string, location: string, rows: RentRollRow[]): AssetState {
  return {
    name,
    location,
    caseName: 'Base',
    inputs: { valuationDate: new Date().toISOString().slice(0, 10), currency: 'QAR', lettableArea: rows.reduce((s, r) => s + r.units * r.area, 0), rentRoll: rows, cases: defaultValuationCases() },
    loan: { amount: 0, rate: 0.065, ltvCovenant: 0.65, icrCovenant: 1.5 },
    plan: { occupancy: 0.9, noi: 0 },
  };
}

export function AssetPage() {
  const { id } = useParams();
  const { project, updateProject, saveValuation, setStatus } = useStore();
  const p = project(id!)!;
  const [toast, say] = useToast();
  const a = p.asset;
  const results = useMemo(() => (a ? Object.fromEntries(CASES.map((c) => [c, runValuation(a.inputs, c)])) : null), [a]);

  if (!a || !results) {
    const v = lastIssued(p);
    const holds = v?.inputs ? v.inputs.assets.filter((x) => x.include && x.units > 0 && x.strategy === 'Hold') : [];
    return (
      <>
        <h1>After handover: start the asset record</h1>
        <p className="lead">When the project completes, the same record switches from build costs to actual rents and costs. Hold rows from the last issued version seed the rent roll; replace them with the signed leases.</p>
        <div className="card">
          {holds.length ? (
            <p style={{ marginTop: 0 }}>Hold rows found in v{v!.n}: {holds.map((h) => `${h.type} (${num(h.units)})`).join(', ')}.</p>
          ) : (
            <p style={{ marginTop: 0 }}>No Hold rows in the last issued version: every unit is sold, so the developer’s record normally ends at handover. You can still start a record if the owner keeps part of the asset.</p>
          )}
          <button
            className="btn"
            onClick={() => {
              const r = v?.inputs ? runFeasibility(v.inputs) : null;
              const rows: RentRollRow[] = holds.map((h) => {
                const res = r?.rows.find((x) => x.id === h.id);
                const perUnit = res && h.units ? res.noi / (1 - h.opexRatio) / h.units / Math.max(0.01, h.occupancy) : 0;
                return { id: uid('rr'), name: h.type, units: h.units, area: h.areaPerUnit, contracted: Math.round(perUnit * h.occupancy), market: Math.round(perUnit), expiry: '' };
              });
              const st = assetFromProject(p.name, v?.inputs?.location ?? '', rows);
              if (r) st.plan = { occupancy: holds.length ? holds.reduce((s, h) => s + h.occupancy, 0) / holds.length : 0.9, noi: r.noi };
              updateProject(p.id, (x) => void (x.asset = st), 'After-handover record started from the last issued version');
              say('Asset record started');
            }}
          >
            Start the after-handover record
          </button>
        </div>
      </>
    );
  }

  const inp = a.inputs;
  const cur = results[a.caseName];
  const setInp = (fn: (x: ValuationInputs) => void) => updateProject(p.id, (x) => fn(x.asset!.inputs));
  const setA = (fn: (x: AssetState) => void) => updateProject(p.id, (x) => fn(x.asset!));
  const vals = p.versions.filter((v) => v.kind === 'valuation');
  const prev = [...vals].reverse().find((v) => v.status === 'Issued' || v.status === 'Locked');
  const prevVal = prev?.valuation ? runValuation(prev.valuation.inputs, prev.valuation.caseName) : null;
  const month = new Date(inp.valuationDate).getMonth();

  return (
    <>
      <h1>Asset record: the numbers keep working after handover</h1>
      <p className="lead">
        {a.name}, {a.location}. Income valuation from the rent roll, the same method as the workbook’s Built Asset Valuation sheet. Updates are marked indicative, for the owner’s decisions; a registered valuer signs a formal one when a fund or bank needs it.
      </p>
      <div className="kpis">
        <Kpi label={`Indicative value, ${a.caseName} case`} value={qar(cur.rounded, inp.currency)} sub={prevVal ? `${cur.rounded >= prevVal.rounded ? '+' : '−'}${qar(Math.abs(cur.rounded - prevVal.rounded), inp.currency)} vs last issued` : undefined} tone={prevVal ? (cur.rounded >= prevVal.rounded ? 'up' : 'dn') : undefined} />
        <Kpi label="Year 1 net operating income" value={qar(cur.year1Noi, inp.currency)} sub={a.plan.noi ? `plan ${qar(a.plan.noi, inp.currency)}` : undefined} tone={a.plan.noi ? (cur.year1Noi >= a.plan.noi ? 'up' : 'dn') : undefined} />
        <Kpi label="Net initial yield" value={pct(cur.initialYield, 2)} />
        <Kpi label="Occupancy by area" value={pct(cur.occupancy)} sub={`plan ${pct(a.plan.occupancy)}`} tone={cur.occupancy >= a.plan.occupancy ? 'up' : 'dn'} />
        <Kpi label="Value per lettable sqm" value={qar(cur.perSqm, inp.currency)} />
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Three cases</h3>
          <table>
            <thead>
              <tr>
                <th>Case</th>
                <th className="n">Value</th>
                <th className="n">Year 1 NOI</th>
                <th className="n">Yield</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {CASES.map((c) => (
                <tr key={c} style={{ fontWeight: c === a.caseName ? 700 : 400 }}>
                  <td>{c}</td>
                  <td className="n">{qar(results[c].rounded, inp.currency)}</td>
                  <td className="n">{qar(results[c].year1Noi, inp.currency)}</td>
                  <td className="n">{pct(results[c].initialYield, 2)}</td>
                  <td>
                    {c !== a.caseName && (
                      <button className="btn ghost sm" onClick={() => setA((x) => void (x.caseName = c))}>
                        Show
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>Value update calendar</h3>
          <div className="month">
            {'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').map((m, i) => (
              <div key={m} className={i === 5 || i === 11 ? 'v' : i % 3 === 2 ? 'i' : ''} style={i === month ? { outline: '2px solid var(--ink)' } : undefined}>
                {m}
              </div>
            ))}
          </div>
          <p className="note">Maroon: mid-year and annual value updates. Gold: quarterly investor updates. Outlined: this valuation date. Refinancing, loan-to-value checks and sale can happen any time.</p>
          <div className="row">
            <div style={{ flex: '1 1 150px' }}>
              <label htmlFor="vdate">Valuation date</label>
              <input id="vdate" type="date" value={inp.valuationDate} onChange={(e) => setInp((x) => void (x.valuationDate = e.target.value))} />
            </div>
            <div style={{ flex: '1 1 150px' }}>
              <label htmlFor="cur">Currency</label>
              <select id="cur" value={inp.currency} onChange={(e) => setInp((x) => void (x.currency = e.target.value))}>
                <option>QAR</option>
                <option>SAR</option>
                <option>AED</option>
              </select>
            </div>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            {(['Mid-year', 'Annual', 'Ad hoc'] as const).map((t) => (
              <button
                key={t}
                className="btn sm"
                onClick={() => {
                  const v = saveValuation(p.id, inp, a.caseName, t);
                  say(`${t} value update saved as v${v.n}`);
                }}
              >
                Save {t.toLowerCase()} update
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="row between" style={{ marginTop: 24 }}>
        <h2 style={{ margin: 0 }}>Rent roll</h2>
        <button className="btn ghost sm" onClick={() => setInp((x) => void x.rentRoll.push({ id: uid('rr'), name: 'New tenant', units: 1, area: 100, contracted: 0, market: 0, expiry: '' }))}>
          Add row
        </button>
      </div>
      <p className="note">Rents are per unit per year. A row with zero contracted rent counts as vacant. In the backend phase AI reads an uploaded rent roll or lease file into this table for review.</p>
      <div className="scroll card" style={{ padding: 0 }}>
        <table style={{ minWidth: 860 }}>
          <thead>
            <tr>
              <th>Tenant or unit type</th>
              <th className="n">Units</th>
              <th className="n">Area per unit (sqm)</th>
              <th className="n">Contracted rent / unit / yr</th>
              <th className="n">Market rent / unit / yr</th>
              <th>Lease expiry</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {inp.rentRoll.map((r, i) => (
              <tr key={r.id}>
                <td>
                  <input aria-label="Tenant" value={r.name} onChange={(e) => setInp((x) => void (x.rentRoll[i].name = e.target.value))} />
                </td>
                {(['units', 'area', 'contracted', 'market'] as const).map((k) => (
                  <td key={k} className="n">
                    <NumIn value={r[k]} onChange={(v) => setInp((x) => void (x.rentRoll[i][k] = v))} />
                  </td>
                ))}
                <td>
                  <input aria-label="Lease expiry" value={r.expiry ?? ''} placeholder="YYYY-MM" onChange={(e) => setInp((x) => void (x.rentRoll[i].expiry = e.target.value))} />
                </td>
                <td>
                  <button className="btn ghost sm" onClick={() => setInp((x) => void x.rentRoll.splice(i, 1))} aria-label={`Remove ${r.name}`}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
            <tr className="total">
              <td>Total</td>
              <td className="n">{num(inp.rentRoll.reduce((s, r) => s + r.units, 0))}</td>
              <td className="n">{num(inp.rentRoll.reduce((s, r) => s + r.units * r.area, 0))} sqm</td>
              <td className="n">{qar(cur.contracted / (1 + inp.cases[a.caseName].rentLevel), inp.currency)}</td>
              <td className="n">{qar(cur.market / (1 + inp.cases[a.caseName].rentLevel), inp.currency)}</td>
              <td colSpan={2} />
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Assumptions by case</h2>
      <div className="scroll card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Assumption</th>
              {CASES.map((c) => (
                <th key={c} className="n">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ASSUMP.map(([k, l, isPct]) => (
              <tr key={k}>
                <td>{l}</td>
                {CASES.map((c) => (
                  <td key={c} className="n" style={{ width: 150 }}>
                    <NumIn value={inp.cases[c][k] as number} pctMode={isPct} onChange={(v) => setInp((x) => void ((x.cases[c][k] as number) = v))} />
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td>Move to market rent after any freeze</td>
              {CASES.map((c) => (
                <td key={c} className="n">
                  <input type="checkbox" aria-label={`Move to market ${c}`} checked={inp.cases[c].moveToMarket} onChange={(e) => setInp((x) => void (x.cases[c].moveToMarket = e.target.checked))} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <details style={{ marginTop: 16 }} open>
        <summary>Annual cash flow, {a.caseName} case</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th className="n">Gross rent</th>
                <th className="n">Vacancy</th>
                <th className="n">Other</th>
                <th className="n">Opex</th>
                <th className="n">Repairs</th>
                <th className="n">NOI</th>
                <th className="n">Exit</th>
                <th className="n">Present value</th>
              </tr>
            </thead>
            <tbody>
              {cur.years
                .filter((y) => y.cash > 0)
                .map((y) => (
                  <tr key={y.year}>
                    <td>{y.year}</td>
                    <td className="n">{num(y.gross)}</td>
                    <td className="n">{num(-y.vacancy)}</td>
                    <td className="n">{num(y.other)}</td>
                    <td className="n">{num(-y.opex)}</td>
                    <td className="n">{num(-y.repair)}</td>
                    <td className="n">{num(y.noi)}</td>
                    <td className="n">{y.exit ? num(y.exit) : '–'}</td>
                    <td className="n">{num(y.pv)}</td>
                  </tr>
                ))}
              <tr className="total">
                <td colSpan={8}>Market value (sum of present values)</td>
                <td className="n">{num(cur.value)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>

      <h2>Value updates saved on this record</h2>
      {vals.length === 0 ? (
        <p className="note">None yet. Save a mid-year or annual update above.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Version</th>
                <th>Update</th>
                <th>Valuation date</th>
                <th>Case</th>
                <th className="n">Value</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...vals].reverse().map((v) => {
                const r = runValuation(v.valuation!.inputs, v.valuation!.caseName);
                return (
                  <tr key={v.id}>
                    <td>v{v.n}</td>
                    <td>{v.label}</td>
                    <td>{dateStr(v.valuation!.inputs.valuationDate)}</td>
                    <td>{v.valuation!.caseName}</td>
                    <td className="n">{qar(r.rounded, v.valuation!.inputs.currency)}</td>
                    <td>
                      <StatusChip status={v.status} />
                    </td>
                    <td>
                      {v.status === 'Draft' && (
                        <button className="btn sm" onClick={() => setStatus(p.id, v.id, 'Issued', 'reviewed and issued as indicative')}>
                          Review and issue
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="row" style={{ marginTop: 18 }}>
        <Link className="btn" to="../packs">
          Investor and lender packs →
        </Link>
      </div>
      {toast}
    </>
  );
}

import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { runFeasibility, sensitivity } from '../engine/feasibility.ts';
import { Bars, CashChart, Heat, Kpi, StatusChip } from '../components/ui.tsx';
import { dateTime, monthDate, mult, num, pct, qar } from '../lib/format.ts';
import { viable } from '../lib/report.ts';
import { useStore } from '../lib/store.tsx';

export function ResultsPage() {
  const { id } = useParams();
  const { project } = useStore();
  const p = project(id!)!;
  const fv = p.versions.filter((v) => v.kind === 'feasibility');
  const [vid, setVid] = useState(fv[fv.length - 1]?.id);
  const v = fv.find((x) => x.id === vid) ?? fv[fv.length - 1];
  const r = useMemo(() => (v?.inputs ? runFeasibility(v.inputs) : null), [v]);
  const grid = useMemo(() => (v?.inputs ? sensitivity(v.inputs) : null), [v]);
  if (!v || !r || !grid) return <p>No version yet. <Link to="../inputs">Enter inputs and run the model.</Link></p>;
  const inp = v.inputs!;
  const ok = viable(r, inp);
  const years = Array.from({ length: Math.ceil(r.months.length / 12) }, (_, y) => {
    const ms = r.months.filter((m) => Math.floor(Math.max(0, m.t - 1) / 12) === y && (y > 0 || m.t <= 12));
    const s = (k: keyof (typeof ms)[0]) => ms.reduce((a, m) => a + (m[k] as number), 0);
    return { y: y + 1, rec: s('salesReceipts') + s('opIncome') + s('exitProceeds'), cost: s('devCost') + s('opCosts') + s('salesMkt'), tax: s('tax'), net: s('afterTax'), eq: s('equity') };
  }).filter((x) => Math.abs(x.rec) + Math.abs(x.cost) > 1);

  return (
    <>
      <div className="row between">
        <div>
          <h1>
            {ok ? 'The scheme clears the hurdle and supports the land price' : 'At these inputs the scheme does not support the land price'}
          </h1>
          <p className="lead" style={{ marginBottom: 8 }}>
            Version {v.n} · {v.label} · {inp.selectedCase} case · saved {dateTime(v.createdAt)} by {v.by}
          </p>
        </div>
        <div className="row">
          <label htmlFor="vsel" style={{ margin: 0 }}>
            Version
          </label>
          <select id="vsel" value={v.id} onChange={(e) => setVid(e.target.value)} style={{ width: 'auto' }}>
            {fv.map((x) => (
              <option key={x.id} value={x.id}>
                v{x.n} · {x.label} · {x.status}
              </option>
            ))}
          </select>
          <StatusChip status={v.status} />
        </div>
      </div>

      <div className="kpis">
        <Kpi label="Unlevered IRR after tax" value={pct(r.irr)} sub={`hurdle ${pct(inp.shared.discountRate, 0)}`} tone={(r.irr ?? -1) >= inp.shared.discountRate ? 'up' : 'dn'} />
        <Kpi label="Equity IRR" value={pct(r.equityIrr)} sub={`${mult(r.equityMultiple)} multiple`} />
        <Kpi label="Profit on cost" value={pct(r.profitOnCost)} sub={qar(r.devProfit)} />
        <Kpi label="Residual land value" value={qar(r.rlv)} sub={`land assumed ${qar(r.land)}`} tone={r.rlv >= r.land ? 'up' : 'dn'} />
        <Kpi label="Peak equity" value={qar(r.peakEquity)} sub={`peak debt ${qar(r.peakDebt)}`} />
        <Kpi label="Total value" value={qar(r.totalValue)} sub={`cost ${qar(r.tdc)}`} />
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Cumulative cash flow</h3>
          <CashChart months={r.months} startLabel={(t) => monthDate(inp.startDate, t).slice(-4)} />
          <p className="note">
            Completion month {r.completionMonth}, sales handover month {r.handoverMonth}, tax paid in month {r.taxMonth}.
          </p>
        </div>
        <div className="card">
          <h3>Cost plan</h3>
          <Bars
            rows={[
              ['Land + acquisition', r.land + r.landAcq],
              ['Hard construction', r.hard],
              ['Soft costs', r.soft],
              ['Contingency', r.cont],
              ['Infrastructure', r.infra],
              ['Sales and marketing', r.salesMkt],
              ['Interest', r.totalInterest],
            ]}
          />
          <p className="note">Development cost before sales and finance: {qar(r.tdc)}. Hard cost {qar(r.hard / Math.max(1, r.requiredGfa))} per GFA sqm.</p>
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Unlevered IRR by cost (rows) and revenue (columns)</h3>
          <Heat grid={grid} metric="irr" hurdle={inp.shared.discountRate} mark={[2, 2]} />
        </div>
        <div className="card">
          <h3>Residual land value by cost and revenue</h3>
          <Heat grid={grid} metric="rlv" hurdle={r.land} mark={[2, 2]} />
        </div>
      </div>

      <h2>Summary by asset type</h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Asset type</th>
              <th>Strategy</th>
              <th className="n">Units</th>
              <th className="n">Net sqm</th>
              <th className="n">GFA sqm</th>
              <th className="n">Cost</th>
              <th className="n">Value</th>
              <th className="n">Stabilised NOI</th>
              <th className="n">Profit</th>
            </tr>
          </thead>
          <tbody>
            {r.rows
              .filter((x) => x.active && x.units > 0)
              .map((x) => (
                <tr key={x.id}>
                  <td>{x.type}</td>
                  <td>{x.strategy}</td>
                  <td className="n">{num(x.units)}</td>
                  <td className="n">{num(x.netArea)}</td>
                  <td className="n">{num(x.gfa)}</td>
                  <td className="n">{qar(x.totalCost)}</td>
                  <td className="n">{qar(x.saleValue + x.exitValue)}</td>
                  <td className="n">{x.noi ? qar(x.noi) : '–'}</td>
                  <td className={`n ${x.profit < 0 ? 'dn' : ''}`}>{qar(x.profit)}</td>
                </tr>
              ))}
            <tr className="total">
              <td>Total</td>
              <td />
              <td className="n">{num(r.resUnits + r.keys)}</td>
              <td className="n">{num(r.netArea)}</td>
              <td className="n">{num(r.requiredGfa)}</td>
              <td className="n">{qar(r.tdc)}</td>
              <td className="n">{qar(r.totalValue)}</td>
              <td className="n">{r.noi ? qar(r.noi) : '–'}</td>
              <td className="n">{qar(r.devProfit)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Model checks</h3>
          {r.checks.map((c) => (
            <div key={c.name} style={{ padding: '3px 0', fontSize: 14 }}>
              <span className={c.ok ? 'up' : 'dn'}>{c.ok ? '✓' : '✕'}</span> {c.name}
              {c.detail && <span className="note"> · {c.detail}</span>}
            </div>
          ))}
        </div>
        <div className="card">
          <h3>Finance and other indicators</h3>
          <table>
            <tbody>
              {[
                ['Debt facility', qar(r.facility)],
                ['Total interest', qar(r.totalInterest)],
                ['Unlevered profit after tax', qar(r.unleveredProfitAfterTax)],
                ['Break-even sale rate, Sell rows', `${qar(r.breakEvenSaleRate)} / net sqm`],
                ['Stabilised NOI, Hold rows', qar(r.noi)],
                ['Yield on cost, Hold rows', r.noi ? pct(r.yieldOnCost) : '–'],
              ].map(([k, val]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td className="n">{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <details style={{ marginTop: 16 }}>
        <summary>Annual cash flow (from the monthly model)</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th className="n">Receipts</th>
                <th className="n">Costs</th>
                <th className="n">Tax</th>
                <th className="n">Net after tax</th>
                <th className="n">Equity cash flow</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y) => (
                <tr key={y.y}>
                  <td>Year {y.y}</td>
                  <td className="n">{qar(y.rec)}</td>
                  <td className="n">{qar(-y.cost)}</td>
                  <td className="n">{qar(-y.tax)}</td>
                  <td className={`n ${y.net < 0 ? 'dn' : ''}`}>{qar(y.net)}</td>
                  <td className={`n ${y.eq < 0 ? 'dn' : ''}`}>{qar(y.eq)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <div className="row" style={{ marginTop: 20 }}>
        <Link className="btn" to="../report">
          Build the report →
        </Link>
        <Link className="btn ghost" to="../inputs">
          Change inputs
        </Link>
      </div>
    </>
  );
}

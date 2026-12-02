import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { runFeasibility } from '../engine/feasibility.ts';
import { runValuation } from '../engine/valuation.ts';
import { NumIn } from '../components/ui.tsx';
import { dateStr, pct, qar } from '../lib/format.ts';
import { lastIssued } from '../lib/model.ts';
import { useStore } from '../lib/store.tsx';

export function PacksPage() {
  const { id } = useParams();
  const { project, updateProject } = useStore();
  const p = project(id!)!;
  const [view, setView] = useState<'investor' | 'lender'>('investor');
  const a = p.asset;
  if (!a) return <p>Start the asset record first.</p>;
  const cur = runValuation(a.inputs, a.caseName);
  const vals = p.versions.filter((v) => v.kind === 'valuation');
  const issued = vals.filter((v) => v.status === 'Issued' || v.status === 'Locked');
  const prevV = issued[issued.length - 1];
  const prev = prevV?.valuation ? runValuation(prevV.valuation.inputs, prevV.valuation.caseName) : null;
  const feas = lastIssued(p);
  const fr = feas?.inputs ? runFeasibility(feas.inputs) : null;
  const L = a.loan;
  const ltv = cur.rounded > 0 ? L.amount / cur.rounded : 0;
  const icr = L.amount > 0 ? cur.year1Noi / (L.amount * L.rate) : 0;
  const setLoan = (k: keyof typeof L, v: number) => updateProject(p.id, (x) => void (x.asset!.loan[k] = v));
  const c = a.inputs.currency;
  const delta = (now: number, before: number | undefined, f: (x: number) => string) =>
    before === undefined ? '–' : `${now >= before ? '+' : '−'}${f(Math.abs(now - before))}`;

  return (
    <>
      <h1>Investor and lender packs: views of the same record</h1>
      <p className="lead">Each pack is produced from the current asset record, not rebuilt. Lock a version on the Lock & share page before sending it to a bank or fund.</p>
      <div className="tabs noprint">
        <button className={view === 'investor' ? 'on' : ''} onClick={() => setView('investor')}>
          Investor update
        </button>
        <button className={view === 'lender' ? 'on' : ''} onClick={() => setView('lender')}>
          Lender pack
        </button>
      </div>

      {view === 'investor' ? (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>
            {a.name}: investor update, {dateStr(a.inputs.valuationDate)}
          </h2>
          <p className="note">Indicative, for the owner’s decisions. {a.caseName} case.</p>
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th className="n">Now</th>
                <th className="n">Last issued update</th>
                <th className="n">Change</th>
                <th className="n">Plan / original feasibility</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Indicative value</td>
                <td className="n">{qar(cur.rounded, c)}</td>
                <td className="n">{prev ? qar(prev.rounded, c) : '–'}</td>
                <td className="n">{delta(cur.rounded, prev?.rounded, (x) => qar(x, c))}</td>
                <td className="n">{fr ? qar(fr.exitValue, 'QAR') : '–'}</td>
              </tr>
              <tr>
                <td>Net operating income, year 1</td>
                <td className="n">{qar(cur.year1Noi, c)}</td>
                <td className="n">{prev ? qar(prev.year1Noi, c) : '–'}</td>
                <td className="n">{delta(cur.year1Noi, prev?.year1Noi, (x) => qar(x, c))}</td>
                <td className="n">{a.plan.noi ? qar(a.plan.noi, c) : '–'}</td>
              </tr>
              <tr>
                <td>Occupancy by area</td>
                <td className="n">{pct(cur.occupancy)}</td>
                <td className="n">{prev ? pct(prev.occupancy) : '–'}</td>
                <td className="n">{delta(cur.occupancy * 100, prev ? prev.occupancy * 100 : undefined, (x) => `${x.toFixed(1)} pts`)}</td>
                <td className="n">{pct(a.plan.occupancy)}</td>
              </tr>
              <tr>
                <td>Net initial yield</td>
                <td className="n">{pct(cur.initialYield, 2)}</td>
                <td className="n">{prev ? pct(prev.initialYield, 2) : '–'}</td>
                <td className="n">{delta(cur.initialYield * 100, prev ? prev.initialYield * 100 : undefined, (x) => `${x.toFixed(2)} pts`)}</td>
                <td className="n">–</td>
              </tr>
            </tbody>
          </table>
          <h3 style={{ marginTop: 18 }}>Leases expiring in the next 24 months</h3>
          <ul>
            {a.inputs.rentRoll
              .filter((r) => r.expiry && new Date(r.expiry + '-01') < new Date(new Date(a.inputs.valuationDate).setMonth(new Date(a.inputs.valuationDate).getMonth() + 24)))
              .map((r) => (
                <li key={r.id}>
                  {r.name}: {r.expiry}, {qar(r.units * r.contracted, c)} a year
                </li>
              ))}
          </ul>
          <div className="row noprint" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
        </div>
      ) : (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>
            {a.name}: lender pack, {dateStr(a.inputs.valuationDate)}
          </h2>
          <div className="fields noprint" style={{ marginBottom: 14 }}>
            <div>
              <label htmlFor="la">Loan outstanding ({c})</label>
              <NumIn id="la" value={L.amount} onChange={(v) => setLoan('amount', v)} />
            </div>
            <div>
              <label htmlFor="lr">Interest rate %</label>
              <NumIn id="lr" value={L.rate} pctMode onChange={(v) => setLoan('rate', v)} />
            </div>
            <div>
              <label htmlFor="lc">LTV covenant %</label>
              <NumIn id="lc" value={L.ltvCovenant} pctMode onChange={(v) => setLoan('ltvCovenant', v)} />
            </div>
            <div>
              <label htmlFor="ic">Interest cover covenant (x)</label>
              <NumIn id="ic" value={L.icrCovenant} onChange={(v) => setLoan('icrCovenant', v)} />
            </div>
          </div>
          <table>
            <tbody>
              <tr>
                <td>Indicative value ({a.caseName} case)</td>
                <td className="n">{qar(cur.rounded, c)}</td>
                <td />
              </tr>
              <tr>
                <td>Loan to value</td>
                <td className="n">{pct(ltv)}</td>
                <td>{L.amount ? <span className={`chip ${ltv <= L.ltvCovenant ? 'ok' : 'bad'}`}>{ltv <= L.ltvCovenant ? 'Within' : 'Breach'} covenant {pct(L.ltvCovenant, 0)}</span> : null}</td>
              </tr>
              <tr>
                <td>Interest cover (NOI / interest)</td>
                <td className="n">{L.amount ? `${icr.toFixed(2)}x` : '–'}</td>
                <td>{L.amount ? <span className={`chip ${icr >= L.icrCovenant ? 'ok' : 'bad'}`}>{icr >= L.icrCovenant ? 'Within' : 'Breach'} covenant {L.icrCovenant.toFixed(2)}x</span> : null}</td>
              </tr>
              <tr>
                <td>Headroom: value fall before LTV breach</td>
                <td className="n">{L.amount && cur.rounded ? pct(1 - L.amount / L.ltvCovenant / cur.rounded) : '–'}</td>
                <td />
              </tr>
              <tr>
                <td>Downside case value</td>
                <td className="n">{qar(runValuation(a.inputs, 'Downside').rounded, c)}</td>
                <td className="note">LTV {L.amount ? pct(L.amount / Math.max(1, runValuation(a.inputs, 'Downside').rounded)) : '–'}</td>
              </tr>
            </tbody>
          </table>
          <p className="note">A bank that relies on the value needs a formal valuation signed by a registered, independent valuer. Request one on the Signature page.</p>
          <div className="row noprint">
            <button className="btn" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
        </div>
      )}
    </>
  );
}

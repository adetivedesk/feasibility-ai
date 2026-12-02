// Checks the TypeScript engines against values computed by the client's Excel workbook.
import { runFeasibility, sensitivity } from '../src/engine/feasibility.ts';
import { defaultInputs, defaultValuationCases } from '../src/engine/defaults.ts';
import { runValuation } from '../src/engine/valuation.ts';

let fail = 0;
const expect = (name: string, got: number, want: number, tol = 1e-4) => {
  const ok = Math.abs(got - want) <= Math.abs(want) * tol + 1e-6;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got.toFixed(6)}, Excel ${want.toFixed(6)}`);
};

const r = runFeasibility(defaultInputs());
expect('Unlevered after-tax IRR', r.irr!, 0.161788243434);
expect('Equity IRR', r.equityIrr!, 0.281103576108648);
expect('Equity multiple', r.equityMultiple, 1.71406247141376);
expect('Profit on cost', r.profitOnCost, 0.211780121816302);
expect('Residual land value', r.rlv, 25486767.4141555);
expect('Peak equity', r.peakEquity, 20447661.5227239);
expect('Total development cost', r.tdc, 121020363.414634);
expect('Sell-out value', r.selloutValue, 150292500);
expect('Peak debt', r.peakDebt, 53961009.6101171);
expect('Total interest', r.totalInterest, 8373138.20650056);
expect('Unlevered profit after tax', r.unleveredProfitAfterTax, 23639657.9268293);
console.log('Checks:', r.checks.filter((c) => !c.ok).map((c) => c.name).join(', ') || 'all pass');

const g = sensitivity(defaultInputs());
expect('Sens IRR cost 0.8 / rev 0.8', g[0][0].irr!, 0.118283715982191, 1e-3);
expect('Sens IRR cost 1.2 / rev 1.2', g[4][4].irr!, 0.195653901345527, 1e-3);
expect('Sens RLV cost 1.1 / rev 0.9', g[3][1].rlv, 5785017.01265961, 1e-3);

// Built Asset Valuation, Base case of the Riyadh test (rent freeze 4.25 years)
const vc = defaultValuationCases();
const v = runValuation(
  {
    valuationDate: '2026-06-30', currency: 'SAR', lettableArea: 3281,
    rentRoll: [
      { id: 'a', name: '2-bed', units: 20, area: 158.6, contracted: 60000, market: 60000 },
      { id: 'b', name: '1-bed', units: 1, area: 109, contracted: 45000, market: 45000 },
    ],
    cases: { ...vc, Base: { ...vc.Base, freezeYears: 4.25 } },
  },
  'Base',
);
expect('Built asset market value (Base)', v.value, 11757553.1645838);
expect('Year 1 NOI', v.year1Noi, 1017165);
process.exit(fail ? 1 : 0);

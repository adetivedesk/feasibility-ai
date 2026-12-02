// Stage 3 engine: income-method valuation of a completed, let building.
// Port of the workbook's "Built Asset Valuation" sheet (annual DCF, exit at the end of the hold).
import type { CaseName, ValuationInputs, ValuationResult, ValuationYear } from './types.ts';

export function runValuation(inp: ValuationInputs, caseName: CaseName): ValuationResult {
  const c = inp.cases[caseName];
  const contracted = inp.rentRoll.reduce((s, r) => s + r.units * r.contracted, 0) * (1 + c.rentLevel);
  const market = inp.rentRoll.reduce((s, r) => s + r.units * r.market, 0) * (1 + c.rentLevel);
  const letArea = inp.rentRoll.reduce((s, r) => s + (r.contracted > 0 ? r.units * r.area : 0), 0);
  const totArea = inp.rentRoll.reduce((s, r) => s + r.units * r.area, 0);
  const years: ValuationYear[] = [];
  const hold = Math.max(1, Math.min(10, Math.round(c.holdYears)));

  const yearCash = (y: number) => {
    const frozenShare = Math.max(0, Math.min(1, c.freezeYears - (y - 1)));
    const grownMarket = market * Math.pow(1 + c.marketGrowth, y - 1);
    const after = c.moveToMarket ? grownMarket : contracted * Math.pow(1 + c.marketGrowth, y - 1);
    // Year 1 always bills the contracted roll; later years move to market (or grow) once any freeze ends.
    const gross = frozenShare * contracted + (1 - frozenShare) * (y === 1 && c.freezeYears <= 0 ? contracted : after);
    const vac = gross * c.vacancy;
    const other = c.otherIncome * Math.pow(1 + c.otherGrowth, y - 1);
    const effective = gross - vac + other;
    const opex = c.fixedOpex * Math.pow(1 + c.fixedGrowth, y - 1) + effective * c.opexPct;
    const repair = effective * c.repairPct;
    return { frozenShare, gross, vacancy: vac, other, effective, opex, repair, noi: effective - opex - repair };
  };

  let value = 0;
  for (let y = 1; y <= hold + 1; y++) {
    const yc = yearCash(y);
    const exit = y === hold ? (yearCash(hold + 1).noi / c.exitYield) * (1 - c.sellingCost) : 0;
    const cash = y <= hold ? yc.noi + exit : 0;
    const df = Math.pow(1 + c.discount, -y);
    const pv = cash * df;
    if (y <= hold) value += pv;
    years.push({ year: y, ...yc, exit, cash, df, pv });
  }
  const year1Noi = years[0].noi;
  return {
    value,
    rounded: Math.round(value / 100_000) * 100_000,
    perSqm: inp.lettableArea > 0 ? value / inp.lettableArea : 0,
    year1Noi,
    initialYield: value > 0 ? year1Noi / value : 0,
    contracted,
    market,
    occupancy: totArea > 0 ? letArea / totArea : 0,
    years,
  };
}

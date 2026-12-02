// Default inputs taken from the client's workbook, Assumptions sheet (Base case).
import type { AssetClass, AssetRow, EvidenceTag, FeasibilityInputs, Strategy, ValuationCase } from './types.ts';

type R = [string, AssetClass, boolean, Strategy, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, string, EvidenceTag];

// type, class, include, strategy, units, area, eff, hard, soft, cont, sale, sellout, launch, rent, other, occ, opex, ramp, cap, source, tag
const ROWS: R[] = [
  ['Studio', 'Residential', false, 'Sell', 0, 45, 0.82, 4500, 0.15, 0.1, 10365, 24, 9, 7000, 0, 0.92, 0.25, 12, 0.08, 'Editable placeholder', 'estimate'],
  ['1BR', 'Residential', true, 'Sell', 60, 75, 0.82, 4500, 0.15, 0.1, 10365, 24, 9, 8355, 0, 0.92, 0.25, 12, 0.08, 'Sale price proxy: Lusail apartment average (ValuStrat)', 'sourced'],
  ['2BR', 'Residential', true, 'Sell', 60, 115, 0.82, 4500, 0.15, 0.1, 10365, 24, 9, 10680, 0, 0.92, 0.25, 12, 0.08, 'Sale price proxy: Lusail apartment average (ValuStrat)', 'sourced'],
  ['3BR', 'Residential', true, 'Sell', 20, 155, 0.82, 4500, 0.15, 0.1, 10365, 24, 9, 14100, 0, 0.92, 0.25, 12, 0.08, 'Sale price proxy: Lusail apartment average (ValuStrat)', 'sourced'],
  ['Hotel 5-star', 'Hospitality', false, 'Hold', 100, 42, 0.45, 11300, 0.15, 0.1, 0, 24, 9, 653, 0.6, 0.68, 0.68, 24, 0.09, 'ADR: five-star QAR 653 (ValuStrat)', 'sourced'],
  ['Hotel 4-star', 'Hospitality', false, 'Hold', 120, 32, 0.48, 8100, 0.15, 0.1, 0, 24, 9, 247, 0.4, 0.68, 0.65, 24, 0.09, 'ADR: four-star QAR 247 (ValuStrat)', 'sourced'],
  ['Serviced apartments', 'Hospitality', false, 'Hold', 60, 60, 0.78, 5300, 0.15, 0.1, 0, 24, 9, 250, 0.1, 0.68, 0.55, 18, 0.085, 'No benchmark found; placeholder', 'estimate'],
  ['Mall / podium retail', 'Retail', false, 'Hold', 20, 100, 0.7, 5300, 0.15, 0.1, 0, 24, 9, 177, 0, 0.82, 0.2, 24, 0.085, 'ValuStrat median shopping-centre rent', 'sourced'],
  ['Lifestyle / F&B retail', 'Retail', false, 'Hold', 10, 150, 0.75, 5300, 0.15, 0.1, 0, 24, 9, 265, 0, 0.85, 0.2, 18, 0.085, 'Knight Frank lifestyle retail / F&B', 'sourced'],
  ['Office Grade A', 'Office', false, 'Hold', 6, 1000, 0.8, 5300, 0.15, 0.1, 0, 24, 9, 115, 0, 0.88, 0.15, 24, 0.08, 'ValuStrat average Grade A office rent', 'sourced'],
  ['Office Grade B', 'Office', false, 'Hold', 4, 1000, 0.8, 4400, 0.15, 0.1, 0, 24, 9, 92, 0, 0.8, 0.15, 24, 0.09, 'No Grade B benchmark; set below Grade A', 'estimate'],
];

let seq = 0;
export const uid = (p = 'id') => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function defaultAssets(): AssetRow[] {
  return ROWS.map((r, i) => ({
    id: `row-${i}`,
    type: r[0],
    cls: r[1],
    include: r[2],
    strategy: r[3],
    units: r[4],
    areaPerUnit: r[5],
    efficiency: r[6],
    hardCost: r[7],
    softPct: r[8],
    contPct: r[9],
    salePrice: r[10],
    selloutMonths: r[11],
    launchMonth: r[12],
    rent: r[13],
    otherPct: r[14],
    occupancy: r[15],
    opexRatio: r[16],
    rampMonths: r[17],
    exitCap: r[18],
    source: r[19],
    tag: r[20],
  }));
}

export function defaultInputs(): FeasibilityInputs {
  return {
    location: 'Lusail / Marina District',
    startDate: '2027-01-01',
    plotArea: 5000,
    far: 4,
    selectedCase: 'Base',
    taxable: true,
    assets: defaultAssets(),
    timing: { predev: 6, construction: 30, infraMonths: 6, handoverLag: 1, exitMonth: 120 },
    shared: {
      escalation: 0,
      discountRate: 0.1,
      exitCostPct: 0,
      infraCost: 5_000_000,
      landPrice: 3278,
      landAcqPct: 0.01,
      salesMktPct: 0.02,
    },
    finance: { ltc: 0.55, interest: 0.08, commitFee: 0.01, taxRate: 0.1 },
    payPlan: { booking: 0.1, construction: 0.5, handover: 0.4 },
    cases: {
      Base: { price: 1, income: 1, cost: 1, absorption: 1, occupancy: 1 },
      Downside: { price: 0.9, income: 0.92, cost: 1.12, absorption: 0.6667, occupancy: 0.9 },
      Upside: { price: 1.07, income: 1.05, cost: 0.96, absorption: 1.3333, occupancy: 1.02 },
    },
    sens: { revenue: 1, cost: 1 },
    tags: {
      plotArea: { tag: 'given', source: 'Client intake form' },
      far: { tag: 'given', source: 'Client; zoning letter to confirm' },
      'shared.landPrice': { tag: 'estimate', source: 'Qatar-wide median proxy; submarket check pending' },
      'shared.infraCost': { tag: 'estimate', source: 'Illustrative lump sum; replace with cost plan' },
      'shared.discountRate': { tag: 'estimate', source: 'Our estimate' },
      'timing.construction': { tag: 'estimate', source: 'Planning assumption; QS to confirm' },
      'finance.taxRate': { tag: 'sourced', source: 'Invest Qatar: 10% on taxable income' },
      'finance.ltc': { tag: 'estimate', source: 'Illustrative leverage assumption' },
      'finance.interest': { tag: 'estimate', source: 'Illustrative financing assumption' },
      'shared.salesMktPct': { tag: 'estimate', source: 'Editable assumption' },
    },
  };
}

// Valuation case defaults adapted for Qatar (no rent freeze). Values from the
// Built Asset Valuation sheet's Downside / Base / Upside columns.
export function defaultValuationCases(): Record<'Base' | 'Downside' | 'Upside', ValuationCase> {
  const common = { otherIncome: 0, fixedOpex: 0, freezeYears: 0, moveToMarket: true, holdYears: 10, sellingCost: 0.02 };
  return {
    Downside: { ...common, rentLevel: -0.084, vacancy: 0.1, otherGrowth: 0.015, opexPct: 0.15, fixedGrowth: 0.015, repairPct: 0.02, marketGrowth: 0.015, discount: 0.11, exitYield: 0.09 },
    Base: { ...common, rentLevel: 0, vacancy: 0.05, otherGrowth: 0.02, opexPct: 0.12, fixedGrowth: 0.02, repairPct: 0.02, marketGrowth: 0.02, discount: 0.105, exitYield: 0.085 },
    Upside: { ...common, rentLevel: 0.1, vacancy: 0.03, otherGrowth: 0.025, opexPct: 0.1, fixedGrowth: 0.025, repairPct: 0.02, marketGrowth: 0.025, discount: 0.1, exitYield: 0.08 },
  };
}

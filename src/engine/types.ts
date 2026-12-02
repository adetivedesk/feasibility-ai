// Types shared by the calculation engines and the app.
// Field names follow the client's Excel model (Qatar_Mixed_Use_Feasibility_Model v1.xlsx).

export type EvidenceTag = 'given' | 'sourced' | 'estimate';
export type AssetClass = 'Residential' | 'Hospitality' | 'Retail' | 'Office';
export type Strategy = 'Sell' | 'Hold';
export type CaseName = 'Base' | 'Downside' | 'Upside';

export interface AssetRow {
  id: string;
  type: string;
  cls: AssetClass;
  include: boolean;
  strategy: Strategy;
  units: number; // units / keys / lettable units
  areaPerUnit: number; // net sqm per unit or key
  efficiency: number; // net-to-gross
  hardCost: number; // QAR per GFA sqm
  softPct: number; // % of hard
  contPct: number; // % of hard
  salePrice: number; // QAR per net sqm (Sell)
  selloutMonths: number;
  launchMonth: number;
  rent: number; // Residential: QAR/unit/month; Hospitality: ADR QAR/key/night; Retail/Office: QAR/sqm/month
  otherPct: number; // other income, % of primary (Hospitality only)
  occupancy: number; // stabilised
  opexRatio: number;
  rampMonths: number;
  exitCap: number;
  source: string;
  tag: EvidenceTag;
}

export interface CaseDrivers {
  price: number;
  income: number;
  cost: number;
  absorption: number;
  occupancy: number;
}

export interface FeasibilityInputs {
  location: string;
  startDate: string; // ISO date, month 0
  plotArea: number;
  far: number;
  selectedCase: CaseName;
  taxable: boolean;
  assets: AssetRow[];
  timing: {
    predev: number;
    construction: number;
    infraMonths: number;
    handoverLag: number;
    exitMonth: number;
  };
  shared: {
    escalation: number;
    discountRate: number;
    exitCostPct: number;
    infraCost: number;
    landPrice: number; // QAR per plot sqm
    landAcqPct: number;
    salesMktPct: number;
  };
  finance: {
    ltc: number;
    interest: number;
    commitFee: number;
    taxRate: number;
  };
  payPlan: { booking: number; construction: number; handover: number };
  cases: Record<CaseName, CaseDrivers>;
  // Live sensitivity factors (Sensitivity!C5 and C6 in the workbook). Keep at 1.
  sens: { revenue: number; cost: number };
  // Evidence tags for the shared inputs, keyed by input path.
  tags: Record<string, { tag: EvidenceTag; source: string }>;
}

export interface MonthRow {
  t: number;
  salesBooked: number;
  salesReceipts: number;
  opIncome: number;
  opCosts: number;
  exitProceeds: number;
  salesMkt: number;
  devCost: number;
  preTax: number;
  tax: number;
  afterTax: number;
  cumAfterTax: number;
  debtDraw: number;
  interest: number;
  debtClose: number;
  equity: number;
  cumEquity: number;
}

export interface RowResult {
  id: string;
  type: string;
  cls: AssetClass;
  strategy: Strategy;
  active: boolean;
  units: number;
  netArea: number;
  gfa: number;
  saleValue: number;
  noi: number;
  exitValue: number; // net of disposal costs
  hard: number;
  soft: number;
  cont: number;
  totalCost: number; // incl. land and infra share
  salesMkt: number;
  profit: number;
}

export interface Check {
  name: string;
  ok: boolean;
  detail?: string;
}

export interface FeasibilityResult {
  rows: RowResult[];
  months: MonthRow[];
  maxGfa: number;
  requiredGfa: number;
  netArea: number;
  resUnits: number;
  keys: number;
  land: number;
  landAcq: number;
  hard: number;
  soft: number;
  cont: number;
  infra: number;
  tdc: number; // total development cost before sales and finance
  salesMkt: number;
  commitFee: number;
  selloutValue: number;
  exitValue: number;
  totalValue: number;
  devProfit: number;
  profitOnCost: number;
  unleveredProfitAfterTax: number;
  irr: number | null; // annualised
  equityIrr: number | null;
  equityMultiple: number;
  peakEquity: number;
  facility: number;
  peakDebt: number;
  totalInterest: number;
  rlv: number; // residual land value at hurdle
  noi: number;
  yieldOnCost: number;
  breakEvenSaleRate: number;
  handoverMonth: number;
  completionMonth: number;
  taxMonth: number;
  checks: Check[];
}

// ---------- Stage 3: built asset valuation ----------

export interface RentRollRow {
  id: string;
  name: string;
  units: number;
  area: number; // sqm per unit
  contracted: number; // per unit per year
  market: number; // per unit per year
  expiry?: string;
}

export interface ValuationCase {
  rentLevel: number; // vs rent roll
  vacancy: number;
  otherIncome: number;
  otherGrowth: number;
  fixedOpex: number;
  opexPct: number;
  fixedGrowth: number;
  repairPct: number;
  marketGrowth: number;
  freezeYears: number;
  moveToMarket: boolean;
  discount: number;
  exitYield: number;
  holdYears: number;
  sellingCost: number;
}

export interface ValuationInputs {
  valuationDate: string;
  currency: string;
  lettableArea: number;
  rentRoll: RentRollRow[];
  cases: Record<CaseName, ValuationCase>;
}

export interface ValuationYear {
  year: number;
  frozenShare: number;
  gross: number;
  vacancy: number;
  other: number;
  effective: number;
  opex: number;
  repair: number;
  noi: number;
  exit: number;
  cash: number;
  df: number;
  pv: number;
}

export interface ValuationResult {
  value: number;
  rounded: number;
  perSqm: number;
  year1Noi: number;
  initialYield: number;
  contracted: number;
  market: number;
  occupancy: number;
  years: ValuationYear[];
}

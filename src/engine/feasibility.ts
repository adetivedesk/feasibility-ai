// Development feasibility engine: a line-by-line port of the client's monthly Excel model
// (Development, Cash Flow and Overview sheets). Month 0 is land close; horizon 120 months.
import { annualise, irr } from './irr.ts';
import type { Check, FeasibilityInputs, FeasibilityResult, MonthRow, RowResult } from './types.ts';

const HORIZON = 120;

export function runFeasibility(inp: FeasibilityInputs): FeasibilityResult {
  const cs = inp.cases[inp.selectedCase];
  const { predev, construction, infraMonths, handoverLag, exitMonth } = inp.timing;
  const sh = inp.shared;
  const fin = inp.finance;
  const pp = inp.payPlan;
  const PC = predev + construction; // practical completion month
  const HM = PC + handoverLag; // sales handover month
  const H = Math.max(HORIZON, exitMonth);
  const taxRate = inp.taxable ? fin.taxRate : 0;

  // ---- Development sheet, one row per asset type ----
  const base = inp.assets.map((a) => {
    const active = a.include ? 1 : 0;
    const F = a.units * active;
    const G = F * a.areaPerUnit;
    const Hgfa = a.efficiency > 0 ? G / a.efficiency : 0;
    const I = a.salePrice * cs.price * inp.sens.revenue;
    const J = a.strategy === 'Sell' ? G * I : 0;
    const K = a.rent * cs.income * inp.sens.revenue;
    let L = 0;
    if (a.strategy === 'Hold') {
      if (a.cls === 'Residential') L = F * K * 12;
      else if (a.cls === 'Hospitality') L = F * K * 365 * (1 + a.otherPct);
      else L = G * K * 12;
    }
    const M = Math.min(1, a.occupancy * cs.occupancy);
    const N = L * M;
    const O = N * a.opexRatio;
    const P = N - O;
    const Q =
      a.strategy === 'Hold' && a.exitCap > 0
        ? (P * Math.pow(1 + sh.escalation, Math.max(0, exitMonth - PC) / 12)) / a.exitCap
        : 0;
    const S = active && a.strategy === 'Sell' ? 1 : 0;
    const T = active && a.strategy === 'Hold' ? 1 : 0;
    const U = S && a.selloutMonths > 0 ? (F * cs.absorption) / a.selloutMonths : 0;
    const hard = Hgfa * a.hardCost * cs.cost * inp.sens.cost;
    return { a, F, G, Hgfa, J, L, M, P, Q, S, T, U, hard, soft: hard * a.softPct, cont: hard * a.contPct };
  });

  const requiredGfa = base.reduce((s, r) => s + r.Hgfa, 0);
  const maxGfa = inp.plotArea * inp.far;
  const land = inp.plotArea * sh.landPrice;
  const landAcq = land * sh.landAcqPct;
  const hard = base.reduce((s, r) => s + r.hard, 0);
  const soft = base.reduce((s, r) => s + r.soft, 0);
  const cont = base.reduce((s, r) => s + r.cont, 0);
  const infra = sh.infraCost;
  const tdc = land + landAcq + hard + soft + cont + infra;
  const selloutValue = base.reduce((s, r) => s + r.J, 0);
  const salesMkt = selloutValue * sh.salesMktPct;
  const commitFee = tdc * fin.ltc * fin.commitFee;
  const exitGross = base.reduce((s, r) => s + r.T * r.Q, 0);
  const exitValue = exitGross * (1 - sh.exitCostPct);
  const totalValue = selloutValue + exitValue;
  const devProfit = totalValue - tdc - salesMkt;
  const profitOnCost = tdc + salesMkt > 0 ? devProfit / (tdc + salesMkt) : 0;

  // ---- Cash Flow sheet ----
  const sold = base.map(() => 0);
  const bookedHist: number[][] = base.map(() => []);
  const runRateHist: number[][] = base.map(() => []);
  const months: MonthRow[] = [];
  const infraSpan = Math.max(1, Math.min(infraMonths, construction));
  const facility = tdc * fin.ltc;
  let cumDraw = 0;
  let open = 0;
  let cumAfter = 0;
  let cumEq = 0;
  const preTaxArr: number[] = [];
  const receiptsArr: number[] = [];

  for (let t = 0; t <= H; t++) {
    let booked = 0;
    let receipts = 0;
    let income = 0;
    let opCosts = 0;
    let exitP = 0;
    base.forEach((r, i) => {
      // units sold and sales booked
      let u = 0;
      if (r.S && t >= r.a.launchMonth) u = Math.min(r.U, Math.max(0, r.F - sold[i]));
      sold[i] += u;
      const b = r.F > 0 ? (u * r.J) / r.F : 0;
      bookedHist[i][t] = b;
      runRateHist[i][t] = t < HM ? (b * pp.construction) / (HM - t) : 0;
      // receipts from sales
      let rec = b * (t >= HM ? 1 : pp.booking);
      if (t <= HM) for (let k = 0; k < t; k++) rec += runRateHist[i][k];
      if (t === HM) {
        let prior = 0;
        for (let k = 0; k < t; k++) prior += bookedHist[i][k];
        rec += pp.handover * prior;
      }
      booked += b;
      receipts += rec;
      // hold rows: operations and exit
      const occ = r.T && t > PC && t <= exitMonth ? r.M * Math.min(1, (t - PC) / Math.max(1, r.a.rampMonths)) : 0;
      const inc = (r.L / 12) * Math.pow(1 + sh.escalation, (t - PC) / 12) * occ;
      income += inc;
      opCosts += inc * r.a.opexRatio;
      if (t === exitMonth) exitP += r.T * r.Q * (1 - sh.exitCostPct);
    });
    const sm = booked * sh.salesMktPct;
    let dev = 0;
    if (t === 0) dev += land + landAcq;
    if (t > predev && t <= PC) dev += (hard + cont) / construction;
    if (t >= 1 && t <= PC) dev += soft / PC;
    if (t > predev && t <= predev + infraSpan) dev += infra / infraSpan;
    const totalReceipts = receipts + income + exitP;
    const preTax = totalReceipts - opCosts - sm - dev;
    preTaxArr.push(preTax);
    receiptsArr.push(totalReceipts);
    months.push({
      t,
      salesBooked: booked,
      salesReceipts: receipts,
      opIncome: income,
      opCosts,
      exitProceeds: exitP,
      salesMkt: sm,
      devCost: dev,
      preTax,
      tax: 0,
      afterTax: 0,
      cumAfterTax: 0,
      debtDraw: 0,
      interest: 0,
      debtClose: 0,
      equity: 0,
      cumEquity: 0,
    });
  }

  // tax: paid once, in the last month with receipts, on cumulative pre-tax profit
  let taxMonth = 0;
  receiptsArr.forEach((r, t) => {
    if (r > 0.5) taxMonth = t;
  });
  let cumPre = 0;
  for (const m of months) {
    cumPre += m.preTax;
    m.tax = m.t === taxMonth ? Math.max(0, cumPre) * taxRate : 0;
    m.afterTax = m.preTax - m.tax;
    cumAfter += m.afterTax;
    m.cumAfterTax = cumAfter;
    // debt
    const draw = Math.min(m.devCost * fin.ltc, Math.max(0, facility - cumDraw));
    cumDraw += draw;
    const interest = ((open + draw / 2) * fin.interest) / 12;
    const fee = m.t === 0 ? commitFee : 0;
    const avail = m.preTax - m.tax - interest - fee;
    const repay = Math.min(open + draw, Math.max(0, avail));
    const close = open + draw - repay;
    m.debtDraw = draw;
    m.interest = interest;
    m.debtClose = close;
    m.equity = avail + draw - repay;
    cumEq += m.equity;
    m.cumEquity = cumEq;
    open = close;
  }

  const afterTax = months.map((m) => m.afterTax);
  const equity = months.map((m) => m.equity);
  const posEq = equity.filter((e) => e > 0).reduce((s, e) => s + e, 0);
  const negEq = -equity.filter((e) => e < 0).reduce((s, e) => s + e, 0);
  const df = (t: number) => Math.pow(1 + sh.discountRate, -t / 12);
  const rlv = (preTaxArr.reduce((s, c, t) => s + c * df(t), 0) + land + landAcq) / (1 + sh.landAcqPct);
  const noi = base.reduce((s, r) => s + r.T * r.P, 0);
  const holdCost = base.reduce((s, r, i) => s + (r.T ? rowCost(i) : 0), 0);

  function rowCost(i: number) {
    const r = base[i];
    const share = requiredGfa > 0 ? r.Hgfa / requiredGfa : 0;
    return r.hard + r.soft + r.cont + share * (land + landAcq) + share * infra;
  }

  const rows: RowResult[] = base.map((r, i) => {
    const totalCost = rowCost(i);
    const rs = r.J * sh.salesMktPct;
    const val = r.J + r.Q * (1 - sh.exitCostPct);
    return {
      id: r.a.id,
      type: r.a.type,
      cls: r.a.cls,
      strategy: r.a.strategy,
      active: r.a.include,
      units: r.F,
      netArea: r.G,
      gfa: r.Hgfa,
      saleValue: r.J,
      noi: r.T * r.P,
      exitValue: r.Q * (1 - sh.exitCostPct),
      hard: r.hard,
      soft: r.soft,
      cont: r.cont,
      totalCost,
      salesMkt: rs,
      profit: val - totalCost - rs,
    };
  });

  const sellNet = base.reduce((s, r) => s + r.S * r.G, 0);
  const sellCost = rows.reduce((s, r, i) => s + (base[i].S ? r.totalCost : 0), 0);
  const result: FeasibilityResult = {
    rows,
    months,
    maxGfa,
    requiredGfa,
    netArea: base.reduce((s, r) => s + r.G, 0),
    resUnits: base.reduce((s, r) => s + (r.a.cls === 'Residential' ? r.F : 0), 0),
    keys: base.reduce((s, r) => s + (r.a.cls === 'Hospitality' ? r.F : 0), 0),
    land,
    landAcq,
    hard,
    soft,
    cont,
    infra,
    tdc,
    salesMkt,
    commitFee,
    selloutValue,
    exitValue,
    totalValue,
    devProfit,
    profitOnCost,
    unleveredProfitAfterTax: cumAfter,
    irr: annualise(irr(afterTax)),
    equityIrr: annualise(irr(equity)),
    equityMultiple: negEq > 0 ? posEq / negEq : 0,
    peakEquity: Math.max(0, -Math.min(...months.map((m) => m.cumEquity))),
    facility,
    peakDebt: Math.max(...months.map((m) => m.debtClose)),
    totalInterest: months.reduce((s, m) => s + m.interest, 0),
    rlv,
    noi,
    yieldOnCost: holdCost > 0 ? noi / holdCost : 0,
    breakEvenSaleRate: sellNet > 0 ? sellCost / (sellNet * (1 - sh.salesMktPct)) : 0,
    handoverMonth: HM,
    completionMonth: PC,
    taxMonth,
    checks: [],
  };
  result.checks = modelChecks(inp, result);
  return result;
}

function modelChecks(inp: FeasibilityInputs, r: FeasibilityResult): Check[] {
  const pp = inp.payPlan;
  const active = inp.assets.filter((a) => a.include && a.units > 0);
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 1e-6);
  const { exitMonth } = inp.timing;
  const lastSale = Math.max(
    0,
    ...active.filter((a) => a.strategy === 'Sell').map((a) => a.launchMonth + Math.ceil(a.selloutMonths / inp.cases[inp.selectedCase].absorption)),
  );
  const receipts = r.months.reduce((s, m) => s + m.salesReceipts, 0);
  const exits = r.months.reduce((s, m) => s + m.exitProceeds, 0);
  const lastClose = r.months[r.months.length - 1].debtClose;
  const eqSum = r.months.reduce((s, m) => s + m.equity, 0);
  const preSum = r.months.reduce((s, m) => s + m.preTax - m.tax - m.interest, 0) - r.commitFee;
  const holdStable = active.filter((a) => a.strategy === 'Hold').every((a) => exitMonth >= r.completionMonth + a.rampMonths);
  return [
    { name: 'Sale payment plan sums to 100%', ok: near(pp.booking + pp.construction + pp.handover, 1) },
    { name: 'At least one asset row is switched on', ok: active.length > 0 },
    {
      name: 'Active rows have complete inputs',
      ok: active.every(
        (a) =>
          a.areaPerUnit > 0 &&
          a.efficiency > 0 &&
          a.hardCost > 0 &&
          (a.strategy === 'Sell' ? a.salePrice > 0 && a.selloutMonths > 0 : a.rent > 0 && a.exitCap > 0),
      ),
    },
    { name: 'Programme fits the stated FAR', ok: r.requiredGfa <= r.maxGfa + 1e-6, detail: `${Math.round(r.requiredGfa).toLocaleString()} of ${Math.round(r.maxGfa).toLocaleString()} sqm` },
    { name: 'Timing fits the 120-month horizon', ok: r.handoverMonth <= 120 && exitMonth <= 120 && lastSale <= 120 },
    { name: 'Exit month is after Hold rows stabilise', ok: holdStable },
    { name: 'Sales receipts reconcile to sell-out value', ok: near(receipts, r.selloutValue) },
    { name: 'Exit proceeds reconcile to exit value', ok: near(exits, r.exitValue) },
    { name: 'Debt fully repaid by month 120', ok: lastClose < 1 },
    { name: 'Cost allocation reconciles to cost plan', ok: near(r.rows.reduce((s, x) => s + x.totalCost, 0), r.tdc) || r.requiredGfa === 0 },
    { name: 'Equity cash flow reconciles', ok: near(eqSum, preSum) },
    { name: 'Live sensitivity factors are 1.00x', ok: inp.sens.revenue === 1 && inp.sens.cost === 1 },
  ];
}

export const SENS_STEPS = [0.8, 0.9, 1, 1.1, 1.2];

// Sensitivity grids: rows = cost factor, columns = revenue factor (same layout as the workbook).
export function sensitivity(inp: FeasibilityInputs) {
  return SENS_STEPS.map((c) =>
    SENS_STEPS.map((rv) => {
      const r = runFeasibility({ ...inp, sens: { revenue: inp.sens.revenue * rv, cost: inp.sens.cost * c } });
      return { irr: r.irr, rlv: r.rlv };
    }),
  );
}

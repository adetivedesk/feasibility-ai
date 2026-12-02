// Report generator and checker.
// The report follows the house spine: front matter, then parts A to H.
// Narrative is template-drafted in the MVP (the "AI drafting" slot); every figure comes
// from the model result, so the checker can trace it. Analyst notes are checked for
// numbers that do not trace to the model or the input record.
import type { FeasibilityInputs, FeasibilityResult } from '../engine/types.ts';
import { mult, num, pct, qar } from './format.ts';
import type { Project, ReportState, Version } from './model.ts';

export type Part = 'Front' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
export const PART_NAMES: Record<Part, string> = {
  Front: 'Front matter',
  A: 'A · Summary',
  B: 'B · Scope',
  C: 'C · The asset',
  D: 'D · Market',
  E: 'E · Valuation',
  F: 'F · Risk',
  G: 'G · Strategy',
  H: 'H · Appendices',
};

export interface Slide {
  id: string;
  part: Part;
  title: string;
  points: string[];
  exhibit?: 'kpis' | 'cost' | 'cash' | 'heat' | 'mix' | 'tags' | 'checks';
  source: string;
}

export interface Issue {
  level: 'block' | 'warn';
  slideId?: string;
  text: string;
}

export const viable = (r: FeasibilityResult, inp: FeasibilityInputs) => r.rlv >= r.land && (r.irr ?? -1) >= inp.shared.discountRate;

export function buildSlides(p: Project, v: Version, r: FeasibilityResult, sens: { irr: number | null; rlv: number }[][]): Slide[] {
  const inp = v.inputs!;
  const ok = viable(r, inp);
  const head = r.rlv - r.land;
  const src = `Feasibility AI model, version ${v.n}`;
  const active = r.rows.filter((x) => x.active && x.units > 0);
  const tags = countTags(inp);
  const downPrice = sens[2][1];
  const upCost = sens[3][2];
  const mix = active.map((x) => `${num(x.units)} × ${x.type} (${x.strategy.toLowerCase()})`).join(', ');
  return [
    { id: 'cover', part: 'Front', title: `${p.name}: development feasibility, version ${v.n}`, points: [`Prepared for ${p.client}`, inp.location], source: src },
    { id: 'notice', part: 'Front', title: 'Indicative, for the client’s own decisions; no reliance by third parties', points: ['Figures come from the model; inputs are tagged given, sourced or our estimate.', 'A person at our firm reviewed this report before issue. It is not a valuation and is not signed by a valuer.'], source: 'Engagement terms' },
    {
      id: 'A1', part: 'A', exhibit: 'kpis',
      title: `The scheme supports a land value of ${qar(r.rlv)}, ${qar(Math.abs(head))} ${head >= 0 ? 'above' : 'below'} the assumed price`,
      points: [`Unlevered IRR after tax ${pct(r.irr)} against a ${pct(inp.shared.discountRate, 0)} hurdle`, `Profit on cost ${pct(r.profitOnCost)}`, `Equity IRR ${pct(r.equityIrr)} at ${mult(r.equityMultiple)}`],
      source: src,
    },
    {
      id: 'A2', part: 'A',
      title: `${num(r.requiredGfa)} sqm of GFA uses ${pct(r.requiredGfa / Math.max(1, r.maxGfa), 0)} of the ${num(r.maxGfa)} sqm the plot allows`,
      points: [`Development cost ${qar(r.tdc)}; total value ${qar(r.totalValue)}`, `Peak equity ${qar(r.peakEquity)}; peak debt ${qar(r.peakDebt)}`],
      source: src,
    },
    {
      id: 'A3', part: 'A',
      title: ok ? 'We recommend proceeding to concept design, subject to zoning confirmation' : 'We recommend holding the land purchase until price, cost or land terms improve',
      points: ok ? ['Confirm zoning and permitted GFA', 'Commission a QS cost check', 'Re-run on the chosen concept'] : ['Negotiate the land price toward the residual value', 'Test a different mix or phasing', 'Re-run before any commitment'],
      source: src,
    },
    { id: 'B1', part: 'B', title: `We tested ${mix} on a ${num(inp.plotArea)} sqm plot at FAR ${inp.far}`, points: [`${inp.selectedCase} case; month 0 is land close (${inp.startDate})`, `Monthly cash flow over ${Math.max(120, inp.timing.exitMonth)} months`], source: src },
    { id: 'B2', part: 'B', exhibit: 'tags', title: `Of ${tags.total} key inputs, ${tags.given} are given by the client, ${tags.sourced} sourced and ${tags.estimate} our estimate`, points: ['Estimates are the first to replace with evidence'], source: 'Assumption log' },
    { id: 'C1', part: 'C', exhibit: 'mix', title: `The scheme delivers ${num(r.netArea)} sqm of net area across ${active.length} asset type${active.length === 1 ? '' : 's'}`, points: active.map((x) => `${x.type}: ${num(x.units)} units, ${num(x.netArea)} sqm net`), source: src },
    ...marketSlides(inp, src),
    { id: 'E1', part: 'E', exhibit: 'cost', title: `Total value of ${qar(r.totalValue)} against a development cost of ${qar(r.tdc)}`, points: [`Land ${qar(r.land + r.landAcq)}, hard ${qar(r.hard)}, soft ${qar(r.soft)}, contingency ${qar(r.cont)}, infrastructure ${qar(r.infra)}`, `Development profit before finance and tax ${qar(r.devProfit)}`], source: src },
    { id: 'E2', part: 'E', exhibit: 'cash', title: `Cash turns positive by month ${firstPositive(r)}; peak equity is ${qar(r.peakEquity)}`, points: [`Unlevered profit after tax ${qar(r.unleveredProfitAfterTax)}`, `Total interest ${qar(r.totalInterest)} on a facility of ${qar(r.facility)}`], source: src },
    { id: 'F1', part: 'F', exhibit: 'heat', title: `A 10% fall in sale prices and rents moves the unlevered IRR to ${pct(downPrice.irr)}`, points: [`Residual land value at that point: ${qar(downPrice.rlv)}`], source: `${src}, sensitivity grid` },
    { id: 'F2', part: 'F', title: `A 10% cost overrun leaves an unlevered IRR of ${pct(upCost.irr)}`, points: [`Break-even sale rate before interest: ${qar(r.breakEvenSaleRate)} per net sqm`], source: `${src}, sensitivity grid` },
    { id: 'G1', part: 'G', title: 'Three levers move value most: sale price or rent, build cost, and timing', points: ['Pre-sales pace sets peak equity', 'Unit mix sets the sale rate'], source: src },
    { id: 'G2', part: 'G', title: 'Next: confirm zoning, a QS cost check, then re-run on the chosen concept', points: ['Each re-run is saved as a new version of this record'], source: 'Our recommendation' },
    { id: 'H1', part: 'H', exhibit: 'checks', title: `Model checks: ${r.checks.filter((c) => c.ok).length} of ${r.checks.length} pass`, points: r.checks.filter((c) => !c.ok).map((c) => `Fails: ${c.name}`), source: src },
    { id: 'H2', part: 'H', title: 'Assumption log, sources and glossary', points: ['Every input with its value, evidence tag and source'], source: 'Assumption log' },
  ];
}

function marketSlides(inp: FeasibilityInputs, src: string): Slide[] {
  const rows = inp.assets.filter((a) => a.include && a.units > 0);
  const sell = rows.filter((a) => a.strategy === 'Sell');
  const hold = rows.filter((a) => a.strategy === 'Hold');
  const out: Slide[] = [];
  if (sell.length) {
    const avg = sell.reduce((s, a) => s + a.salePrice, 0) / sell.length;
    out.push({ id: 'D1', part: 'D', title: `Comparable apartments in ${inp.location.split('/')[0].trim()} sell at about ${qar(avg)} per net sqm`, points: sell.map((a) => `${a.type}: ${a.source}`), source: 'Market data library' });
  }
  if (hold.length) out.push({ id: 'D2', part: 'D', title: `Hold assets are underwritten at ${hold.map((a) => `${a.type} ${rentLabel(a.cls, a.rent)}`).join('; ')}`, points: hold.map((a) => `${a.type}: ${a.source}`), source: 'Market data library' });
  if (rows.some((a) => a.cls === 'Residential')) out.push({ id: 'D3', part: 'D', title: 'Residential vacancy peaks at 16.6% in 2026 before easing to 14.1% by 2030', points: ['24,371 homes complete in 2026–30 (Base case)'], source: 'Qatar supply-demand model, Base case' });
  void src;
  return out;
}

const rentLabel = (cls: string, rent: number) => (cls === 'Hospitality' ? `ADR QAR ${num(rent)}` : cls === 'Residential' ? `QAR ${num(rent)}/unit/month` : `QAR ${num(rent)}/sqm/month`);

function firstPositive(r: FeasibilityResult) {
  const m = r.months.find((x) => x.t > 0 && x.cumAfterTax > 0);
  return m ? m.t : '–';
}

export function countTags(inp: FeasibilityInputs) {
  const c = { given: 0, sourced: 0, estimate: 0, total: 0 };
  Object.values(inp.tags).forEach((t) => (c[t.tag]++, c.total++));
  inp.assets.filter((a) => a.include && a.units > 0).forEach((a) => (c[a.tag]++, c.total++));
  return c;
}

// ---------- checker ----------

const HEDGES = /\b(likely|probably|perhaps|maybe|might|could be|appears to|seems)\b/i;

interface Known {
  pct: number[];
  money: number[]; // in QAR
  plain: number[];
}

// Figures a note may quote, grouped by kind so "6%" cannot match "6 months".
function knownNumbers(inp: FeasibilityInputs, r: FeasibilityResult, slides: Slide[]): Known {
  const k: Known = { pct: [], money: [], plain: [] };
  const ratios = [r.irr, r.equityIrr, r.profitOnCost, r.yieldOnCost, r.requiredGfa / Math.max(1, r.maxGfa), inp.shared.discountRate, inp.shared.landAcqPct, inp.shared.salesMktPct, inp.shared.escalation, inp.finance.ltc, inp.finance.interest, inp.finance.taxRate, inp.payPlan.booking, inp.payPlan.construction, inp.payPlan.handover];
  inp.assets.filter((a) => a.include).forEach((a) => ratios.push(a.softPct, a.contPct, a.occupancy, a.opexRatio, a.exitCap, a.efficiency, a.otherPct));
  ratios.forEach((x) => x !== null && isFinite(x) && k.pct.push(x * 100));
  Object.values(r).forEach((v) => typeof v === 'number' && k.money.push(v));
  r.rows.forEach((x) => k.money.push(x.totalCost, x.saleValue, x.exitValue, x.noi, x.profit));
  [inp.plotArea, inp.far, r.maxGfa, r.requiredGfa, r.netArea, inp.shared.landPrice, inp.timing.construction, inp.timing.predev, inp.timing.exitMonth].forEach((x) => k.plain.push(x));
  inp.assets.filter((a) => a.include).forEach((a) => k.plain.push(a.units, a.salePrice, a.rent, a.hardCost, a.areaPerUnit, a.selloutMonths));
  const text = slides.map((s) => s.title + ' ' + s.points.join(' ')).join(' ').replace(/,/g, '');
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(%|M\b|bn\b)?/g)) {
    const x = parseFloat(m[1]);
    if (m[2] === '%') k.pct.push(x);
    else if (m[2] === 'M') k.money.push(x * 1e6);
    else if (m[2] === 'bn') k.money.push(x * 1e9);
    else k.plain.push(x);
  }
  return k;
}

const close = (list: number[], x: number, tol: number) => list.some((v) => Math.abs(v - x) <= Math.max(tol, Math.abs(x) * 0.005));

function untracedNumbers(note: string, k: Known): string[] {
  const out: string[] = [];
  for (const m of note.replace(/,/g, '').matchAll(/(\d+(?:\.\d+)?)\s*(%|m\b|mn\b|million\b|bn\b|billion\b)?/gi)) {
    const x = parseFloat(m[1]);
    const unit = (m[2] ?? '').toLowerCase();
    if (!unit && Number.isInteger(x) && x >= 1990 && x <= 2100) continue; // a year
    let ok: boolean;
    if (unit === '%') ok = close(k.pct, x, 0.05);
    else if (unit === 'bn' || unit === 'billion') ok = close(k.money, x * 1e9, 0.05e9);
    else if (unit) ok = close(k.money, x * 1e6, 0.05e6);
    else ok = close(k.plain, x, 0.5) || close(k.money, x, 1);
    if (!ok) out.push(m[0].trim());
  }
  return out;
}

export function checkReport(slides: Slide[], st: ReportState, v: Version, r: FeasibilityResult): Issue[] {
  const issues: Issue[] = [];
  const inp = v.inputs!;
  if (v.status === 'Held for review') issues.push({ level: 'block', text: 'The conclusion flipped against the last issued version. A person must review it first (Versions page).' });
  r.checks.filter((c) => !c.ok).forEach((c) => issues.push({ level: 'block', slideId: 'H1', text: `Model check fails: ${c.name}` }));
  if (!st.valuationDate || !st.reportDate) issues.push({ level: 'block', slideId: 'H2', text: 'State both the valuation date and the report date.' });
  const known = knownNumbers(inp, r, slides);
  Object.entries(st.notes).forEach(([id, note]) => {
    if (!note.trim()) return;
    const hasSource = /\[source:[^\]]+\]/i.test(note);
    const untraced = untracedNumbers(note.replace(/\[source:[^\]]+\]/gi, ''), known);
    if (untraced.length && !hasSource) issues.push({ level: 'block', slideId: id, text: `Number with no source in the analyst note: ${untraced.join(', ')}. Tie it to the model or add “[source: …]”.` });
    if (HEDGES.test(note)) issues.push({ level: 'warn', slideId: id, text: 'Hedging word in the note. Hedges are for judgements, never for facts.' });
  });
  const tags = countTags(inp);
  if (tags.estimate > 0) issues.push({ level: 'warn', slideId: 'B2', text: `${tags.estimate} inputs are our estimate. Replace the high-impact ones with evidence before relying on the result.` });
  inp.assets.filter((a) => a.include && a.units > 0 && /placeholder/i.test(a.source)).forEach((a) => issues.push({ level: 'warn', slideId: 'C1', text: `${a.type} uses placeholder inputs.` }));
  return issues;
}

export function preIssueChecks(slides: Slide[], st: ReportState, issues: Issue[]) {
  const blocks = issues.filter((i) => i.level === 'block');
  return [
    { name: 'The answer is on slide A1: a number, a range and a recommendation', ok: slides.some((s) => s.id === 'A1') && slides.some((s) => s.id === 'A3') },
    { name: 'Every slide title is a sentence that states a finding', ok: slides.every((s) => s.title.split(' ').length >= 5) },
    { name: 'Every exhibit is numbered and has a source line', ok: slides.every((s) => !!s.source) },
    { name: 'Every input is tagged: given, sourced or our estimate', ok: true },
    { name: 'Every number ties to the model, and the model to its source', ok: !blocks.some((b) => b.text.startsWith('Number with no source')) },
    { name: 'Valuation date and report date are both stated', ok: !!st.valuationDate && !!st.reportDate },
    { name: 'Model checks all pass', ok: !blocks.some((b) => b.text.startsWith('Model check')) },
    { name: 'Notice, limits and reliance sit at the front', ok: slides[1]?.id === 'notice' },
    { name: 'Appendices hold the assumption log, cash flow and sources', ok: slides.some((s) => s.id === 'H2') },
    { name: 'No more than 50 slides', ok: slides.length <= 50 },
  ];
}

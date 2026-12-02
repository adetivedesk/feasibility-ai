// What-if layer. In the MVP this is a rule-based parser that runs in the browser; in the
// backend phase the same contract is served by an LLM with tool calls. The contract stays:
// the AI may only change NAMED inputs; the model recalculates; a flipped conclusion is held.
import type { CaseName, FeasibilityInputs } from './types.ts';

export interface Change {
  path: string;
  label: string;
  from: string;
  to: string;
}

export interface WhatIf {
  inputs: FeasibilityInputs;
  changes: Change[];
  notes: string[];
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const NEG = /(fall|falls|drop|drops|down|decrease|decreases|lower|less|cut|cuts|reduce|reduces|minus|-)/;

function valueNear(text: string, words: RegExp, unit: RegExp): number | null {
  const clauses = text.split(/,|;|\band\b/);
  for (const c of clauses) {
    if (!words.test(c)) continue;
    const m = c.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${unit.source}`));
    if (m) return parseFloat(m[1].replace(',', ''));
  }
  return null;
}

export function parseWhatIf(question: string, base: FeasibilityInputs): WhatIf {
  const q = question.toLowerCase();
  const inp = clone(base);
  const changes: Change[] = [];
  const notes: string[] = [];
  const f = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(0)}%`;

  // Percentage changes, read clause by clause so "prices fall 5% and costs rise 10%" works.
  const done = new Set<string>();
  for (const clause of q.split(/,|;|\band\b|\bwith\b|\bplus\b/)) {
    const m = clause.match(/(-?\d+(?:\.\d+)?)\s*%/);
    if (!m || /interest|ltc|loan|leverage|gearing/.test(clause)) continue;
    const v = (Math.abs(parseFloat(m[1])) / 100) * (NEG.test(clause.replace(m[0], '')) || m[1].startsWith('-') ? -1 : 1);
    if (/land/.test(clause) && !done.has('land')) {
      done.add('land');
      const to = Math.round(inp.shared.landPrice * (1 + v));
      changes.push({ path: 'shared.landPrice', label: 'Land price per plot sqm', from: `QAR ${inp.shared.landPrice.toLocaleString()}`, to: `QAR ${to.toLocaleString()}` });
      inp.shared.landPrice = to;
    } else if (/(cost|build|construction|overrun)/.test(clause) && !done.has('cost')) {
      done.add('cost');
      inp.assets.forEach((a) => (a.hardCost = Math.round(a.hardCost * (1 + v))));
      changes.push({ path: 'assets.hardCost', label: 'Hard cost per GFA sqm, all rows', from: 'current', to: f(v) });
    } else if (/(price|sale|selling|values?)/.test(clause) && !done.has('price')) {
      done.add('price');
      inp.assets.forEach((a) => (a.salePrice = Math.round(a.salePrice * (1 + v))));
      changes.push({ path: 'assets.salePrice', label: 'Sale prices, all rows', from: 'current', to: f(v) });
    } else if (/(rent|adr|room rate|income)/.test(clause) && !done.has('rent')) {
      done.add('rent');
      inp.assets.forEach((a) => (a.rent = Math.round(a.rent * (1 + v))));
      changes.push({ path: 'assets.rent', label: 'Rents and ADR, all rows', from: 'current', to: f(v) });
    }
  }
  const landAbs = done.has('land') ? null : valueNear(q, /land/, /(?:qar)?\s*(?:\/|per)\s*sqm/);
  if (landAbs !== null) {
    changes.push({ path: 'shared.landPrice', label: 'Land price per plot sqm', from: `QAR ${inp.shared.landPrice.toLocaleString()}`, to: `QAR ${landAbs.toLocaleString()}` });
    inp.shared.landPrice = landAbs;
  }
  const delay = q.match(/(delay|late|slip)\w*[^0-9]*(\d+)\s*months?/);
  const constrM = valueNear(q, /(construction|build)/, /months?/);
  if (delay) {
    const d = parseInt(delay[2], 10);
    changes.push({ path: 'timing.construction', label: 'Construction period', from: `${inp.timing.construction} months`, to: `${inp.timing.construction + d} months` });
    inp.timing.construction += d;
  } else if (constrM !== null) {
    changes.push({ path: 'timing.construction', label: 'Construction period', from: `${inp.timing.construction} months`, to: `${constrM} months` });
    inp.timing.construction = constrM;
  }
  const sellout = valueNear(q, /(sell[- ]?out|sales period|sell)/, /months?/);
  if (sellout !== null && !delay) {
    inp.assets.forEach((a) => a.strategy === 'Sell' && (a.selloutMonths = sellout));
    changes.push({ path: 'assets.selloutMonths', label: 'Sell-out period, Sell rows', from: 'current', to: `${sellout} months` });
  }
  const interest = q.match(/interest[^0-9]*(\d+(?:\.\d+)?)\s*%/);
  if (interest) {
    const v = parseFloat(interest[1]) / 100;
    changes.push({ path: 'finance.interest', label: 'Interest rate', from: `${(inp.finance.interest * 100).toFixed(1)}%`, to: `${(v * 100).toFixed(1)}%` });
    inp.finance.interest = v;
  }
  const ltc = q.match(/(ltc|loan[- ]to[- ]cost|leverage|gearing)[^0-9]*(\d+(?:\.\d+)?)\s*%/);
  if (ltc) {
    const v = parseFloat(ltc[2]) / 100;
    changes.push({ path: 'finance.ltc', label: 'Loan to cost', from: `${(inp.finance.ltc * 100).toFixed(0)}%`, to: `${(v * 100).toFixed(0)}%` });
    inp.finance.ltc = v;
  }
  const cs = q.match(/(downside|upside|base)\s*case/);
  if (cs) {
    const name = (cs[1][0].toUpperCase() + cs[1].slice(1)) as CaseName;
    changes.push({ path: 'selectedCase', label: 'Case', from: inp.selectedCase, to: name });
    inp.selectedCase = name;
  }
  if (!changes.length) notes.push('No named input found. Try sale price, rents, build cost, land price, construction months, sell-out months, interest, LTC or a case.');
  return { inputs: inp, changes, notes };
}

export const WHATIF_EXAMPLES = [
  'What if sale prices fall 10%?',
  'What if build costs rise 15%?',
  'What if land costs 10% more?',
  'What if construction is delayed by 6 months?',
  'What if interest is 9.5% and LTC is 50%?',
  'Run the downside case',
];

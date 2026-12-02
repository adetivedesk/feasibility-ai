// Sample workspace. Marina Plot 28 uses the client's workbook inputs unchanged (Base case).
// West Bay and Al Sadd are made-up sample projects built on the same engines.
import { defaultInputs, defaultValuationCases } from '../engine/defaults.ts';
import type { FeasibilityInputs, ValuationInputs } from '../engine/types.ts';
import type { AppState, Project, Version } from './model.ts';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const iso = (d: string) => new Date(d).toISOString();

function westBay(): FeasibilityInputs {
  const inp = defaultInputs();
  inp.location = 'West Bay';
  inp.plotArea = 8000;
  inp.far = 5;
  inp.shared.landPrice = 3000;
  inp.shared.infraCost = 8_000_000;
  inp.tags.plotArea = { tag: 'given', source: 'Client title deed extract' };
  inp.tags['shared.landPrice'] = { tag: 'given', source: 'Client: agreed land price' };
  const keep = ['1BR', '2BR', 'Lifestyle / F&B retail', 'Office Grade A'];
  inp.assets.forEach((a) => {
    a.include = keep.includes(a.type);
    if (a.type === '1BR' || a.type === '2BR') {
      a.units = 90;
      a.salePrice = 12500;
      a.source = 'West Bay apartment asking prices, broker survey (sample)';
    }
  });
  return inp;
}

function versionOf(n: number, inputs: FeasibilityInputs, label: string, status: Version['status'], at: string, extra: Partial<Version> = {}): Version {
  return { id: `v-seed-${label.replace(/\W+/g, '')}-${n}`, n, kind: 'feasibility', createdAt: iso(at), by: 'Analyst', label, status, inputs: clone(inputs), ...extra };
}

function alSadd(): ValuationInputs {
  const t = (id: string, name: string, area: number, rent: number, market: number, expiry: string) => ({ id, name, units: 1, area, contracted: area * rent * 12, market: area * market * 12, expiry });
  const vc = defaultValuationCases();
  return {
    valuationDate: '2027-06-30',
    currency: 'QAR',
    lettableArea: 12080,
    rentRoll: [
      t('t1', 'Bank head office (sample)', 3200, 118, 115, '2031-06'),
      t('t2', 'Law firm (sample)', 1450, 115, 115, '2028-03'),
      t('t3', 'Telecom regional office (sample)', 2100, 112, 115, '2029-09'),
      t('t4', 'Engineering consultancy (sample)', 980, 120, 115, '2027-12'),
      t('t5', 'Insurance broker (sample)', 760, 116, 115, '2028-08'),
      t('t6', 'Co-working operator (sample)', 1600, 98, 110, '2030-01'),
      { id: 't7', name: 'Vacant, floors 11–12', units: 1, area: 1990, contracted: 0, market: 1990 * 110 * 12, expiry: '' },
    ],
    cases: {
      Downside: { ...vc.Downside, moveToMarket: false, vacancy: 0.12, opexPct: 0.16, discount: 0.1, exitYield: 0.085 },
      Base: { ...vc.Base, vacancy: 0.06, opexPct: 0.14, discount: 0.095, exitYield: 0.08, moveToMarket: false },
      Upside: { ...vc.Upside, moveToMarket: false, rentLevel: 0.05, vacancy: 0.04, opexPct: 0.12, discount: 0.09, exitYield: 0.075 },
    },
  };
}

export function seedState(): AppState {
  const marina: Project = {
    id: 'p-marina',
    name: 'Marina Plot 28, Lusail',
    client: 'Sample developer A',
    kind: 'development',
    createdAt: iso('2026-11-28'),
    draft: defaultInputs(),
    versions: [],
    audit: [{ at: iso('2026-11-28T09:10'), by: 'Analyst', what: 'Project created from client intake form' }],
    report: null,
    signatures: [],
    shares: [],
    updateOffered: false,
  };

  const wb1 = westBay();
  const wb2 = clone(wb1);
  wb2.assets.forEach((a) => a.type === 'Office Grade A' && (a.units = 8));
  const wb3 = clone(wb2);
  wb3.assets.forEach((a) => (a.hardCost = Math.round(a.hardCost * 1.06)));
  const west: Project = {
    id: 'p-westbay',
    name: 'West Bay Mixed-Use Tower',
    client: 'Sample developer B',
    kind: 'development',
    createdAt: iso('2026-08-04'),
    draft: clone(wb3),
    versions: [
      versionOf(1, wb1, 'First study', 'Issued', '2026-08-18'),
      versionOf(2, wb2, 'Concept: office from 6 to 8 floors', 'Issued', '2026-10-02'),
      versionOf(3, wb3, 'Design freeze: QS cost update +6%', 'Locked', '2026-11-20', { lockedFor: 'Lender (sample bank)' }),
    ],
    audit: [
      { at: iso('2026-08-18T15:00'), by: 'Reviewer', what: 'v1 issued to client' },
      { at: iso('2026-10-02T11:20'), by: 'Client', what: 'Office floors 6 → 8; re-run saved as v2' },
      { at: iso('2026-11-20T10:05'), by: 'Analyst', what: 'Hard costs +6% from QS report; saved as v3' },
      { at: iso('2026-11-20T16:40'), by: 'Analyst', what: 'v3 locked for Lender (sample bank)' },
    ],
    report: null,
    signatures: [],
    shares: [{ id: 's1', versionId: 'v-seed-DesignfreezeQScostupdate6-3', audience: 'Lender (sample bank)', createdAt: iso('2026-11-20T16:40'), code: 'wb-v3-k29x' }],
    updateOffered: true,
  };

  const va = alSadd();
  const vaPrev = clone(va);
  vaPrev.valuationDate = '2026-12-31';
  vaPrev.rentRoll = vaPrev.rentRoll.map((r) => (r.id === 't6' ? { ...r, contracted: r.area * 104 * 12 } : r));
  const sadd: Project = {
    id: 'p-alsadd',
    name: 'Al Sadd Office Tower',
    client: 'Sample family office',
    kind: 'asset',
    createdAt: iso('2026-12-15'),
    versions: [
      { id: 'v-sadd-1', n: 1, kind: 'valuation', createdAt: iso('2027-01-20'), by: 'Analyst', label: 'Annual value update FY2026', status: 'Issued', valuation: { inputs: vaPrev, caseName: 'Base', updateType: 'Annual' } },
    ],
    audit: [
      { at: iso('2026-12-15T10:00'), by: 'Analyst', what: 'Finished asset joined at stage 3 (second door)' },
      { at: iso('2027-01-20T12:00'), by: 'Reviewer', what: 'v1 annual value update issued, marked indicative' },
    ],
    report: null,
    asset: {
      name: 'Al Sadd Office Tower',
      location: 'Al Sadd, Doha',
      inputs: va,
      caseName: 'Base',
      loan: { amount: 110_000_000, rate: 0.065, ltvCovenant: 0.65, icrCovenant: 1.5 },
      plan: { occupancy: 0.88, noi: 11_500_000 },
    },
    signatures: [],
    shares: [],
    updateOffered: true,
  };

  return {
    user: 'Analyst',
    projects: [marina, west, sadd],
    pilot: { payingClients: 1, lois: 1, ownersPaying: 0, signersWilling: 1, banksAnswered: 1 },
  };
}

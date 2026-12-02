// App data model: one project = one saved record, with every version kept.
import type { CaseName, FeasibilityInputs, ValuationInputs } from '../engine/types.ts';

export type VersionStatus = 'Draft' | 'Held for review' | 'Reviewed' | 'Issued' | 'Locked';

export interface Version {
  id: string;
  n: number;
  kind: 'feasibility' | 'valuation';
  createdAt: string;
  by: string;
  label: string;
  status: VersionStatus;
  inputs?: FeasibilityInputs;
  valuation?: { inputs: ValuationInputs; caseName: CaseName; updateType: 'Mid-year' | 'Annual' | 'Ad hoc' };
  lockedFor?: string;
}

export interface AuditEntry {
  at: string;
  by: string;
  what: string;
}

export interface ReportState {
  versionId: string;
  valuationDate: string;
  reportDate: string;
  notes: Record<string, string>;
  status: 'draft' | 'reviewed' | 'issued';
  reviewer?: string;
  issuedAt?: string;
}

export interface SignRequest {
  id: string;
  versionId: string;
  signer: string;
  status: 'requested' | 'quoted' | 'signed' | 'declined';
  fee?: number;
  requestedAt: string;
  signedAt?: string;
}

export interface Share {
  id: string;
  versionId: string;
  audience: string;
  createdAt: string;
  code: string;
}

export interface AssetState {
  name: string;
  location: string;
  inputs: ValuationInputs;
  caseName: CaseName;
  loan: { amount: number; rate: number; ltvCovenant: number; icrCovenant: number };
  plan: { occupancy: number; noi: number }; // underwriting to compare actuals against
}

export interface Project {
  id: string;
  name: string;
  client: string;
  kind: 'development' | 'asset';
  createdAt: string;
  draft?: FeasibilityInputs;
  versions: Version[];
  audit: AuditEntry[];
  report: ReportState | null;
  asset?: AssetState;
  signatures: SignRequest[];
  shares: Share[];
  updateOffered: boolean;
}

export interface Pilot {
  payingClients: number;
  lois: number;
  ownersPaying: number;
  signersWilling: number;
  banksAnswered: number;
}

export interface AppState {
  user: string;
  projects: Project[];
  pilot: Pilot;
}

export const STAGE_NAMES = { 1: 'First study', 2: 'Live project', 3: 'After handover' } as const;

export function projectStage(p: Project): 1 | 2 | 3 {
  if (p.kind === 'asset' || p.asset) return 3;
  if (p.versions.some((v) => v.status === 'Issued' || v.status === 'Locked')) return 2;
  return 1;
}

export const hasIssued = (p: Project) => p.versions.some((v) => v.kind === 'feasibility' && (v.status === 'Issued' || v.status === 'Locked'));
export const latest = (p: Project, kind: Version['kind'] = 'feasibility') => [...p.versions].reverse().find((v) => v.kind === kind);
export const lastIssued = (p: Project) => [...p.versions].reverse().find((v) => v.kind === 'feasibility' && (v.status === 'Issued' || v.status === 'Locked'));

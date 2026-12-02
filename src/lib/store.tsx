// Front-end store: React context persisted to localStorage. In the backend phase this
// module is the one place to swap for API calls; pages only use the actions below.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { runFeasibility } from '../engine/feasibility.ts';
import { uid } from '../engine/defaults.ts';
import type { CaseName, FeasibilityInputs, ValuationInputs } from '../engine/types.ts';
import type { AppState, Pilot, Project, ReportState, Version, VersionStatus } from './model.ts';
import { lastIssued } from './model.ts';
import { viable } from './report.ts';
import { seedState } from './seed.ts';

const KEY = 'feasibility-ai:v1';
const now = () => new Date().toISOString();
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AppState;
  } catch {
    /* storage unavailable: start from the sample workspace */
  }
  return seedState();
}

export interface Actions {
  state: AppState;
  project: (id: string) => Project | undefined;
  updateProject: (id: string, fn: (p: Project) => void, audit?: string) => void;
  createProject: (name: string, client: string, kind: Project['kind']) => string;
  deleteProject: (id: string) => void;
  saveDraft: (id: string, inputs: FeasibilityInputs) => void;
  runAndSave: (id: string, inputs: FeasibilityInputs, label: string) => Version;
  setStatus: (id: string, versionId: string, status: VersionStatus, note?: string) => void;
  setReport: (id: string, r: ReportState | null) => void;
  saveValuation: (id: string, inputs: ValuationInputs, caseName: CaseName, updateType: 'Mid-year' | 'Annual' | 'Ad hoc') => Version;
  setPilot: (p: Pilot) => void;
  reset: () => void;
  importState: (s: AppState) => void;
}

const Ctx = createContext<Actions | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore quota errors */
    }
  }, [state]);

  const mutate = useCallback((fn: (s: AppState) => void) => {
    setState((prev) => {
      const next = clone(prev);
      fn(next);
      return next;
    });
  }, []);

  const updateProject = useCallback<Actions['updateProject']>(
    (id, fn, audit) =>
      mutate((s) => {
        const p = s.projects.find((x) => x.id === id);
        if (!p) return;
        fn(p);
        if (audit) p.audit.push({ at: now(), by: s.user, what: audit });
      }),
    [mutate],
  );

  const actions = useMemo<Actions>(() => {
    const a: Actions = {
      state,
      project: (id) => state.projects.find((p) => p.id === id),
      updateProject,
      createProject: (name, client, kind) => {
        const id = uid('p');
        mutate((s) => {
          const p: Project = { id, name, client, kind, createdAt: now(), versions: [], audit: [{ at: now(), by: s.user, what: 'Project created' }], report: null, signatures: [], shares: [], updateOffered: false };
          if (kind === 'development') p.draft = clone(s.projects.find((x) => x.draft)?.draft ?? seedState().projects[0].draft!);
          if (kind === 'asset') p.asset = clone(seedState().projects[2].asset!);
          if (kind === 'asset') {
            p.asset!.name = name;
            p.asset!.inputs.rentRoll = [];
          }
          s.projects.unshift(p);
        });
        return id;
      },
      deleteProject: (id) => mutate((s) => void (s.projects = s.projects.filter((p) => p.id !== id))),
      saveDraft: (id, inputs) => updateProject(id, (p) => void (p.draft = clone(inputs))),
      runAndSave: (id, inputs, label) => {
        const p = state.projects.find((x) => x.id === id)!;
        const n = p.versions.length + 1;
        const ref = lastIssued(p);
        let status: VersionStatus = 'Draft';
        if (ref?.inputs) {
          const before = viable(runFeasibility(ref.inputs), ref.inputs);
          const after = viable(runFeasibility(inputs), inputs);
          if (before !== after) status = 'Held for review';
        }
        const v: Version = { id: uid('v'), n, kind: 'feasibility', createdAt: now(), by: state.user, label, status, inputs: clone(inputs) };
        updateProject(
          id,
          (pp) => {
            pp.versions.push(v);
            pp.draft = clone(inputs);
          },
          `Model run saved as v${n}${label ? `: ${label}` : ''}${status === 'Held for review' ? ' (conclusion flipped, held for review)' : ''}`,
        );
        return v;
      },
      setStatus: (id, versionId, status, note) =>
        updateProject(
          id,
          (p) => {
            const v = p.versions.find((x) => x.id === versionId);
            if (v) {
              v.status = status;
              if (status === 'Locked' && note) v.lockedFor = note;
            }
          },
          `v${state.projects.find((p) => p.id === id)?.versions.find((v) => v.id === versionId)?.n} → ${status}${note ? ` (${note})` : ''}`,
        ),
      setReport: (id, r) => updateProject(id, (p) => void (p.report = r)),
      saveValuation: (id, inputs, caseName, updateType) => {
        const p = state.projects.find((x) => x.id === id)!;
        const n = p.versions.length + 1;
        const v: Version = { id: uid('v'), n, kind: 'valuation', createdAt: now(), by: state.user, label: `${updateType} value update`, status: 'Draft', valuation: { inputs: clone(inputs), caseName, updateType } };
        updateProject(id, (pp) => void pp.versions.push(v), `${updateType} value update saved as v${n} (${caseName} case)`);
        return v;
      },
      setPilot: (pl) => mutate((s) => void (s.pilot = pl)),
      reset: () => setState(seedState()),
      importState: (s) => setState(s),
    };
    return a;
  }, [state, mutate, updateProject]);

  return <Ctx.Provider value={actions}>{children}</Ctx.Provider>;
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}

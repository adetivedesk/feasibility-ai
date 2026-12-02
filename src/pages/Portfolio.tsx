import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { runFeasibility } from '../engine/feasibility.ts';
import { runValuation } from '../engine/valuation.ts';
import { useToast } from '../components/ui.tsx';
import { dateStr, pct, qar } from '../lib/format.ts';
import { latest, projectStage, STAGE_NAMES, type AppState, type Pilot } from '../lib/model.ts';
import { useStore } from '../lib/store.tsx';

export function Portfolio() {
  const { state, createProject, setPilot, reset, importState, deleteProject } = useStore();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [toast, say] = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const byStage = [1, 2, 3].map((s) => state.projects.filter((p) => projectStage(p) === s).length);
  const returning = state.projects.filter((p) => p.versions.filter((v) => v.status === 'Issued' || v.status === 'Locked').length > 1).length;
  const pl = state.pilot;
  const gate = (ok: boolean) => <span className={`chip ${ok ? 'ok' : ''}`}>{ok ? 'Passed' : 'Open'}</span>;

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `feasibility-ai-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <div className="wrap">
      <h1>One record per project, from the first study to the final sale</h1>
      <p className="lead">
        Stage 1 produces a checked feasibility study in 10 working days. Stage 2 keeps the project live as inputs change. Stage 3 keeps the numbers working after handover. Every run is saved as a version.
      </p>

      <div className="stages">
        {[
          ['1', 'First study', 'One-off per project · from QAR 50,000 (to test)', ['Intake, data library with evidence tags', 'Monthly feasibility model, 12 checks', 'Report in the A–H spine, checker, review, issue']],
          ['2', 'Live project', 'Yearly per active project', ['Every change saved as a version', 'Compare versions; what-if in plain words', 'Lock a version for a lender or board']],
          ['3', 'After handover', 'Yearly per asset', ['Rent roll and income valuation', 'Mid-year and annual value updates', 'Investor and lender packs; optional signature']],
        ].map(([n, t, price, items], i) => (
          <div key={n as string}>
            <div className="n">{n}</div>
            <h3>
              {t} <span className="chip">{byStage[i]} project{byStage[i] === 1 ? '' : 's'}</span>
            </h3>
            <div className="note">{price}</div>
            <ul>
              {(items as string[]).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="row between" style={{ marginTop: 26 }}>
        <h2 style={{ margin: 0 }}>Projects</h2>
        <button className="btn" onClick={() => setOpen(true)}>
          New project
        </button>
      </div>
      <div className="scroll" style={{ marginTop: 10 }}>
        <table>
          <thead>
            <tr>
              <th>Project</th>
              <th>Stage</th>
              <th>Latest version</th>
              <th className="n">Headline</th>
              <th>Updated</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {state.projects.map((p) => {
              const st = projectStage(p);
              const v = p.kind === 'asset' ? latest(p, 'valuation') : latest(p);
              let head = '–';
              if (v?.inputs) {
                const r = runFeasibility(v.inputs);
                head = `IRR ${pct(r.irr)} · RLV ${qar(r.rlv)}`;
              } else if (v?.valuation) head = `Value ${qar(runValuation(v.valuation.inputs, v.valuation.caseName).rounded)}`;
              else if (p.draft) head = 'Not run yet';
              const last = p.audit[p.audit.length - 1];
              return (
                <tr key={p.id}>
                  <td>
                    <Link to={`/p/${p.id}`}>
                      <b>{p.name}</b>
                    </Link>
                    <div className="note">{p.client}</div>
                  </td>
                  <td>
                    {st} · {STAGE_NAMES[st]}
                  </td>
                  <td>{v ? `v${v.n} · ${v.status}` : 'none'}</td>
                  <td className="n">{head}</td>
                  <td className="note">{last ? dateStr(last.at) : ''}</td>
                  <td>
                    <button
                      className="btn ghost sm"
                      onClick={() => {
                        if (window.confirm(`Delete ${p.name}? This cannot be undone.`)) deleteProject(p.id);
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>Pilot gates: each stage is built only if the one before works</h2>
      <p className="lead">From the business plan. Counts you enter are saved in this browser; “clients who came back” is counted from the projects.</p>
      <div className="grid2">
        <div className="card">
          <table>
            <thead>
              <tr>
                <th>Test</th>
                <th>Pass signal (proposed)</th>
                <th className="n">Now</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1. Developers pay for the first study</td>
                <td>3 paying clients or 2 signed LOIs</td>
                <td className="n">
                  <PilotNum k="payingClients" pl={pl} set={setPilot} /> / <PilotNum k="lois" pl={pl} set={setPilot} />
                </td>
                <td>{gate(pl.payingClients >= 3 || pl.lois >= 2)}</td>
              </tr>
              <tr>
                <td>2. Clients come back to update</td>
                <td>Clients re-run and pay</td>
                <td className="n">{returning}</td>
                <td>{gate(returning >= 2)}</td>
              </tr>
              <tr>
                <td>3. Owners of finished assets pay yearly</td>
                <td>2 or more name a yearly budget</td>
                <td className="n">
                  <PilotNum k="ownersPaying" pl={pl} set={setPilot} />
                </td>
                <td>{gate(pl.ownersPaying >= 2)}</td>
              </tr>
              <tr>
                <td>4. Banks and signers accept a locked version</td>
                <td>Written answers; 1 valuer willing to sign</td>
                <td className="n">
                  <PilotNum k="banksAnswered" pl={pl} set={setPilot} /> / <PilotNum k="signersWilling" pl={pl} set={setPilot} />
                </td>
                <td>{gate(pl.banksAnswered >= 3 && pl.signersWilling >= 1)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>Workspace data</h3>
          <p className="note" style={{ marginTop: 0 }}>
            This MVP runs in the browser with no server. Data is saved in this browser only. Export a backup to move it or share it with a colleague.
          </p>
          <div className="row">
            <button className="btn ghost" onClick={exportJson}>
              Export backup (JSON)
            </button>
            <button className="btn ghost" onClick={() => fileRef.current?.click()}>
              Import backup
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                if (window.confirm('Replace everything with the sample workspace?')) {
                  reset();
                  say('Sample workspace restored');
                }
              }}
            >
              Restore sample data
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const s = JSON.parse(await f.text()) as AppState;
                if (!Array.isArray(s.projects)) throw new Error('bad file');
                importState(s);
                say('Backup imported');
              } catch {
                say('That file is not a Feasibility AI backup');
              }
            }}
          />
          <p className="note">Sample projects: Marina Plot 28 uses the client’s workbook inputs unchanged. West Bay and Al Sadd are made-up examples.</p>
        </div>
      </div>

      {open && (
        <NewProject
          onClose={() => setOpen(false)}
          onCreate={(name, client, kind) => {
            const id = createProject(name, client, kind);
            setOpen(false);
            nav(`/p/${id}/${kind === 'asset' ? 'asset' : 'inputs'}`);
          }}
        />
      )}
      {toast}
    </div>
  );
}

function PilotNum({ k, pl, set }: { k: keyof Pilot; pl: Pilot; set: (p: Pilot) => void }) {
  return (
    <input
      aria-label={k}
      type="number"
      min={0}
      value={pl[k]}
      style={{ width: 64, minHeight: 32, display: 'inline-block' }}
      onChange={(e) => set({ ...pl, [k]: Math.max(0, parseInt(e.target.value || '0', 10)) })}
    />
  );
}

function NewProject({ onClose, onCreate }: { onClose: () => void; onCreate: (n: string, c: string, k: 'development' | 'asset') => void }) {
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [kind, setKind] = useState<'development' | 'asset'>('development');
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="np-t" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <h2 id="np-t" style={{ marginTop: 0 }}>
          New project
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onCreate(name.trim(), client.trim() || 'Client', kind);
          }}
          style={{ display: 'grid', gap: 12 }}
        >
          <div>
            <label htmlFor="np-n">Project name</label>
            <input id="np-n" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
          </div>
          <div>
            <label htmlFor="np-c">Client</label>
            <input id="np-c" value={client} onChange={(e) => setClient(e.target.value)} />
          </div>
          <div>
            <label htmlFor="np-k">Where the client comes in</label>
            <select id="np-k" value={kind} onChange={(e) => setKind(e.target.value as 'development' | 'asset')}>
              <option value="development">Stage 1: a site to study (development)</option>
              <option value="asset">Stage 3: a finished, let asset (second door)</option>
            </select>
          </div>
          <div className="row">
            <button className="btn" type="submit">
              Create
            </button>
            <button className="btn ghost" type="button" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

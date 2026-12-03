import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { runFeasibility } from '../engine/feasibility.ts';
import { parseWhatIf, WHATIF_EXAMPLES } from '../engine/whatif.ts';
import { pct, qar } from '../lib/format.ts';
import { lastIssued, latest } from '../lib/model.ts';
import { viable } from '../lib/report.ts';
import { useStore } from '../lib/store.tsx';
import { Info } from '../components/ui.tsx';

interface Msg {
  user?: boolean;
  hold?: boolean;
  body: ReactNode;
}

export function WhatIfPage() {
  const { id } = useParams();
  const { project, runAndSave } = useStore();
  const p = project(id!)!;
  const [q, setQ] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const base = lastIssued(p) ?? latest(p);
  if (!base?.inputs) return <p>No issued version yet.</p>;
  const rb = runFeasibility(base.inputs);

  const ask = (question: string) => {
    if (!question.trim()) return;
    const w = parseWhatIf(question, base.inputs!);
    const out: Msg[] = [{ user: true, body: question }];
    if (!w.changes.length) {
      out.push({ body: w.notes[0] });
    } else {
      const r = runFeasibility(w.inputs);
      const failing = r.checks.filter((c) => !c.ok);
      const v = runAndSave(p.id, w.inputs, `What-if: ${w.changes.map((c) => `${c.label} ${c.to}`).join('; ')}`);
      const flip = viable(rb, base.inputs!) !== viable(r, w.inputs);
      out.push({
        hold: flip,
        body: (
          <>
            <div>
              Changed {w.changes.length} named input{w.changes.length > 1 ? 's' : ''}:
              <ul style={{ margin: '4px 0' }}>
                {w.changes.map((c) => (
                  <li key={c.path}>
                    {c.label}: {c.from} → {c.to}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              Model re-run against v{base.n}. {failing.length ? <span className="dn">Checks failing: {failing.map((c) => c.name).join('; ')}.</span> : `${r.checks.length} checks pass.`}
            </div>
            <table style={{ margin: '6px 0' }}>
              <tbody>
                <tr>
                  <td>Unlevered IRR</td>
                  <td className="n">{pct(rb.irr)}</td>
                  <td className="n">→ {pct(r.irr)}</td>
                </tr>
                <tr>
                  <td>Residual land value</td>
                  <td className="n">{qar(rb.rlv)}</td>
                  <td className="n">→ {qar(r.rlv)}</td>
                </tr>
                <tr>
                  <td>Land price</td>
                  <td className="n">{qar(rb.land)}</td>
                  <td className="n">→ {qar(r.land)}</td>
                </tr>
                <tr>
                  <td>Peak equity</td>
                  <td className="n">{qar(rb.peakEquity)}</td>
                  <td className="n">→ {qar(r.peakEquity)}</td>
                </tr>
              </tbody>
            </table>
            {flip ? (
              <b className="dn">The conclusion flipped. Saved as v{v.n} and held for a person to review before anyone relies on it.</b>
            ) : (
              <span>
                Conclusion unchanged. Saved as v{v.n} (draft). <Link to="../versions">Compare versions</Link>
              </span>
            )}
          </>
        ),
      });
    }
    setMsgs((m) => [...m, ...out]);
    setQ('');
  };

  return (
    <>
      <h1>What-if: ask in plain words, the model answers <Info>The assistant may only change named inputs. The model recalculates, the checks run again, and every answer is saved as a version. If the conclusion flips, the version is held for review. Answers are measured against v{base.n} ({base.label}).</Info></h1>
      <div className="grid2">
        <div className="card">
          <div className="chat" aria-live="polite">
            {msgs.length === 0 && <div className="msg a">Ask about sale prices, rents, build cost, land price, construction or sell-out months, interest, loan to cost, or a case.</div>}
            {msgs.map((m, i) => (
              <div key={i} className={`msg ${m.user ? 'u' : 'a'} ${m.hold ? 'hold' : ''}`}>
                {m.body}
              </div>
            ))}
          </div>
          <form
            className="row"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              ask(q);
            }}
          >
            <input aria-label="Ask a what-if" value={q} onChange={(e) => setQ(e.target.value)} placeholder="What if…" style={{ flex: '1 1 14em' }} />
            <button className="btn ai">Ask</button>
          </form>
          <div className="row" style={{ marginTop: 10 }}>
            {WHATIF_EXAMPLES.map((x) => (
              <button key={x} className="btn ghost sm" onClick={() => ask(x)}>
                {x}
              </button>
            ))}
          </div>
        </div>
        <div className="card">
          <h3>How this works</h3>
          <ol style={{ paddingLeft: 18, margin: 0, fontSize: 15 }}>
            <li>The question is turned into changes to named inputs only.</li>
            <li>The same feasibility model re-runs on those inputs.</li>
            <li>All model checks run again.</li>
            <li>The result is saved as a new version of the record.</li>
            <li>If the conclusion flips (land value against land price, or IRR against the hurdle), the version is held for review.</li>
          </ol>
          <p className="note">
            MVP: the parser runs in the browser and understands common phrasings. The backend phase swaps in an LLM that calls the same “change input” tool, so the rules above do not change.
          </p>
          <p className="note">
            Base for comparison: v{base.n}, IRR {pct(rb.irr)}, land value {qar(rb.rlv)}.
          </p>
        </div>
      </div>
    </>
  );
}

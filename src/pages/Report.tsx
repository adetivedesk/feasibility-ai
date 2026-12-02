import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { runFeasibility, sensitivity } from '../engine/feasibility.ts';
import type { FeasibilityResult } from '../engine/types.ts';
import { Bars, CashChart, Heat, StatusChip, useToast } from '../components/ui.tsx';
import { dateStr, pct, qar } from '../lib/format.ts';
import type { ReportState } from '../lib/model.ts';
import { buildSlides, checkReport, countTags, PART_NAMES, preIssueChecks, type Part, type Slide } from '../lib/report.ts';
import { useStore } from '../lib/store.tsx';

export function ReportPage() {
  const { id } = useParams();
  const { project, setReport, setStatus, updateProject, state } = useStore();
  const p = project(id!)!;
  const fv = p.versions.filter((v) => v.kind === 'feasibility');
  const [toast, say] = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const rs: ReportState = p.report ?? { versionId: fv[fv.length - 1]?.id ?? '', valuationDate: '', reportDate: '', notes: {}, status: 'draft' };
  const v = fv.find((x) => x.id === rs.versionId) ?? fv[fv.length - 1];
  const r = useMemo(() => (v?.inputs ? runFeasibility(v.inputs) : null), [v]);
  const grid = useMemo(() => (v?.inputs ? sensitivity(v.inputs) : null), [v]);
  const [sel, setSel] = useState('A1');
  const [print, setPrint] = useState(false);
  if (!v || !r || !grid) return <p>No version to report on. <Link to="../inputs">Run the model first.</Link></p>;
  const drafted = !!p.report && p.report.versionId === v.id;
  const slides = buildSlides(p, v, r, grid);
  const issues = drafted ? checkReport(slides, rs, v, r) : [];
  const blocks = issues.filter((i) => i.level === 'block');
  const pre = preIssueChecks(slides, rs, issues);
  const cur = slides.find((s) => s.id === sel) ?? slides[2];
  const save = (patch: Partial<ReportState>) => setReport(p.id, { ...rs, versionId: v.id, ...patch });
  const issued = v.status === 'Issued' || v.status === 'Locked';

  if (print)
    return (
      <div>
        <div className="row noprint" style={{ marginBottom: 14 }}>
          <button className="btn" onClick={() => window.print()}>
            Print or save as PDF
          </button>
          <button className="btn ghost" onClick={() => setPrint(false)}>
            Back to builder
          </button>
        </div>
        {slides.map((s, i) => (
          <SlideView key={s.id} s={s} n={i + 1} r={r} grid={grid} hurdle={v.inputs!.shared.discountRate} note={rs.notes[s.id]} footer={`${p.name} · v${v.n} · valuation date ${rs.valuationDate ? dateStr(rs.valuationDate) : '–'}`} stamp />
        ))}
      </div>
    );

  return (
    <>
      <h1>Report and review: AI drafts the words, the model supplies every number</h1>
      <p className="lead">
        The report follows the house spine: front matter, then parts A to H. Figures are linked to version {v.n}. Analyst notes are checked: a number that does not trace to the model or the input record is blocked unless it carries a source.
      </p>

      <div className="flow">
        {['Drafted', 'Checker clear', 'Reviewed by a person', 'Issued to client'].map((s, i) => {
          const step = !drafted ? 0 : rs.status === 'issued' || issued ? 4 : rs.status === 'reviewed' ? 3 : blocks.length ? 1 : 2;
          return (
            <div key={s} className={step > i ? 'ok' : step === i ? 'on' : ''}>
              {i + 1}. {s}
            </div>
          );
        })}
      </div>

      <div className="card row" style={{ marginTop: 14 }}>
        <div style={{ flex: '1 1 220px' }}>
          <label htmlFor="rv">Version</label>
          <select id="rv" value={v.id} onChange={(e) => setReport(p.id, { ...rs, versionId: e.target.value, status: 'draft' })}>
            {fv.map((x) => (
              <option key={x.id} value={x.id}>
                v{x.n} · {x.label} · {x.status}
              </option>
            ))}
          </select>
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label htmlFor="vd">Valuation date</label>
          <input id="vd" type="date" value={rs.valuationDate} onChange={(e) => save({ valuationDate: e.target.value })} disabled={!drafted} />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label htmlFor="rd">Report date</label>
          <input id="rd" type="date" value={rs.reportDate} onChange={(e) => save({ reportDate: e.target.value })} disabled={!drafted} />
        </div>
        <StatusChip status={v.status} />
      </div>

      {!drafted ? (
        <div className="card" style={{ marginTop: 14 }}>
          <p style={{ marginTop: 0 }}>
            Version {v.n} is ready. The draft will have {slides.length} key slides in the house structure; the full report adds exhibits up to about 47 slides.
          </p>
          <button
            className="btn ai"
            onClick={() => {
              setReport(p.id, { versionId: v.id, valuationDate: '', reportDate: '', notes: {}, status: 'draft' });
              updateProject(p.id, () => {}, `Report drafted from v${v.n}`);
              say(`Drafted ${slides.length} slides from v${v.n}`);
            }}
          >
            Draft the report
          </button>
          <p className="note">MVP: drafting uses fixed templates in the browser. The backend phase plugs an LLM into this step; the number linking and checker stay the same.</p>
        </div>
      ) : (
        <div className="slides" style={{ marginTop: 16 }}>
          <div>
            {(Object.keys(PART_NAMES) as Part[]).map((part) => {
              const ss = slides.filter((s) => s.part === part);
              if (!ss.length) return null;
              return (
                <div className="part" key={part}>
                  <div>{PART_NAMES[part]}</div>
                  {ss.map((s) => (
                    <button key={s.id} className={`sl ${s.id === cur.id ? 'on' : ''} ${issues.some((i) => i.slideId === s.id && i.level === 'block') ? 'flag' : ''}`} onClick={() => setSel(s.id)}>
                      <u>{s.id === 'cover' || s.id === 'notice' ? '' : s.id}</u>
                      <span>{s.title}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <div style={{ display: 'grid', gap: 14, position: 'sticky', top: 70 }}>
            <SlideView s={cur} n={slides.indexOf(cur) + 1} r={r} grid={grid} hurdle={v.inputs!.shared.discountRate} note={rs.notes[cur.id]} footer={`${p.name} · v${v.n}`} stamp />
            <div>
              <label htmlFor="note">Analyst note on this slide (checked before issue)</label>
              <textarea
                id="note"
                value={rs.notes[cur.id] ?? ''}
                placeholder="Add context for the client. Numbers must match the model, or add [source: …]"
                onChange={(e) => save({ notes: { ...rs.notes, [cur.id]: e.target.value }, status: 'draft' })}
                disabled={issued}
              />
            </div>
            <div>
              <h3>
                Checker {blocks.length ? <span className="chip bad">{blocks.length} blocking</span> : <span className="chip ok">nothing blocks issue</span>}
              </h3>
              {issues.length === 0 && <p className="note">All figures trace to model v{v.n}.</p>}
              {issues.map((i, k) => (
                <div key={k} className={`issue ${i.level === 'warn' ? 'warn' : ''}`}>
                  <b>{i.level === 'block' ? 'Blocks issue' : 'Warning'}</b>
                  {i.slideId && (
                    <>
                      {' · '}
                      <button className="btn ghost sm" onClick={() => setSel(i.slideId!)}>
                        Slide {i.slideId}
                      </button>
                    </>
                  )}
                  <div>{i.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {drafted && (
        <>
          <h2>Pre-issue checks</h2>
          <div className="card" style={{ columns: '2 22em', fontSize: 14 }}>
            {pre.map((c) => (
              <div key={c.name} style={{ breakInside: 'avoid', padding: '3px 0' }}>
                <span className={c.ok ? 'up' : 'dn'}>{c.ok ? '✓' : '✕'}</span> {c.name}
              </div>
            ))}
          </div>

          <h2>Review and issue</h2>
          <div className="card">
            {issued ? (
              <p style={{ margin: 0 }}>
                <span className="chip ok">Issued</span> Version {v.n} was issued{rs.issuedAt ? ` on ${dateStr(rs.issuedAt)}` : ''}, marked “indicative, for the client’s own decisions”. Stage 2 is now open.{' '}
                <Link to="../versions">Go to versions</Link>
              </p>
            ) : rs.status === 'reviewed' ? (
              <div className="row">
                <span className="chip ok">Reviewed by {rs.reviewer}</span>
                <label className="row" style={{ gap: 6, margin: 0 }}>
                  <input type="checkbox" checked={p.updateOffered} onChange={(e) => updateProject(p.id, (x) => void (x.updateOffered = e.target.checked))} /> Offer an update at delivery (pilot test 2)
                </label>
                <button
                  className="btn"
                  disabled={blocks.length > 0}
                  onClick={() => {
                    setStatus(p.id, v.id, 'Issued');
                    save({ status: 'issued', issuedAt: new Date().toISOString() });
                    say(`Version ${v.n} issued`);
                  }}
                >
                  Issue version {v.n} to the client
                </button>
              </div>
            ) : (
              <div className="row">
                <button
                  className="btn"
                  disabled={blocks.length > 0}
                  onClick={() => {
                    save({ status: 'reviewed', reviewer: state.user, reportDate: rs.reportDate || today });
                    if (v.status === 'Held for review' || v.status === 'Draft') setStatus(p.id, v.id, 'Reviewed');
                  }}
                >
                  Mark as reviewed
                </button>
                {blocks.length > 0 && <span className="note">Clear the blocking items first.</span>}
              </div>
            )}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn ghost" onClick={() => setPrint(true)}>
              Print view (PDF)
            </button>
            <span className="note">
              Inputs: {countTags(v.inputs!).given} given, {countTags(v.inputs!).sourced} sourced, {countTags(v.inputs!).estimate} our estimate.
            </span>
          </div>
        </>
      )}
      {toast}
    </>
  );
}

function SlideView({ s, n, r, grid, hurdle, note, footer, stamp }: { s: Slide; n: number; r: FeasibilityResult; grid: { irr: number | null; rlv: number }[][]; hurdle: number; note?: string; footer: string; stamp?: boolean }) {
  return (
    <div className="slide">
      <div className="kick">{PART_NAMES[s.part]}</div>
      <div className="tt">{s.title}</div>
      <ul>
        {s.points.map((x) => (
          <li key={x}>{x}</li>
        ))}
        {note && <li style={{ color: '#7a1232' }}>{note}</li>}
      </ul>
      <div className="ex">{s.exhibit && <Exhibit kind={s.exhibit} r={r} grid={grid} hurdle={hurdle} />}</div>
      <div className="src">
        Exhibit {n} · Source: {s.source} · {footer}
      </div>
      {stamp && <div className="stamp">INDICATIVE</div>}
    </div>
  );
}

function Exhibit({ kind, r, grid, hurdle }: { kind: NonNullable<Slide['exhibit']>; r: FeasibilityResult; grid: { irr: number | null; rlv: number }[][]; hurdle: number }) {
  const box = { width: '100%', fontSize: 12, overflow: 'hidden' } as const;
  if (kind === 'cash') return <div style={box}><CashChart months={r.months} /></div>;
  if (kind === 'heat') return <div style={box}><Heat grid={grid} metric="irr" hurdle={hurdle} mark={[2, 2]} /></div>;
  if (kind === 'cost')
    return (
      <div style={box}>
        <Bars rows={[['Land', r.land + r.landAcq], ['Hard', r.hard], ['Soft', r.soft], ['Contingency', r.cont], ['Infrastructure', r.infra]]} />
      </div>
    );
  if (kind === 'kpis')
    return (
      <div style={{ ...box, display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, alignContent: 'center' }}>
        {[
          ['Residual land value', qar(r.rlv)],
          ['Unlevered IRR', pct(r.irr)],
          ['Profit on cost', pct(r.profitOnCost)],
          ['Peak equity', qar(r.peakEquity)],
        ].map(([k, v]) => (
          <div key={k} style={{ background: '#f6e8ed', borderRadius: 6, padding: 8 }}>
            <div style={{ fontSize: 10.5, color: '#6d5f64' }}>{k}</div>
            <div style={{ fontWeight: 800, fontSize: 'clamp(12px,1.4vw,18px)' }}>{v}</div>
          </div>
        ))}
      </div>
    );
  if (kind === 'mix')
    return (
      <div style={box}>
        <Bars rows={r.rows.filter((x) => x.active && x.units > 0).map((x) => [x.type, x.saleValue + x.exitValue] as [string, number])} />
      </div>
    );
  if (kind === 'checks')
    return (
      <div style={{ ...box, columns: 2 }}>
        {r.checks.map((c) => (
          <div key={c.name}>
            {c.ok ? '✓' : '✕'} {c.name}
          </div>
        ))}
      </div>
    );
  return null;
}

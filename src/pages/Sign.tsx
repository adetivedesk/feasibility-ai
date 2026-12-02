import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { uid } from '../engine/defaults.ts';
import { NumIn, StatusChip, useToast } from '../components/ui.tsx';
import { dateTime, qar } from '../lib/format.ts';
import { useStore } from '../lib/store.tsx';

// Placeholder signers: to be replaced by the partner valuers lined up in the pilot.
const SIGNERS = ['Partner valuer A (QFMA-registered company)', 'Partner valuer B (accepted by local banks)'];

export function SignPage() {
  const { id } = useParams();
  const { project, updateProject, setStatus } = useStore();
  const p = project(id!)!;
  const [toast, say] = useToast();
  const candidates = p.versions.filter((v) => v.status !== 'Held for review' && v.status !== 'Draft');
  const [vid, setVid] = useState(candidates[candidates.length - 1]?.id ?? '');
  const [signer, setSigner] = useState(SIGNERS[0]);
  const [fee, setFee] = useState(18000);

  const upd = (rid: string, fn: (r: (typeof p.signatures)[0]) => void, what: string) => updateProject(p.id, (x) => fn(x.signatures.find((r) => r.id === rid)!), what);

  return (
    <>
      <h1>Signature: optional, and the signer sets the fee</h1>
      <p className="lead">We never sign valuations, so selling the platform never clashes with valuing the same asset. A registered, independent valuer forms their own opinion on one locked version; the signature is saved on that version.</p>
      <div className="flow">
        {['Lock a version', 'Pick a signer', 'Signer checks and quotes', 'Signature saved on the version'].map((s, i) => (
          <div key={s}>
            {i + 1}. {s}
          </div>
        ))}
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>New request</h3>
          {candidates.length === 0 ? (
            <p className="note">Issue or review a version first.</p>
          ) : (
            <>
              <label htmlFor="sv">Version (will be locked)</label>
              <select id="sv" value={vid} onChange={(e) => setVid(e.target.value)}>
                {candidates.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.n} · {v.label} · {v.status}
                  </option>
                ))}
              </select>
              <label htmlFor="sg" style={{ marginTop: 12 }}>
                Signer
              </label>
              <select id="sg" value={signer} onChange={(e) => setSigner(e.target.value)}>
                {SIGNERS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <button
                className="btn"
                style={{ marginTop: 14 }}
                onClick={() => {
                  const v = p.versions.find((x) => x.id === vid)!;
                  if (v.status !== 'Locked') setStatus(p.id, v.id, 'Locked', `signature request to ${signer}`);
                  updateProject(p.id, (x) => void x.signatures.push({ id: uid('sig'), versionId: vid, signer, status: 'requested', requestedAt: new Date().toISOString() }), `Signature requested from ${signer} on v${v.n}`);
                  say('Request sent');
                }}
              >
                Lock version and request signature
              </button>
            </>
          )}
          <p className="note">To settle in the pilot: which registered valuers will sign a locked version, and which valuers the banks accept. Signer names above are placeholders.</p>
        </div>
        <div className="card">
          <h3>Requests</h3>
          {p.signatures.length === 0 && <p className="note">No requests yet.</p>}
          {[...p.signatures].reverse().map((r) => {
            const v = p.versions.find((x) => x.id === r.versionId);
            return (
              <div key={r.id} className="card" style={{ marginBottom: 10, background: 'var(--bg)' }}>
                <div className="row between">
                  <b>
                    v{v?.n} · {r.signer}
                  </b>
                  {v && <StatusChip status={v.status} />}
                </div>
                <div className="note">Requested {dateTime(r.requestedAt)}</div>
                {r.status === 'requested' && (
                  <div className="row" style={{ marginTop: 8 }}>
                    <div style={{ width: 160 }}>
                      <label htmlFor={`fee-${r.id}`}>Signer’s fee (QAR)</label>
                      <NumIn id={`fee-${r.id}`} value={fee} onChange={setFee} />
                    </div>
                    <button className="btn sm" style={{ alignSelf: 'end' }} onClick={() => upd(r.id, (x) => ((x.status = 'quoted'), (x.fee = fee)), `${r.signer} quoted ${qar(fee)} for v${v?.n}`)}>
                      Record quote
                    </button>
                    <button className="btn ghost sm" style={{ alignSelf: 'end' }} onClick={() => upd(r.id, (x) => void (x.status = 'declined'), `${r.signer} declined v${v?.n}`)}>
                      Declined
                    </button>
                  </div>
                )}
                {r.status === 'quoted' && (
                  <div className="row" style={{ marginTop: 8 }}>
                    <span className="chip">Quoted {qar(r.fee ?? 0)}, set by the signer</span>
                    <button className="btn sm" onClick={() => upd(r.id, (x) => ((x.status = 'signed'), (x.signedAt = new Date().toISOString())), `${r.signer} signed v${v?.n}`)}>
                      Record signature
                    </button>
                  </div>
                )}
                {r.status === 'signed' && (
                  <p style={{ margin: '8px 0 0' }}>
                    <span className="chip ok">Signed {r.signedAt ? dateTime(r.signedAt) : ''}</span> Saved on v{v?.n}. Any change now makes a new version and needs a new request.
                  </p>
                )}
                {r.status === 'declined' && <span className="chip bad">Declined</span>}
              </div>
            );
          })}
        </div>
      </div>
      {toast}
    </>
  );
}

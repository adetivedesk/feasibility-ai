import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { uid } from '../engine/defaults.ts';
import { StatusChip, useToast } from '../components/ui.tsx';
import { dateTime } from '../lib/format.ts';
import { useStore } from '../lib/store.tsx';

export function SharePage() {
  const { id } = useParams();
  const { project, setStatus, updateProject } = useStore();
  const p = project(id!)!;
  const lockable = p.versions.filter((v) => v.status !== 'Held for review');
  const [vid, setVid] = useState(lockable[lockable.length - 1]?.id ?? '');
  const [aud, setAud] = useState('Lender');
  const [toast, say] = useToast();
  const v = p.versions.find((x) => x.id === vid);

  return (
    <>
      <h1>Lock and share: freeze one version for a lender, board or signer</h1>
      <p className="lead">A locked version never changes. Any later edit makes a new version. Readers get a read-only view of exactly what was locked, and every share is logged.</p>
      <div className="grid2">
        <div className="card">
          <label htmlFor="lv">Version</label>
          <select id="lv" value={vid} onChange={(e) => setVid(e.target.value)}>
            {lockable.map((x) => (
              <option key={x.id} value={x.id}>
                v{x.n} · {x.label} · {x.status}
              </option>
            ))}
          </select>
          <label htmlFor="la" style={{ marginTop: 12 }}>
            Shared with
          </label>
          <select id="la" value={aud} onChange={(e) => setAud(e.target.value)}>
            <option>Lender</option>
            <option>Investment board</option>
            <option>Co-investor</option>
            <option>Registered valuer (for signature)</option>
          </select>
          <div className="row" style={{ marginTop: 14 }}>
            <button
              className="btn"
              disabled={!v}
              onClick={() => {
                if (!v) return;
                if (v.status !== 'Locked') setStatus(p.id, v.id, 'Locked', aud);
                const code = `${p.id.slice(-4)}-v${v.n}-${Math.random().toString(36).slice(2, 6)}`;
                updateProject(p.id, (x) => void x.shares.push({ id: uid('s'), versionId: v.id, audience: aud, createdAt: new Date().toISOString(), code }), `v${v.n} shared read-only with ${aud}`);
                say(`v${v.n} locked and shared with ${aud}`);
              }}
            >
              Lock and create read-only link
            </button>
            {v && <StatusChip status={v.status} />}
          </div>
          <p className="note">In the backend phase the link opens a read-only page with sign-in for the reader. In this MVP the link is recorded but not served.</p>
        </div>
        <div className="card">
          <h3>Shares</h3>
          {p.shares.length === 0 ? (
            <p className="note">Nothing shared yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Version</th>
                  <th>With</th>
                  <th>Link</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {[...p.shares].reverse().map((s) => {
                  const sv = p.versions.find((x) => x.id === s.versionId);
                  const link = `app.feasibility.ai/view/${s.code}`;
                  return (
                    <tr key={s.id}>
                      <td>v{sv?.n ?? '?'}</td>
                      <td>{s.audience}</td>
                      <td>
                        <button
                          className="btn ghost sm"
                          title={link}
                          onClick={() => navigator.clipboard?.writeText(link).then(() => say('Link copied'), () => say(link))}
                        >
                          Copy link
                        </button>
                      </td>
                      <td className="note">{dateTime(s.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {toast}
    </>
  );
}

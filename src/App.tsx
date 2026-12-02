import { useEffect } from 'react';
import { HashRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useMatch, useParams } from 'react-router-dom';
import { hasIssued, projectStage, STAGE_NAMES } from './lib/model.ts';
import { useStore } from './lib/store.tsx';
import { AssetPage } from './pages/Asset.tsx';
import { InputsPage } from './pages/Inputs.tsx';
import { PacksPage } from './pages/Packs.tsx';
import { Portfolio } from './pages/Portfolio.tsx';
import { ReportPage } from './pages/Report.tsx';
import { ResultsPage } from './pages/Results.tsx';
import { SharePage } from './pages/Share.tsx';
import { SignPage } from './pages/Sign.tsx';
import { VersionsPage } from './pages/Versions.tsx';
import { WhatIfPage } from './pages/WhatIf.tsx';

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Portfolio />} />
          <Route path="p/:id" element={<ProjectOutlet />}>
            <Route index element={<ProjectHome />} />
            <Route path="inputs" element={<InputsPage />} />
            <Route path="results" element={<ResultsPage />} />
            <Route path="report" element={<ReportPage />} />
            <Route path="versions" element={<VersionsPage />} />
            <Route path="whatif" element={<WhatIfPage />} />
            <Route path="share" element={<SharePage />} />
            <Route path="asset" element={<AssetPage />} />
            <Route path="packs" element={<PacksPage />} />
            <Route path="sign" element={<SignPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

function Shell() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="app">
      <Side />
      <main>
        <Outlet />
      </main>
    </div>
  );
}

function Side() {
  const { project } = useStore();
  const id = useMatch('/p/:id/*')?.params.id;
  const p = id ? project(id) : undefined;
  const nl = (to: string, label: string, off = false) => (
    <NavLink to={to} end className={({ isActive }) => `nl ${isActive ? 'active' : ''} ${off ? 'off' : ''}`} aria-disabled={off}>
      {label}
    </NavLink>
  );
  const dev = p?.kind === 'development';
  const issued = p ? hasIssued(p) : false;
  return (
    <nav className="side" aria-label="Main">
      <Link to="/" className="brand">
        <b>جدوى</b>
        <div>
          <span>Feasibility AI</span>
          <small>The financial memory of real estate projects</small>
        </div>
      </Link>
      {nl('/', 'Portfolio')}
      {p && (
        <>
          <div className="pname">{p.name}</div>
          {dev && (
            <>
              <div className="ph">Stage 1 · First study</div>
              {nl(`/p/${p.id}/inputs`, 'Intake & data')}
              {nl(`/p/${p.id}/results`, 'Model results', !p.versions.length)}
              {nl(`/p/${p.id}/report`, 'Report & review', !p.versions.length)}
              <div className="ph">Stage 2 · Live project</div>
              {nl(`/p/${p.id}/versions`, 'Versions & compare', !issued)}
              {nl(`/p/${p.id}/whatif`, 'What-if', !issued)}
              {nl(`/p/${p.id}/share`, 'Lock & share', !issued)}
              {!issued && <div className="gate">Opens after version 1 is issued</div>}
            </>
          )}
          <div className="ph">Stage 3 · After handover</div>
          {nl(`/p/${p.id}/asset`, 'Asset record', dev && !issued)}
          {nl(`/p/${p.id}/packs`, 'Investor & lender packs', !p.asset)}
          {nl(`/p/${p.id}/sign`, 'Signature (optional)', !p.versions.length)}
          {!dev && nl(`/p/${p.id}/share`, 'Lock & share', !p.versions.length)}
          {dev && !issued && <div className="gate">For completed projects, or owners joining at stage 3</div>}
        </>
      )}
    </nav>
  );
}

function ProjectOutlet() {
  const { id } = useParams();
  const { project } = useStore();
  const p = id ? project(id) : undefined;
  if (!p) return <Navigate to="/" replace />;
  const st = projectStage(p);
  return (
    <>
      <div className="top">
        <div className="t">
          {p.name}
          <small>
            {p.client} · Stage {st}: {STAGE_NAMES[st]}
          </small>
        </div>
        <div className="row">
          <span className="chip">{p.versions.length} version{p.versions.length === 1 ? '' : 's'}</span>
          <Link to="/" className="btn ghost sm">
            All projects
          </Link>
        </div>
      </div>
      <div className="wrap">
        <Outlet />
      </div>
    </>
  );
}

function ProjectHome() {
  const { id } = useParams();
  const { project } = useStore();
  const p = project(id!)!;
  if (p.kind === 'asset') return <Navigate to="asset" replace />;
  return <Navigate to={p.versions.length ? 'results' : 'inputs'} replace />;
}

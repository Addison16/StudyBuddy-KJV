import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { SessionProvider, useSession } from './lib/session';
import { setPrefs, usePrefs } from './lib/prefs';
import { PlanProvider } from './lib/plan';
import { Shell } from './components/Shell';
import { Lines, toast } from './components/ui';
import { Join, NewPassword, Reset, Setup, SignIn, Welcome } from './pages/Auth';
import { Home } from './pages/Home';
import { Reader } from './pages/Reader';
import { Search } from './pages/Search';
import { Studies, StudyPage } from './pages/Studies';
import { SessionPlayer } from './pages/SessionPlayer';
import { Answers, AnswerPage, Practice } from './pages/Answers';
import { MyStudy } from './pages/MyStudy';
const OldTestament = lazy(() => import('./pages/OldTestament'));
const Dictionary = lazy(() => import('./pages/Dictionary').then((m) => ({ default: m.Dictionary })));
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));
const PracticeRound = lazy(() => import('./pages/PracticeRound').then((m) => ({ default: m.PracticeRound })));
const GroupPage = lazy(() => import('./pages/Group').then((m) => ({ default: m.GroupPage })));
const ExportPage = lazy(() => import('./pages/Export').then((m) => ({ default: m.ExportPage })));
const MapPage = lazy(() => import('./pages/Places'));
const Apocrypha = lazy(() => import('./pages/Apocrypha'));
const TimelinePage = lazy(() => import('./pages/Timeline'));

const Builder = lazy(() => import('./pages/Builder'));
const Admin = lazy(() => import('./pages/Admin'));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!pathname.startsWith('/read')) window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Gate() {
  const { phase } = useSession();
  const prefs = usePrefs();
  useEffect(() => {
    const w = sessionStorage.getItem('sb-setup-warning');
    if (phase.kind === 'ready' && w) {
      sessionStorage.removeItem('sb-setup-warning');
      toast(w, undefined, 12000);
    }
  }, [phase.kind]);

  if (phase.kind === 'loading')
    return (
      <div className="auth">
        <div className="auth-card"><Lines n={4} /></div>
      </div>
    );
  if (phase.kind === 'setup') return <Setup server={phase.server} />;
  if (phase.kind === 'new-password') return <NewPassword me={phase.me} />;
  if (phase.kind === 'signed-out')
    return (
      <Routes>
        <Route path="/join/:code" element={<Join server={phase.server} />} />
        <Route path="/join" element={<Join server={phase.server} />} />
        <Route path="/reset/:token" element={<Reset />} />
        <Route path="*" element={<SignIn server={phase.server} />} />
      </Routes>
    );
  if (!prefs.welcomed) return <Welcome onDone={() => setPrefs({ welcomed: true })} />;
  return (
    <PlanProvider key={phase.me.user.id}><Shell>
      <ScrollTop />
      <Suspense fallback={<div className="page"><Lines /></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/read" element={<Reader />} />
          <Route path="/read/:book" element={<Reader />} />
          <Route path="/read/:book/:chapter" element={<Reader />} />
          <Route path="/read/:book/:chapter/:verse" element={<Reader />} />
          <Route path="/search" element={<Search />} />
          <Route path="/dictionary" element={<Dictionary />} />
          <Route path="/dictionary/:source/:key" element={<Dictionary />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/export" element={<ExportPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/studies" element={<Studies />} />
          <Route path="/studies/apocrypha" element={<Apocrypha />} />
          <Route path="/studies/apocrypha/:book/:chapter?" element={<Apocrypha />} />
          <Route path="/studies/new" element={<Builder />} />
          <Route path="/studies/:id" element={<StudyPage />} />
          <Route path="/studies/:id/edit" element={<Builder />} />
          <Route path="/studies/:id/session/:n" element={<SessionPlayer />} />
          <Route path="/texts/:id" element={<OldTestament />} />
          <Route path="/answers" element={<Answers />} />
          <Route path="/answers/:id" element={<AnswerPage />} />
          <Route path="/answers/:id/practice" element={<Practice />} />
          <Route path="/me" element={<MyStudy />} />
          <Route path="/me/:tab" element={<MyStudy />} />
          <Route path="/practice/:game" element={<PracticeRound />} />
          <Route path="/group" element={<GroupPage />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/join/*" element={<Navigate to="/" replace />} />
          <Route path="/reset/:token" element={<Reset />} />
          <Route path="*" element={<div className="page"><h1>Not found</h1><p className="quiet">That page does not exist.</p></div>} />
        </Routes>
      </Suspense>
    </Shell></PlanProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </BrowserRouter>
  );
}

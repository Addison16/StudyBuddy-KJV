import { usePackState } from '../lib/library';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router';
import { BookOpen, GraduationCap, House, Library, MessageCircleQuestion, Pause, Play, Search, Settings, Shield, Sparkles, X, UserRound, LogOut } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { fmtBytes, fmtTimeLeft } from '../lib/api';
import { useSession } from '../lib/session';
import { cancel, pause, resume, useUploads } from '../lib/uploads';
import { Logo, SavePill, Sheet, Toaster, toast } from './ui';
import { PlanChat } from './PlanChat';
import { manage } from '../lib/plan';
import { AskPanel, useAsk } from '../pages/Ask';
import { Celebrations, GameProvider } from './Game';

const NAV = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/read', label: 'Read', icon: BookOpen },
  { to: '/studies', label: 'Studies', icon: GraduationCap },
  { to: '/answers', label: 'Answers', icon: MessageCircleQuestion },
  { to: '/me', label: 'My Study', icon: Library },
];

export function Shell({ children }: { children: ReactNode }) {
  const { me, signOut } = useSession();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  const library = usePackState().content;
  const navigate = useNavigate();
  const ask = useAsk();

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => setMenu(false), [loc.pathname, loc.search]);

  // A new version of the app is offered, never forced.
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({ immediate: true });
  useEffect(() => {
    if (needRefresh) toast('A new version of Study Buddy is ready.', { label: 'Reload', run: () => void updateServiceWorker(true) }, 60_000);
  }, [needRefresh, updateServiceWorker]);

  return (
    <GameProvider>
    <div className="app">
      <a href="#main" className="skip">Skip to content</a>
      <nav className="tabbar" aria-label="Main">
        <Link to="/" className="rail-logo" aria-label="Home">
          <Logo size={40} />
        </Link>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `navlink ${isActive ? 'active' : ''}`}>
            <n.icon aria-hidden />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="main">
        <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
          <Link to="/" className="brand"><Logo size={29} />{me?.server.serverName ?? 'Study Buddy'}</Link>
          <span className="spacer" />
          {!/^\/studies\/(new|[^/]+\/edit)$/.test(loc.pathname) && <SavePill />}
          {me && me.ai.mode !== 'off' && (
            <button className="icon-btn" aria-label="Ask" onClick={() => ask.open({})}>
              <Sparkles />
            </button>
          )}
          <button className="icon-btn" aria-label="Search" onClick={() => navigate('/search')}>
            <Search />
          </button>
          <button className="icon-btn" aria-label="Your account" onClick={() => setMenu(true)}>
            <UserRound />
          </button>
        </header>
        <main id="main" tabIndex={-1}>
          {library?.error && <div className="error-box row wrap" role="alert">
            <span className="grow">{library.stale ? 'Using the previous study library. ' : ''}{library.error}</span>
            <button className="btn small" onClick={() => location.reload()}>Retry</button>
          </div>}
          {children}
        </main>
      </div>
      <Sheet open={menu} onClose={() => setMenu(false)} title={me?.user.displayName ?? 'Account'}>
        <ul className="list">
          <li>
            <Link className="list-item" to="/settings">
              <Settings size={20} aria-hidden /> Settings
            </Link>
          </li>
          {me && (me.ai.mode !== 'off' || me.user.role === 'admin') && <li>
            <Link className="list-item" to={manage} onClick={() => setMenu(false)}>
              <Sparkles size={20} aria-hidden /> AI connections
            </Link>
          </li>}
          {me?.user.role === 'admin' && (
            <li>
              <Link className="list-item" to="/admin">
                <Shield size={20} aria-hidden /> Admin
              </Link>
            </li>
          )}
          <li>
            <button className="list-item btn ghost block" style={{ justifyContent: 'flex-start', borderRadius: 0 }} onClick={() => void signOut()}>
              <LogOut size={20} aria-hidden /> Sign out
            </button>
          </li>
        </ul>
        <p className="quiet tiny mt">Signed in as {me?.user.username}. Study Buddy {me?.server.version}.</p>
      </Sheet>
      <UploadTray />
      <AskPanel key={ask.key} />
      <PlanChat />
      <Celebrations />
      <Toaster />
    </div>
    </GameProvider>
  );
}

function UploadTray() {
  const list = useUploads();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (list.some((u) => u.status !== 'done')) setHidden(false);
  }, [list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list.length || hidden) return null;
  return (
    <section className="tray" aria-label="Uploads">
      <div className="row between">
        <strong className="small">Uploads</strong>
        <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label="Hide uploads" onClick={() => setHidden(true)}>
          <X size={18} />
        </button>
      </div>
      {list.map((u) => {
        const pct = u.size ? Math.round((u.sent / u.size) * 100) : 0;
        const left = u.speed > 0 ? (u.size - u.sent) / u.speed : NaN;
        return (
          <div key={u.id} className="tray-item">
            <div className="row">
              <span className="name grow" title={u.name}>{u.name}</span>
              {u.status === 'uploading' && (
                <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Pause ${u.name}`} onClick={() => pause(u.id)}>
                  <Pause size={16} />
                </button>
              )}
              {(u.status === 'paused' || u.status === 'error') && (
                <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Resume ${u.name}`} onClick={() => void resume(u.id)}>
                  <Play size={16} />
                </button>
              )}
              {u.status !== 'done' && (
                <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Cancel ${u.name}`} onClick={() => void cancel(u.id)}>
                  <X size={16} />
                </button>
              )}
            </div>
            <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${u.name} upload`}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="tiny quiet row between" style={{ marginTop: 4 }}>
              <span>
                {u.status === 'done' ? 'Uploaded' : u.status === 'error' ? u.error : u.status === 'paused' ? 'Paused' : u.status === 'queued' ? 'Waiting' : `${fmtBytes(u.sent)} of ${fmtBytes(u.size)}`}
              </span>
              <span>{u.status === 'uploading' ? fmtTimeLeft(left) : `${pct}%`}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

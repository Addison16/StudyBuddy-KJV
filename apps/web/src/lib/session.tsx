import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { get, post, ApiError } from './api';
import { openUserDb } from './db';
import { adoptPrefs, switchPreferences } from './prefs';
import { startSync, stopSync, getRecord } from './sync';
import { clearUploads, restoreUploads } from './uploads';

export interface User { id: string; username: string; displayName: string; email: string | null; role: 'admin' | 'member'; trusted: boolean; avatarFileId: string | null; mustChangePassword?: boolean }
export interface ServerInfo {
  onlineEditions?: string[];
  serverName: string; welcome: string; joinMode: 'invite' | 'open' | 'approval'; version: string;
  /** Levels and achievements for everyone on the server. Missing on older servers, which means on. */
  levels?: boolean;
  /** The group page. */
  together?: boolean;
  /** This server can send email (resets, invites, reminders). */
  email?: boolean;
}
export interface AiStatus { mode: 'off' | 'byok' | 'shared'; enabled: boolean; canAddOwn: boolean; providers: AiProvider[]; dailyLimit: number; usedToday: number }
export interface AiProvider { id: string; scope: 'user' | 'server'; kind: string; label: string; baseUrl: string | null; keyLast4: string | null; defaultModel: string | null; createdAt: number; shared?: boolean }
export interface Me { user: User; server: ServerInfo; ai: AiStatus }

type Phase =
  | { kind: 'loading' }
  | { kind: 'setup'; server: ServerInfo }
  | { kind: 'signed-out'; server: ServerInfo }
  // An admin set this person's password, so they choose their own before the app opens.
  | { kind: 'new-password'; me: Me }
  | { kind: 'ready'; me: Me; offline?: boolean };

interface Ctx {
  phase: Phase;
  me: Me | null;
  refresh: () => Promise<void>;
  signedIn: (me: Me) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<Ctx>(null as unknown as Ctx);
export const useSession = () => useContext(SessionContext);
export const useMe = () => {
  const me = useContext(SessionContext).me;
  if (!me) throw new Error('Not signed in');
  return me;
};

async function begin(me: Me) {
  openUserDb(me.user.id);
  switchPreferences(me.user.id);
  localStorage.setItem('sb-me', JSON.stringify(me));
  localStorage.removeItem('sb-answers'); // the shared copy older versions kept; answers are now kept per account
  const first = startSync();
  void restoreUploads();
  // On a new device, wait briefly for saved preferences so the welcome cards are not shown twice.
  const local = await getRecord('prefs', 'reading');
  if (!local) await Promise.race([first, new Promise((r) => setTimeout(r, 2500))]);
  adoptPrefs(await getRecord('prefs', 'reading'));
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });

  const load = useCallback(async () => {
    try {
      const status = await get<ServerInfo & { needsSetup: boolean }>('/setup/status');
      localStorage.setItem('sb-server', JSON.stringify(status));
      if (status.needsSetup) return setPhase({ kind: 'setup', server: status });
      try {
        if (localStorage.getItem('sb-logout-pending')) {
          await post('/auth/logout').then(() => localStorage.removeItem('sb-logout-pending'), () => undefined);
          return setPhase({ kind: 'signed-out', server: status });
        }
        const me = await get<Me>('/auth/me');
        if (me.user.mustChangePassword) return setPhase({ kind: 'new-password', me });
        await begin(me);
        setPhase({ kind: 'ready', me });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          localStorage.removeItem('sb-me');
          switchPreferences();
          setPhase({ kind: 'signed-out', server: status });
        } else throw e;
      }
    } catch (e) {
      // Offline: carry on with the last account used on this device.
      const cached = localStorage.getItem('sb-me');
      if (cached && !(JSON.parse(cached) as Me).user.mustChangePassword) {
        const me = JSON.parse(cached) as Me;
        await begin(me);
        setPhase({ kind: 'ready', me, offline: true });
      } else {
        const server = JSON.parse(localStorage.getItem('sb-server') ?? 'null') ?? { serverName: 'Study Buddy', welcome: '', joinMode: 'invite', version: '' };
        setPhase({ kind: 'signed-out', server });
      }
      void e;
    }
  }, []);

  useEffect(() => {
    void load();
    const onOut = () => {
      if (localStorage.getItem('sb-me')) {
        localStorage.removeItem('sb-me');
        stopSync();
        void load();
      }
    };
    window.addEventListener('sb:signed-out', onOut);
    return () => window.removeEventListener('sb:signed-out', onOut);
  }, [load]);

  const currentUser = phase.kind === 'ready' || phase.kind === 'new-password' ? phase.me.user.id : undefined;
  const latestRefresh = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++latestRefresh.current;
    const me = await get<Me>('/auth/me');
    // A resume request must never restore a key removed by a newer request.
    if (request !== latestRefresh.current) return;
    const cached = localStorage.getItem('sb-me');
    if (localStorage.getItem('sb-logout-pending') || !cached) return;
    // A different tab may have switched readers. Reopen the right database
    // before showing its profile, chats or settings.
    if (me.user.id !== currentUser || me.user.mustChangePassword) return load();
    if ((JSON.parse(cached) as Me).user.id !== currentUser) return;
    localStorage.setItem('sb-me', JSON.stringify(me));
    setPhase({ kind: 'ready', me });
  }, [currentUser, load]);

  const value: Ctx = {
    phase,
    me: phase.kind === 'ready' ? phase.me : null,
    refresh,
    signedIn: (me) => {
      localStorage.removeItem('sb-logout-pending');
      if (me.user.mustChangePassword) return setPhase({ kind: 'new-password', me });
      void begin(me).then(() => setPhase({ kind: 'ready', me }));
    },
    signOut: async () => {
      latestRefresh.current++;
      stopSync();
      // Signing out offline must not restore the old session on the next online launch.
      localStorage.setItem('sb-logout-pending', '1');
      await post('/auth/logout').then(() => localStorage.removeItem('sb-logout-pending'), () => undefined);
      clearUploads();
      localStorage.removeItem('sb-me');
      switchPreferences();
      for (const k of Object.keys(localStorage)) if (k.startsWith('sb-studies-') || k.startsWith('sb-study-') || k.startsWith('sb-answers')) localStorage.removeItem(k);
      await load();
    },
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

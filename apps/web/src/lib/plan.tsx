import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSession, type AiProvider } from './session';
import { get, post } from './api';
import type { ChatgptReturn } from './chatgptReturn';
import { Sheet, toast } from '../components/ui';

export type Account = { web?: boolean; saved?: boolean; id: string; label: string; active: boolean; connected: boolean; enabled: boolean; welcome: boolean };
type AccountAction = 'welcome' | 'select' | 'disconnect';
type Status = { userId?: string; webOrigin?: string; accounts: Account[]; revoked?: boolean; enabled?: boolean; warning?: string };
const path = '/ai/chatgpt';
export const usageUrl = 'https://chatgpt.com/settings/usage';
export const positionKey = (id: string) => 'sb-chat-dot-' + id;
export const manage = '/settings?tab=ai';

type Plan = {
  webOrigin?: string; personal?: AiProvider; online: boolean;
  passage?: string; setPassage: (v?: string) => void; active?: Account; accounts: Account[]; pending: boolean; error?: string; visible: boolean; reset: number;
  update: (id: string, action: AccountAction) => Promise<void>; finish: (result: ChatgptReturn) => Promise<void>; toggle: () => void; reposition: () => void; reload: () => void;
};
const Context = createContext<Plan | null>(null);
export const usePlan = () => useContext(Context)!;

export function PlanProvider({ children }: { children: ReactNode }) {
  const { me, phase, refresh } = useSession();
  const enabled = !!me && me.ai.mode !== 'off';
  const id = me!.user.id;
  const [webOrigin, setWebOrigin] = useState<string>();
  const [online, setOnline] = useState(() => navigator.onLine && !(phase.kind === 'ready' && phase.offline));
  const [passage, setPassage] = useState<string>();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [pending, setPending] = useState(enabled);
  const [error, setError] = useState<string>();
  const [reset, setReset] = useState(0);
  const hideKey = positionKey(id) + '-hide';
  const [visible, setVisible] = useState(() => localStorage.getItem(hideKey) !== '1');
  const seq = useRef(0);
  const active = enabled ? accounts.find(a => a.active && a.connected && a.enabled) : undefined;
  // A shared service, keyless local model or external chat link isn't a personal sign-in.
  const personal = enabled ? me.ai.providers.find(p => p.scope === 'user' && !p.shared && p.keyLast4) : undefined;
  const writing = useRef(false);

  const apply = useCallback(async (work: Promise<Status>, quiet = false) => {
    const key = ++seq.current;
    if (!quiet) { writing.current = true; setPending(true); }
    try {
      const r = await work;
      if (key !== seq.current) return;
      // A second tab may have changed the session while this page was asleep.
      if (r.userId && r.userId !== id) {
        setAccounts([]);
        setWebOrigin(undefined);
        setOnline(false);
        return;
      }
      setWebOrigin(r.webOrigin);
      setAccounts(r.accounts);
      setError(r.warning);
      if (r.revoked === false) toast('Removed locally. Please confirm disconnection in ChatGPT settings.', undefined, 10000);
      if (r.enabled === false) setError('Signed in without plan access. Choose Enable plan and approve usage if available.');
      if (r.enabled === true) toast('ChatGPT connected. You can start a conversation with Ask.');
    } catch (e) {
      if (key === seq.current) {
        if (quiet) { setAccounts([]); setWebOrigin(undefined); }
        setError((e as Error).message);
      }
    } finally {
      if (key === seq.current) { writing.current = false; setPending(false); }
    }
  }, [id]);

  // A cancelled or expired sign-in must still show the reader's previous accounts.
  const finish = useCallback((result: ChatgptReturn) => apply(post<Status>(path + '/finish', result).catch(async error => {
    const previous = await get<Status>(path);
    return { ...previous, warning: error.message };
  })), [apply]);
  const reload = useCallback(() => {
    if (enabled && !writing.current) void apply(get<Status>(path), true);
  }, [enabled, apply]);
  const update = useCallback((id: string, action: AccountAction) =>
    apply(post<Status>(path + '/account', { id, action })), [apply]);
  useEffect(() => {
    if (!enabled) {
      seq.current++;
      writing.current = false;
      setAccounts([]);
      setPending(false);
      setWebOrigin(undefined);
      return;
    }
    if (location.pathname === '/settings' && location.hash.startsWith('#chatgpt=')) {
      const result = Object.fromEntries(new URLSearchParams(location.hash.slice(9))) as ChatgptReturn;
      history.replaceState(history.state, '', manage);
      void finish(result);
    } else reload();
    const offline = () => setOnline(false);
    const resume = () => {
      if (document.hidden || !navigator.onLine) return;
      reload();
      // The same account can add or remove a key in another tab or on a computer.
      void refresh().then(() => setOnline(navigator.onLine), offline);
    };
    const sync = (e: StorageEvent) => {
      if (e.key === hideKey) setVisible(e.newValue !== '1');
    };
    window.addEventListener('storage', sync);
    window.addEventListener('offline', offline);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [finish, reload, enabled, refresh, hideKey]);

  const toggle = () => {
    if (visible) localStorage.setItem(hideKey, '1');
    else localStorage.removeItem(hideKey);
    setVisible(!visible);
  };
  const reposition = () => {
    localStorage.removeItem(positionKey(id));
    setReset(v => v + 1);
  };
  const dismiss = () => {
    if (!active || pending) return;
    setAccounts(accounts.map(a => a.id === active.id ? { ...a, welcome: false } : a));
    void update(active.id, 'welcome');
  };
  return <Context.Provider value={{ webOrigin, personal, online, passage, setPassage, active, accounts, pending, error, visible, reset, update, finish, toggle, reposition, reload }}>
    {children}
    <Sheet open={!!active?.welcome} center title="You’re using your ChatGPT plan" onClose={dismiss}>
      <p>Questions you send with ChatGPT use your plan allowance or authorized credits. Each conversation stays in Study Buddy. Review limits in <a href={usageUrl} target="_blank" rel="noreferrer">ChatGPT settings</a>.</p>
      <button className="btn primary block mt" onClick={dismiss} disabled={pending}>Got it</button>
    </Sheet>
  </Context.Provider>;
}

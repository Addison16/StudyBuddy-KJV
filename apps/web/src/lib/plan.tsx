import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSession } from './session';
import { get, post } from './api';
import { Sheet, toast } from '../components/ui';

export type Account = { id: string; label: string; active: boolean; connected: boolean; enabled: boolean; welcome: boolean };
type AccountAction = 'welcome' | 'select' | 'disconnect';
type Status = { accounts: Account[]; revoked?: boolean; enabled?: boolean };
const path = '/ai/chatgpt';
export const usageUrl = 'https://chatgpt.com/settings/usage';
export const positionKey = (id: string) => 'sb-chat-dot-' + id;
export const manage = '/settings?tab=ai';

type Plan = {
  passage?: string; setPassage: (v?: string) => void; active?: Account; accounts: Account[]; pending: boolean; error?: string; visible: boolean; reset: number;
  update: (id: string, action: AccountAction) => Promise<void>; toggle: () => void; reposition: () => void; reload: () => void;
};
const Context = createContext<Plan | null>(null);
export const usePlan = () => useContext(Context)!;

export function PlanProvider({ children }: { children: ReactNode }) {
  const { me } = useSession();
  const enabled = !!me && me.ai.mode !== 'off';
  const id = me!.user.id;
  const [passage, setPassage] = useState<string>();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [pending, setPending] = useState(enabled);
  const [error, setError] = useState<string>();
  const [reset, setReset] = useState(0);
  const [visible, setVisible] = useState(() => localStorage.getItem(positionKey(id) + '-hide') !== '1');
  const seq = useRef(0);
  const active = enabled ? accounts.find(a => a.active && a.enabled) : undefined;

  const apply = useCallback(async (work: Promise<Status>, quiet = false) => {
    const key = ++seq.current;
    if (!quiet) setPending(true);
    try {
      const r = await work;
      if (key !== seq.current) return;
      setAccounts(r.accounts);
      setError(undefined);
      if (r.revoked === false) toast('Removed locally. Please confirm disconnection in ChatGPT settings.', undefined, 10000);
      if (r.enabled === false) setError('Signed in without plan access. Choose Enable plan and approve usage if available.');
      if (r.enabled === true) {
        setVisible(true);
        localStorage.removeItem(positionKey(id) + '-hide');
        toast('ChatGPT connected. Tap the floating chat button.');
      }
    } catch (e) {
      if (key === seq.current) setError((e as Error).message);
    } finally { if (key === seq.current) setPending(false); }
  }, [id]);

  const reload = useCallback(() => { if (enabled) void apply(get<Status>(path), true); }, [enabled, apply]);
  const update = useCallback((id: string, action: AccountAction) =>
    apply(post<Status>(path + '/account', { id, action })), [apply]);
  const connecting = useRef(false);
  useEffect(() => {
    if (!enabled) { setAccounts([]); setPending(false); return; }
    if (location.pathname === '/settings' && location.hash.startsWith('#chatgpt=')) {
      const result = Object.fromEntries(new URLSearchParams(location.hash.slice(9)));
      history.replaceState(history.state, '', manage);
      connecting.current = true;
      void apply(post<Status>(path + '/finish', result)).finally(() => { connecting.current = false; });
    } else if (!connecting.current) reload();
    const refresh = () => { if (!connecting.current && !document.hidden) reload(); };
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [apply, reload, enabled]);

  const toggle = () => {
    if (visible) localStorage.setItem(positionKey(id) + '-hide', '1');
    else localStorage.removeItem(positionKey(id) + '-hide');
    setVisible(!visible);
  };
  const reposition = () => {
    localStorage.removeItem(positionKey(id));
    if (!visible) toggle();
    setReset(v => v + 1);
  };
  const dismiss = () => {
    if (!active || pending) return;
    setAccounts(accounts.map(a => a.id === active.id ? { ...a, welcome: false } : a));
    void update(active.id, 'welcome');
  };
  return <Context.Provider value={{ passage, setPassage, active, accounts, pending, error, visible, reset, update, toggle, reposition, reload }}>
    {children}
    <Sheet open={!!active?.welcome} center title="You’re using your ChatGPT plan" onClose={dismiss}>
      <p>Questions you send with ChatGPT use your plan allowance or authorized credits. Each conversation stays in Study Buddy. Review limits in <a href={usageUrl} target="_blank" rel="noreferrer">ChatGPT settings</a>.</p>
      <button className="btn primary block mt" onClick={dismiss} disabled={pending}>Got it</button>
    </Sheet>
  </Context.Provider>;
}

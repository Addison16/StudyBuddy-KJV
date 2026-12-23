// One AI conversation in the reader. The server keeps every chat, so closing the panel, the app or the phone
// never loses it: opening the chat again brings back the last one, with a reply that finished meanwhile.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudyReport } from '@sb/shared';
import { ApiError, del, get, post, streamPost } from './api';

export interface ChatMessage { role: 'user' | 'assistant'; content: string; meta?: { report?: StudyReport; error?: string } | null }
export interface ChatSummary { id: string; title: string; context: string | null; provider?: string | null; updatedAt: number }
/** Where a chat's questions go: a ChatGPT plan, or a connection with a key. */
export type ChatService = { account: string } | { provider: string };

const POLL = 2500;
const lost = 'The connection dropped before the reply arrived.';

type SavedFocus = { ref?: string; word?: { text: string; strongs?: string }; answerId?: string };

// A saved passage can follow a chat. Page sharing and notes consent always come from the current reader.
function savedFocus(raw?: string | null): SavedFocus {
  try {
    const { ref, word, answerId } = JSON.parse(raw || '{}');
    return {
      ref: typeof ref === 'string' ? ref : undefined,
      word: typeof word?.text === 'string' ? { text: word.text, strongs: typeof word.strongs === 'string' ? word.strongs : undefined } : undefined,
      answerId: typeof answerId === 'string' ? answerId : undefined,
    };
  } catch { return {}; }
}

export function useConversation(user: string, service: ChatService, onOpen: (focus: SavedFocus) => void, onError?: (code?: string) => void) {
  const query = 'account' in service ? `account=${encodeURIComponent(service.account)}` : `provider=${encodeURIComponent(service.provider)}`;
  const key = `sb-chat-last-${user}-${'account' in service ? service.account : service.provider}`;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatId, setId] = useState<string>();
  const [list, setList] = useState<ChatSummary[]>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const current = useRef<string | undefined>(undefined);
  const stream = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stopping = useRef(false);
  // Anything started for an earlier conversation, or before the panel went away, is ignored.
  const turn = useRef(0);
  const restore = useRef(onOpen);
  restore.current = onOpen;
  const report = useRef(onError);
  report.current = onError;

  const remember = useCallback((id: string | undefined) => {
    current.current = id;
    setId(id);
    // An empty value means "New chat" was chosen, so the last one is not brought back.
    localStorage.setItem(key, id ?? '');
  }, [key]);

  /** Show the saved chat, and keep looking while its reply is still being written. */
  const load = useCallback(async (id: string, at: number, opening = false): Promise<void> => {
    const saved = await get<{ chat: ChatSummary; running: boolean; messages: ChatMessage[] }>('/ai/chats/' + encodeURIComponent(id));
    if (at !== turn.current) return;
    // Only a successful open restores the passage. Polling an unfinished reply must leave edits alone.
    if (opening) restore.current(savedFocus(saved.chat?.context));
    setMessages(saved.messages);
    setBusy(saved.running);
    if (!saved.running) return setStatus('');
    clearTimeout(timer.current);
    const again = () => {
      timer.current = setTimeout(() => {
        if (at !== turn.current) return;
        if (document.hidden) return again();
        load(id, at).catch(() => { if (at === turn.current) again(); });
      }, POLL);
    };
    again();
  }, []);

  useEffect(() => () => {
    turn.current++;
    clearTimeout(timer.current);
    stream.current?.abort();
  }, []);

  const open = useCallback(async (id: string) => {
    const at = ++turn.current;
    clearTimeout(timer.current);
    // Leave the reply of the chat before this one to the server, which saves it.
    stream.current?.abort();
    stream.current = null;
    setLoading(true);
    setError('');
    try {
      await load(id, at, true);
      if (at !== turn.current) return;
      remember(id);
      setList(undefined);
    } catch (e) {
      if (at !== turn.current) return;
      // Deleted on another device: start fresh without a complaint.
      if (e instanceof ApiError && e.status === 404) remember(undefined);
      else setError((e as Error).message);
    } finally {
      if (at === turn.current) setLoading(false);
    }
  }, [load, remember]);

  /** Bring back the chat that was open last, or the newest one on a device that has not opened any. */
  const resume = useCallback(async () => {
    const last = localStorage.getItem(key);
    if (last) return open(last);
    if (last === '') return;
    const at = ++turn.current;
    setLoading(true);
    try {
      const { chats } = await get<{ chats: ChatSummary[] }>('/ai/chats?' + query);
      if (at !== turn.current) return;
      const newest = chats.find((c) => 'account' in service || c.provider === service.provider);
      if (newest) return await open(newest.id);
    } catch {
      /* No list right now. The history button says why when it is used. */
    } finally {
      if (at === turn.current) setLoading(false);
    }
  }, [key, query, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const fresh = useCallback(() => {
    turn.current++;
    clearTimeout(timer.current);
    stream.current?.abort();
    stream.current = null;
    setMessages([]);
    setList(undefined);
    setError('');
    setStatus('');
    setBusy(false);
    setLoading(false);
    remember(undefined);
  }, [remember]);

  async function history() {
    if (list) return setList(undefined);
    setLoading(true);
    setError('');
    try {
      setList((await get<{ chats: ChatSummary[] }>('/ai/chats?' + query)).chats);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function remove(item: ChatSummary) {
    try {
      await del('/ai/chats/' + encodeURIComponent(item.id));
      if (current.current === item.id) {
        fresh();
      }
      setList(list?.filter((c) => c.id !== item.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function send(text: string, body: Record<string, unknown>) {
    if (busy || loading || stream.current) return;
    const at = ++turn.current;
    const ctl = new AbortController();
    stream.current = ctl;
    stopping.current = false;
    setBusy(true);
    setStatus('');
    setError('');
    // Asking again after a failure replaces the unanswered question instead of repeating it.
    setMessages((m) => [...(m.at(-1)?.role === 'user' && m.at(-1)!.content === text ? m.slice(0, -1) : m), { role: 'user', content: text }]);
    // Until the server names the new chat, reopening looks for the newest one, so closing right now still finds it.
    if (!current.current) localStorage.removeItem(key);
    let started = false, ended = false;
    const patch = (f: (last: ChatMessage) => ChatMessage) => setMessages((m) =>
      m.at(-1)?.role === 'assistant' ? [...m.slice(0, -1), f(m.at(-1)!)] : [...m, f({ role: 'assistant', content: '' })]);
    const fail = (message: string) => setMessages((m) => m.map((x, i) => (i === m.length - 1 && x.role === 'user' ? { ...x, meta: { error: message } } : x)));
    try {
      await streamPost('/ai/chat', { ...body, chatId: current.current, message: text }, (event, data) => {
        if (at !== turn.current) return;
        if (event === 'start') {
          started = true;
          remember(data.chatId);
          if (stopping.current) void post(`/ai/chats/${encodeURIComponent(data.chatId)}/stop`, {}).catch(() => undefined);
        } else if (event === 'status') setStatus(data.message);
        else if (event === 'text') patch((m) => ({ ...m, content: m.content + data.d }));
        else if (event === 'study') patch((m) => ({ ...m, meta: { report: data.report } }));
        else if (event === 'error') {
          ended = true;
          fail(data.message);
          report.current?.(data.code);
        } else if (event === 'done') ended = true;
      }, ctl.signal);
      if (!ended) throw new Error(lost);
    } catch (e) {
      if (at !== turn.current) return;
      if (started && !(e instanceof ApiError)) {
        // A phone that slept or lost its signal: the server is still writing, so pick the reply up from there.
        try {
          stream.current = null;
          return await load(current.current!, at);
        } catch { /* fall through and offer to ask again */ }
      }
      if (e instanceof ApiError) report.current?.(e.code);
      fail(e instanceof ApiError ? e.message : lost);
      setBusy(false);
    } finally {
      if (at === turn.current) {
        stream.current = null;
        if (ended) setBusy(false);
        setStatus('');
      }
    }
  }

  function stop() {
    stopping.current = true;
    setStatus('Stopping…');
    if (current.current) void post(`/ai/chats/${encodeURIComponent(current.current)}/stop`, {}).catch((e) => setError((e as Error).message));
  }

  return { messages, chatId, list, status, busy, loading, error, setError, open, resume, fresh, history, remove, send, stop };
}
export type Conversation = ReturnType<typeof useConversation>;

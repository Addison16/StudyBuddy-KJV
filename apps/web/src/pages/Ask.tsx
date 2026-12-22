// Ask: optional AI help. It answers from the KJV, shows its verses, and every reply can be checked in the reader.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router';
import { LoaderCircle, Send, Sparkles } from 'lucide-react';
import { Evidence, StudyControls, useStudyOptions } from '../components/StudyControls';
import { readerPath, type StudyReport } from '@sb/shared';
import { chatApps, type ChatApp } from '../lib/chat-apps';
import { ChatAppQuestion } from '../components/ChatAppQuestion';
import { streamPost } from '../lib/api';
import { manage, usePlan } from '../lib/plan';
import { useSession } from '../lib/session';
import { Prose, Sheet } from '../components/ui';

type AskContext = { providerId?: string; app?: ChatApp['id'] | 'plan' | 'other'; ref?: string; word?: { text: string; strongs?: string }; answerId?: string; mode?: 'chat' | 'explain' | 'word' | 'notes' | 'builder' | 'practice'; prompt?: string };
let state: { open: boolean; ctx: AskContext; key: number } = { open: false, ctx: {}, key: 0 };
const subs = new Set<() => void>();
const set = (s: Partial<typeof state>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};
export function useAsk() {
  const plan = usePlan();
  const s = useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state);
  return { isOpen: s.open, ctx: s.ctx, key: s.key,
    openChat: () => set({ open: true, key: state.key + 1,
      ctx: plan.active ? { app: 'plan' } : { app: 'other', providerId: plan.personal?.id } }),
    open: (ctx: AskContext) => set({ open: true,
      ctx: !ctx.app && plan?.active && ctx.mode !== 'notes' ? { ...ctx, app: 'plan' } : ctx, key: state.key + 1 }),
    close: () => set({ open: false }) };
}

interface Msg { report?: StudyReport; role: 'user' | 'assistant'; text: string; refs?: { text: string; ref: string | null; start?: number; valid: boolean; verse?: string }[]; status?: string; error?: string; busy?: boolean }

export function AskPanel() {
  const ask = useAsk();
  const { me } = useSession();
  const navigate = useNavigate();
  const ai = me?.ai;
  // Shell keys this panel by the opening action. Select the requested account
  // on the very first render, even when the shared provider is listed first.
  const [target, setTarget] = useState(() => {
    if (ask.ctx.app && ask.ctx.app !== 'other') return ask.ctx.app;
    const id = ask.ctx.providerId ?? ai?.providers[0]?.id;
    return id ? `provider-${id}` : chatApps[0].id;
  });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState(() => ask.ctx.prompt ?? (ask.ctx.word
    ? `What does "${ask.ctx.word.text}" mean here?`
    : ask.ctx.mode === 'explain' && ask.ctx.ref ? `Help me understand ${ask.ctx.ref}.` : ''));
  const [chatId, setChatId] = useState<string>();
  const plan = usePlan();
  const study = useStudyOptions();
  const provider = ai?.providers.find((p) => `provider-${p.id}` === target);
  const external = chatApps.find((c) => c.id === target);
  const pending = msgs.some((m) => m.busy);
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => abort.current?.abort(), [ask.isOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [msgs]);

  async function send() {
    const text = input.trim();
    if (!text || !provider || pending) return;
    setInput('');
    study.sent();
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setMsgs((m) => [...m, { role: 'user', text }, { role: 'assistant', text: '', busy: true }]);
    const update = (f: (m: Msg) => Msg) => setMsgs((list) => list.map((m, i) => (i === list.length - 1 ? f(m) : m)));
    try {
      await streamPost(
        '/ai/chat',
        { chatId, study: study.payload, providerId: provider.id, message: text, mode: ask.ctx.mode ?? (ask.ctx.word ? 'word' : 'chat'), context: { ref: ask.ctx.ref, word: ask.ctx.word, answerId: ask.ctx.answerId } },
        (event, data) => {
          if (event === 'start') setChatId(data.chatId);
          else if (event === 'text') update((m) => ({ ...m, text: m.text + data.d, status: undefined }));
          else if (event === 'status') update((m) => ({ ...m, status: data.message }));
          else if (event === 'study') update((m) => ({ ...m, report: data.report }));
          else if (event === 'refs') update((m) => ({ ...m, refs: data.refs }));
          else if (event === 'error') update((m) => ({ ...m, error: data.message, busy: false }));
          else if (event === 'done') update((m) => ({ ...m, busy: false, status: undefined }));
        },
        ctl.signal,
      );
      update((m) => ({ ...m, busy: false }));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') update((m) => ({ ...m, busy: false, error: (e as Error).message }));
    }
  }

  return (
    <Sheet open={ask.isOpen && ask.ctx.app !== 'plan'} onClose={ask.close} title={<span className="row"><Sparkles size={18} aria-hidden /> Ask</span>} label="Ask" wide>
      {!ai || ai.mode === 'off' ? <p className="quiet">AI help is switched off on this server.</p> : <>
        <div className="row between mb">
          <Link className="btn small" to={manage} onClick={ask.close}>
            {plan.active || plan.personal ? 'Manage AI connections' : 'Sign in to AI'}
          </Link>
        </div>
        <label className="field mb">
          <span>Where do you want the reply?</span>
          <select className="select" value={target} disabled={pending} onChange={(e) => {
            if (e.target.value === 'plan') return ask.open({ ...ask.ctx, prompt: input, app: 'plan' });
            study.clear();
            setTarget(e.target.value);
            // Never send one service the previous service's chat history.
            setChatId(undefined);
            setMsgs([]);
          }}>
            {!provider && !external && target !== 'plan' && <option value={target} disabled>Connection removed. Choose another.</option>}
            <option value="plan">ChatGPT · {plan.active ? "My plan" : "Connect my plan"}</option>
            {!!ai.providers.length && <optgroup label="In the reader">
              {ai.providers.map((p) => <option key={p.id} value={`provider-${p.id}`}>{p.label} · {p.shared ? 'Shared' : 'Personal'}{p.keyLast4 ? ` · ${p.keyLast4}` : ''}</option>)}
            </optgroup>}
            <optgroup label="Copy to your own chat">
              {chatApps.map((app) => <option key={app.id} value={app.id}>{app.label} · Open separately</option>)}
            </optgroup>
          </select>
        </label>
        {external && <ChatAppQuestion key={ask.key} app={external} question={input} change={setInput} passage={ask.ctx.ref}
          read={(verse) => { ask.close(); navigate(readerPath(verse)); }} />}
        {provider && (
        <>
          <StudyControls key={target} options={study} busy={pending} passage={ask.ctx.ref} provider={provider.label} question={input} />
          {ask.ctx.ref && <p className="tiny quiet">Reading {ask.ctx.ref}. The passage goes with your question.</p>}
          <div className="chat" aria-live="polite">
            {msgs.length === 0 && (
              <p className="quiet small">
                Ask about the passage, a word, or a question of faith. Answers quote the KJV and show their verses so you can check them, as the Bereans did in Acts 17:11.
              </p>
            )}
            {msgs.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="msg me">{m.text}</div>
              ) : (
                <div key={i} className="msg ai">
                  {m.text && <Prose text={m.text} onRef={(p) => { ask.close(); navigate(readerPath(p.start)); }} />}
                  {m.busy && (
                    <div className="status">
                      <LoaderCircle size={14} className="ring-spin" aria-hidden /> {m.status ?? 'Thinking'}
                    </div>
                  )}
                  {m.error && <div className="error-box">{m.error}</div>}
                  <Evidence report={m.report} read={id => { ask.close(); navigate(readerPath(id)); }} />
                  {!!m.refs?.length && (
                    <div className="chips" aria-label="Verses in this reply">
                      {m.refs.map((r) =>
                        r.valid && r.start ? (
                          <button key={r.text} className="chip" onClick={() => { ask.close(); navigate(readerPath(r.start!)); }} title={r.verse}>
                            {r.ref}
                          </button>
                        ) : (
                          <span key={r.text} className="chip" title="This reference is not in the KJV. Check it before relying on it.">
                            {r.text} (not found)
                          </span>
                        ),
                      )}
                    </div>
                  )}
                </div>
              ),
            )}
            <div ref={endRef} />
          </div>
          <form
            className="row mt ask-composer"
            style={{ position: 'sticky', bottom: 0, background: 'var(--raised)', paddingTop: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <textarea className="textarea grow" style={{ minHeight: 48 }} rows={2} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question" aria-label="Your question"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            <button className="btn primary" type="submit" aria-label="Send" disabled={!input.trim() || pending}>
              <Send />
            </button>
          </form>
          {provider.shared && <p className="tiny quiet">Shared key · {ai.usedToday} of {ai.dailyLimit} questions used today.</p>}
        </>
        )}
      </>}
    </Sheet>
  );
}

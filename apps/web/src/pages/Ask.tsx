// Ask: optional AI help. It answers from the KJV, shows its verses, and every reply can be checked in the reader.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router';
import { History, Plus, Send, Sparkles, Square, X } from 'lucide-react';
import { StudyControls, useStudyOptions } from '../components/StudyControls';
import { ChatHistory, ChatMessages, ChatSight, useChatSight } from '../components/ChatView';
import { readerPath } from '@sb/shared';
import { chatApps, type ChatApp } from '../lib/chat-apps';
import { ChatAppQuestion } from '../components/ChatAppQuestion';
import { useConversation } from '../lib/conversation';
import { manage, usePlan } from '../lib/plan';
import { useSession, type AiProvider } from '../lib/session';
import { Sheet } from '../components/ui';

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
    openChat: () => {
      const ctx: AskContext = plan.active ? { app: 'plan' } : { app: 'other', providerId: plan.personal?.id };
      // The same panel, still holding its chat and draft, just comes back.
      if (state.key && ctx.app === state.ctx.app && ctx.providerId === state.ctx.providerId) set({ open: true });
      else set({ open: true, key: state.key + 1, ctx });
    },
    /** Back to the panel exactly as it was left. */
    reopen: () => set({ open: true }),
    open: (ctx: AskContext) => set({ open: true,
      ctx: !ctx.app && plan?.active && ctx.mode !== 'notes' ? { ...ctx, app: 'plan' } : ctx, key: state.key + 1 }),
    close: () => set({ open: false }) };
}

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
  const [input, setInput] = useState(() => ask.ctx.prompt ?? (ask.ctx.word
    ? `What does "${ask.ctx.word.text}" mean here?`
    : ask.ctx.mode === 'explain' && ask.ctx.ref ? `Help me understand ${ask.ctx.ref}.` : ''));
  const [pending, setPending] = useState(false);
  // The passage, word or answer this chat was opened on. "New chat" and reopening another one leave it behind.
  const [about, setAbout] = useState<About>({ ref: ask.ctx.ref, word: ask.ctx.word, answerId: ask.ctx.answerId, mode: ask.ctx.mode });
  // Connections that have started their chat on it. The sheet drops its contents when it closes, so this lives here.
  const begun = useRef(new Set<string>());
  const plan = usePlan();
  const provider = ai?.providers.find((p) => `provider-${p.id}` === target);
  const external = chatApps.find((c) => c.id === target);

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
            // A resumed chat belongs to its connection. Carry only an explicit request to a new provider.
            setAbout({ ref: ask.ctx.ref, word: ask.ctx.word, answerId: ask.ctx.answerId, mode: ask.ctx.mode });
            setTarget(e.target.value);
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
        {/* Each connection keeps its own chats, so one service never gets another's history. */}
        {provider && ask.ctx.app !== 'plan' && <ProviderChat key={provider.id} provider={provider} input={input} setInput={setInput} setPending={setPending}
          about={about} setAbout={setAbout} begun={begun.current} />}
        {provider?.shared && <p className="tiny quiet">Shared key · {ai.usedToday} of {ai.dailyLimit} questions used today.</p>}
      </>}
    </Sheet>
  );
}

type About = Pick<AskContext, 'ref' | 'word' | 'answerId' | 'mode'>;

function ProviderChat({ provider, input, setInput, setPending, about, setAbout, begun }: {
  provider: AiProvider; input: string; setInput: (v: string) => void; setPending: (v: boolean) => void;
  about: About; setAbout: (v: About) => void; begun: Set<string>;
}) {
  const ask = useAsk();
  const { me } = useSession();
  const study = useStudyOptions();
  const sight = useChatSight();
  const chat = useConversation(me!.user.id, { provider: provider.id }, setAbout);
  const end = useRef<HTMLDivElement>(null);
  const { resume, fresh } = chat;

  useEffect(() => {
    // Asking about a verse, word or answer starts its own chat, once. Anything else goes on with the last one.
    if (!begun.has(provider.id) && (about.ref || about.word || about.answerId)) fresh();
    else void resume();
    begun.add(provider.id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setPending(chat.busy);
    return () => setPending(false);
  }, [chat.busy, setPending]);
  useEffect(() => {
    if (chat.messages.length) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [chat.messages, chat.busy, ask.isOpen]);

  function send(question: string) {
    const text = question.trim();
    if (!text || chat.busy || chat.loading) return;
    if (text === input.trim()) setInput('');
    const { mode, ...context } = about;
    void chat.send(text, {
      study: study.payload, providerId: provider.id, mode: mode ?? (about.word ? 'word' : 'chat'), context: { ...context, ...sight.context },
    });
    study.sent();
  }
  const leave = (ref?: string) => { study.clear(); setAbout({ ref }); };

  return <div className="ask-chat">
    <div className="row between">
      <strong className="small">{provider.label}</strong>
      <span className="row">
        <button className="icon-btn" type="button" disabled={chat.loading} aria-label="Chat history" aria-pressed={!!chat.list} onClick={() => void chat.history()}><History /></button>
        <button className="icon-btn" type="button" disabled={chat.busy || chat.loading} aria-label="New chat" onClick={() => { chat.fresh(); leave(); }}><Plus /></button>
      </span>
    </div>
    {chat.error && <div role="alert" className="error-box small">{chat.error}</div>}
    {chat.list ? <ChatHistory chat={chat} list={chat.list} open={item => {
      study.clear();
      void chat.open(item.id);
    }} /> : <>
      <StudyControls options={study} busy={chat.busy} passage={about.ref} provider={provider.label} question={input} />
      <div className="chat" aria-live="polite">
        {!chat.messages.length && !chat.busy && <p className="quiet small">
          {chat.loading ? 'Opening your last chat…' : 'Ask about the passage, a word, or a question of faith. Answers link to their verses so you can check them, as the Bereans did in Acts 17:11. Every chat is saved here.'}
        </p>}
        <ChatMessages chat={chat} about={about.ref} retry={send} />
        <div ref={end} />
      </div>
      <form className="ask-composer stack" style={{ position: 'sticky', bottom: 0, background: 'var(--raised)', paddingTop: 8 }}
        onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <div className="row wrap">
          {about.ref && <button className="chip" type="button" disabled={chat.busy} aria-label={`Remove ${about.ref}`} onClick={() => leave()}>{about.ref} <X size={14} aria-hidden /></button>}
          <ChatSight service={provider.label} busy={chat.busy} />
        </div>
        <div className="row">
          <textarea className="textarea grow" style={{ minHeight: 48 }} rows={2} maxLength={8000} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question" aria-label="Your question"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }} />
          {chat.busy
            ? <button className="btn" type="button" aria-label="Stop reply" onClick={chat.stop}><Square size={16} /></button>
            : <button className="btn primary" type="submit" aria-label="Send" disabled={!input.trim() || chat.loading}><Send /></button>}
        </div>
      </form>
    </>}
  </div>;
}

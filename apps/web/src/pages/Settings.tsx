import { PrivateNotes } from '../components/PrivateNotes';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Download, FileText, Trash2, Smartphone, LogOut, Play } from 'lucide-react';
import { AI_PROVIDER_KINDS, type AiProviderKind } from '@sb/shared';
import { api, del, fmtBytes, fmtDate, get, patch, post, put } from '../lib/api';
import { downloadPack, refreshPackStates, removePack, usePackState, type PackInfo } from '../lib/library';
import { downloadNotesSource, refreshNotesState, removeNotesSource, useNotesDownloads } from '../lib/notes';
import { setPrefs, usePrefs } from '../lib/prefs';
import { keptBytes, removeKeptAudio, useKeepState } from '../lib/audio';
import { betterVoiceTip, chooseVoice, currentVoice, isNatural, preview, stopSpeech, useChosenVoice, useVoices, voiceScore } from '../lib/speech';
import { newPasswordProblem, type NotesSource } from '@sb/shared';
import { useSession, useMe, type AiProvider } from '../lib/session';
import { ErrorBox, Seg, Tabs, toast, useTitle } from '../components/ui';
import { useGame } from '../components/Game';
import { NewPasswordFields } from '../components/PasswordFields';
import { clearHistory, setGamePrefs, type GameMode } from '../lib/game';

type Tab = 'reading' | 'levels' | 'offline' | 'ai' | 'account';

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="setting">
      <div className="grow"><div className="label">{label}</div>{hint && <div className="hint">{hint}</div>}</div>
      {children}
    </div>
  );
}

/** The device's own voice: which one reads, a sample to try it, and how fast it reads. */
function DeviceVoice({ rate }: { rate: number }) {
  const voices = useVoices();
  const chosen = useChosenVoice();
  const best = voices.find((v) => voiceScore(v) > -40) ?? voices[0];
  const now = currentVoice();
  const tip = isNatural(now) ? null : betterVoiceTip();
  useEffect(() => () => stopSpeech(), []);
  if (!('speechSynthesis' in window)) return null;
  return (
    <>
      <Row label="Device voice" hint={voices.length ? "Natural voices are listed first. Each phone or computer keeps its own choice, because each has its own voices." : 'This browser has no voices for reading aloud yet. Some load a moment after the page opens.'}>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <select className="select" style={{ maxWidth: 260 }} value={chosen && voices.some((v) => v.voiceURI === chosen) ? chosen : ''} onChange={(e) => chooseVoice(e.target.value)} aria-label="Device voice" disabled={!voices.length}>
            <option value="">Best on this device{best ? ` (${voiceLabel(best)})` : ''}</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>{voiceLabel(v)}{isNatural(v) ? ' · natural' : ''}</option>
            ))}
          </select>
          <button className="btn small" onClick={() => preview(chosen, rate)} disabled={!voices.length} aria-label="Try it: hear this voice"><Play aria-hidden /> Try it</button>
        </div>
      </Row>
      {tip && <p className="small quiet voice-tip">For a more natural voice: {tip}</p>}
      <Row label="Reading speed" hint="For the device's voice. Recordings have their own speed button.">
        <Seg label="Reading speed" value={rate} onChange={(speechRate) => setPrefs({ speechRate })} items={[{ id: 0.85, label: 'Slower' }, { id: 0.95, label: 'Normal' }, { id: 1.1, label: 'Faster' }]} />
      </Row>
    </>
  );
}

/** "Microsoft Aria Online (Natural) - English (United States)" is shown as "Aria (Natural), English (United States)". */
function voiceLabel(v: SpeechSynthesisVoice) {
  return v.name.replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s+Online\b/i, '').replace(/\s+-\s+/, ', ');
}

export function Settings() {
  useTitle('Settings');
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'reading';
  const me = useMe();
  useEffect(() => {
    const r = params.get('openrouter');
    if (r) toast(r === 'ok' ? 'OpenRouter is connected.' : 'OpenRouter sign-in did not finish. Please try again.');
  }, [params]);
  return (
    <div className="page">
      <div className="page-head"><h1>Settings</h1></div>
      <Tabs<Tab> label="Settings" value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} items={[
        { id: 'reading', label: 'Reading' }, { id: 'levels', label: 'Levels' }, { id: 'offline', label: 'Offline' },
        ...(me.ai.canAddOwn || me.ai.enabled ? [{ id: 'ai' as Tab, label: 'AI help' }] : []),
        { id: 'account', label: 'Account' },
      ]} />
      {tab === 'reading' && <Reading />}
      {tab === 'levels' && <Levels />}
      {tab === 'offline' && <Offline />}
      {tab === 'ai' && <AiSettings />}
      {tab === 'account' && <Account />}
    </div>
  );
}

function Reading() {
  const p = usePrefs();
  return (
    <div>
      <Row label="Theme"><Seg label="Theme" value={p.theme} onChange={(theme) => setPrefs({ theme })} items={[{ id: 'parchment', label: 'Parchment' }, { id: 'sepia', label: 'Sepia' }, { id: 'night', label: 'Night' }]} /></Row>
      <Row label="Text size" hint={`${p.textSize} px`}>
        <div className="row">
          <button className="btn small" aria-label="A− (smaller text)" onClick={() => setPrefs({ textSize: Math.max(14, p.textSize - 1) })}>A−</button>
          <input type="range" min={14} max={32} value={p.textSize} onChange={(e) => setPrefs({ textSize: Number(e.target.value) })} aria-label="Text size" style={{ accentColor: 'var(--accent)' }} />
          <button className="btn small" aria-label="A+ (larger text)" onClick={() => setPrefs({ textSize: Math.min(32, p.textSize + 1) })}>A+</button>
        </div>
      </Row>
      <Row label="Typeface" hint="Atkinson Hyperlegible is drawn for low vision, with wider spacing.">
        <Seg label="Typeface" value={p.font} onChange={(font) => setPrefs({ font })} items={[{ id: 'literata', label: 'Literata' }, { id: 'atkinson', label: 'Easier reading' }, { id: 'garamond', label: 'Classic' }]} />
      </Row>
      <Row label="Layout"><Seg label="Layout" value={p.layout} onChange={(layout) => setPrefs({ layout })} items={[{ id: 'paragraph', label: 'Paragraphs' }, { id: 'verse', label: 'Verse by verse' }]} /></Row>
      <Row label="Words of Christ in red"><input type="checkbox" className="switch" checked={p.redLetters} onChange={(e) => setPrefs({ redLetters: e.target.checked })} aria-label="Words of Christ in red" /></Row>
      <Row label="Read aloud with" hint="A person's voice plays recordings LibriVox volunteers made of the KJV, given to the public domain. Each book can be kept for offline listening from the player. The device's voice works offline with nothing to download, and reads the Apocrypha, which has no recordings.">
        <Seg label="Read aloud with" value={p.voice} onChange={(voice) => setPrefs({ voice })} items={[{ id: 'human', label: "A person's voice" }, { id: 'device', label: "The device's voice" }]} />
      </Row>
      <DeviceVoice rate={p.speechRate} />
      <Row label="Study tools" hint="Simple: highlights, notes, bookmarks and the word helper. Full adds tappable Hebrew and Greek words and the study panel beside the text on a wide screen.">
        <Seg label="Study tools" value={p.tools} onChange={(tools) => setPrefs({ tools })} items={[{ id: 'simple', label: 'Simple' }, { id: 'full', label: 'Full' }]} />
      </Row>
      <Row label="Reader tools" hint="The Bible and notes picker, read aloud, Reference, Related and the other study tools stay at the top of the chapter as you read. They can tuck away while you read and come back when you scroll up or tap the tab that stays.">
        <Seg label="Reader tools" value={p.readerBar} onChange={(readerBar) => setPrefs({ readerBar })} items={[{ id: 'auto', label: 'Hide while I read' }, { id: 'pinned', label: 'Always show' }]} />
      </Row>
      <Row label="Hints" hint="One short tip the first time a tool appears.">
        <input type="checkbox" className="switch" checked={p.hints} onChange={(e) => setPrefs({ hints: e.target.checked, ...(e.target.checked ? { seenHints: [] } : {}) })} aria-label="Hints" />
      </Row>
      <div className="card mt">
        <p className="scripture" style={{ margin: 0 }}>
          <sup className="vnum">1</sup>The <span className="nd">Lord</span> is my shepherd; I shall not want. <sup className="vnum">2</sup>He maketh me to lie down in green pastures: he leadeth me beside the still waters.
        </p>
        <p className="tiny quiet" style={{ margin: '8px 0 0' }}>Psalm 23:1-2, as it will look.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- levels and achievements

function Levels() {
  const game = useGame();
  const me = useMe();
  const [typed, setTyped] = useState('');
  const [clearing, setClearing] = useState(false);
  const [askOff, setAskOff] = useState(false);
  if (!game) return null;
  const p = game.prefs;
  const inGroup = !!(p.joined && me.server.together);
  return (
    <div>
      {!game.serverOn && <div className="note-box mb">Levels and achievements are turned off on this server. Your reading still marks chapters read and ticks plan days.</div>}
      <Row label="Levels and achievements" hint="On shows everything. Quiet keeps your tree and the Progress tab, with no cards and no line after a chapter. Off hides points, levels, the tree and seals. Chapters are still marked read either way.">
        <Seg<GameMode> label="Levels and achievements" value={p.mode}
          onChange={(mode) => {
            if (mode === 'off' && inGroup) return setAskOff(true);
            setAskOff(false);
            void setGamePrefs({ mode, asked: true });
          }}
          items={[{ id: 'on', label: 'On' }, { id: 'quiet', label: 'Quiet' }, { id: 'off', label: 'Off' }]} />
      </Row>
      {askOff && (
        <div className="note-box stack tight" role="alertdialog" aria-label="Turn levels and achievements off">
          <p className="small" style={{ margin: 0 }}>Turning this off also takes you off the group page. What you added stays in the bar without your name.</p>
          <div className="row">
            <button className="btn small primary" onClick={() => { setAskOff(false); void setGamePrefs({ mode: 'off', asked: true }); }}>Turn off</button>
            <button className="btn small ghost" onClick={() => setAskOff(false)}>Cancel</button>
          </div>
        </div>
      )}
      <Row label="Daily goal" hint="Chapters a day. Meeting it adds 10 points, once a day.">
        <Seg<number> label="Daily goal" value={p.goal} onChange={(goal) => void setGamePrefs({ goal })}
          items={[{ id: 0, label: 'None' }, { id: 1, label: '1' }, { id: 2, label: '2' }, { id: 3, label: '3' }, { id: 4, label: '4' }]} />
      </Row>
      {me.server.together && game.serverOn && (
        <Row label="Group page" hint={p.joined ? 'You have joined. Others who joined see your name, level, stage and chapters this week.' : 'Read together toward a shared goal. Nobody sees anything of yours unless you join.'}>
          <Link className="btn small" to="/group">{p.joined ? 'Open' : 'See the group page'}</Link>
        </Row>
      )}
      <div className="card mt">
        <h3>Clear my reading history</h3>
        <p className="small quiet">This removes your reading log, points, level and seals on every device. Your notes, highlights, plans and memory verses stay. It cannot be undone.</p>
        {clearing ? (
          <div className="stack tight">
            <label className="small" htmlFor="clear-typed">Type <b>clear</b> to confirm.</label>
            <input id="clear-typed" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            <div className="row">
              <button className="btn danger" disabled={typed.trim().toLowerCase() !== 'clear'} onClick={async () => {
                await clearHistory();
                setClearing(false);
                setTyped('');
                toast('Your reading history is cleared.');
              }}><Trash2 /> Clear my reading history</button>
              <button className="btn ghost" onClick={() => { setClearing(false); setTyped(''); }}>Cancel</button>
            </div>
          </div>
        ) : (
          <button className="btn ghost danger" onClick={() => setClearing(true)}>Clear my reading history…</button>
        )}
      </div>
      <p className="tiny quiet mt">Your reading log is kept with the rest of your study on your own server. No one else sees it, the admin included, unless you join the group page.</p>
    </div>
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function Offline() {
  const state = usePackState();
  const [packs, setPacks] = useState<PackInfo[]>([]);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<{ usage?: number; quota?: number }>({});
  useEffect(() => {
    void refreshPackStates().then(setPacks).catch(() => undefined);
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then(setUsage);
  }, []);
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  return (
    <div className="stack">
      {!window.isSecureContext && (
        <div className="error-box">This server is not using HTTPS, so the browser will not keep the app for offline use or let you add it to your Home Screen. Ask your admin to put it behind HTTPS. The admin guide shows how.</div>
      )}
      {!standalone && (
        <div className="note-box row" style={{ alignItems: 'flex-start' }}>
          <Smartphone size={20} aria-hidden style={{ flex: 'none' }} />
          <div>
            <strong>Add to Home Screen.</strong>{' '}
            {isIos() ? 'In Safari, tap the Share button, then Add to Home Screen.' : 'In your browser menu, choose Install app or Add to Home Screen.'} The app then opens like any other, even offline.
          </div>
        </div>
      )}
      <p className="quiet small">These downloads let the app work with no connection. The Bible and the studies download by themselves the first time you open them.</p>
      {packs.map((p) => {
        const s = state[p.id];
        const pct = s?.progress ? Math.round((s.progress.loaded / s.progress.total) * 100) : 0;
        return (
          <div key={p.id} className="card">
            <div className="row between wrap">
              <div className="grow">
                <h3>{p.name}</h3>
                <p className="small quiet" style={{ margin: 0 }}>{p.description} {fmtBytes(p.bytes)} download.</p>
              </div>
              {s?.status === 'ready' ? (
                <div className="row">
                  <span className="badge reviewed">On this device{s.stale ? ', update ready' : ''}</span>
                  {s.stale && <button className="btn small" onClick={() => void downloadPack(p.id)}>Update</button>}
                  {!p.required && <button className="icon-btn" aria-label={`Remove ${p.name}`} onClick={() => void removePack(p.id)}><Trash2 /></button>}
                </div>
              ) : s?.status === 'downloading' ? (
                <span className="small quiet">{pct}%</span>
              ) : (
                <button className="btn small primary" onClick={() => void downloadPack(p.id)}><Download /> Download</button>
              )}
            </div>
            {s?.status === 'downloading' && (
              <>
                <div className="progress mt" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${p.name} download`}><i style={{ width: `${pct}%` }} /></div>
                <p className="tiny quiet">{fmtBytes(s.progress!.loaded)} of {fmtBytes(s.progress!.total)}</p>
              </>
            )}
            {s?.status === 'error' && <p className="small" style={{ color: '#b42318' }}>{s.error}</p>}
            <p className="tiny quiet" style={{ margin: '8px 0 0' }}>{p.credit}. {p.license}.</p>
          </div>
        );
      })}
      <NotesDownloads />
      <KeptRecordings />
      <p className="tiny quiet">
        {usage.usage !== undefined && `This app uses ${fmtBytes(usage.usage)} on this device. `}
        {persisted === true ? 'The browser will keep it even when space runs low.' : persisted === false ? 'The browser may clear it if space runs low; your notes are safe on the server.' : ''}
      </p>
    </div>
  );
}

/** Reference notes: each book is kept once it is read; here a whole source can be kept for offline use. */
function NotesDownloads() {
  const state = useNotesDownloads();
  const p = usePrefs();
  const shown = p.shownNoteSets ?? [];
  const setShown = (id: string, on: boolean) => setPrefs({
    shownNoteSets: on ? [...shown.filter((x) => x !== id), id] : shown.filter((x) => x !== id),
    ...(!on && p.notesSource === id ? { notesSource: 'kjv1611' } : {}),
  });
  const [list, setList] = useState<NotesSource[]>([]);
  useEffect(() => {
    void refreshNotesState().then((l) => setList(l.filter((n) => n.kind !== 'books'))).catch(() => undefined);
  }, []);
  return (
    <>
      <h3 className="mt">Reference notes</h3>
      <PrivateNotes />
      <p className="quiet small">Each book's notes are kept on this device once you open them. Download a whole set to read it anywhere, with no connection.</p>
      {list.map((n) => {
        const s = state[n.id];
        const pct = s?.status === 'downloading' && s.total ? Math.round(((s.loaded ?? 0) / s.total) * 100) : 0;
        return (
          <div key={n.id} className="card">
            <div className="row between wrap">
              <div className="grow">
                <h3>{n.name}</h3>
                <p className="small quiet" style={{ margin: 0 }}>{n.description}{n.coverage ? ` Covers ${n.coverage.replace(/ only$/, '')} only.` : ''} {fmtBytes(n.bytes)} download.</p>
                {n.caution && <p className="tiny source-caution-line" style={{ margin: '4px 0 0' }}><span aria-hidden>! </span>{n.caution}</p>}
                {n.optIn && (
                  <label className="row mt opt-in-row">
                    <input type="checkbox" className="switch" checked={shown.includes(n.id)} onChange={(e) => setShown(n.id, e.target.checked)} />
                    <span className="small">Show in the notes picker. <span className="quiet">Hidden until you turn it on, because it sometimes questions the King James Bible.</span></span>
                  </label>
                )}
              </div>
              {s?.status === 'ready' ? (
                <div className="row">
                  <span className="badge reviewed">On this device</span>
                  <button className="icon-btn" aria-label={`Remove ${n.name}`} onClick={() => void removeNotesSource(n.id)}><Trash2 /></button>
                </div>
              ) : s?.status === 'downloading' ? (
                <span className="small quiet">{pct}%</span>
              ) : (
                <div className="row">
                  {s?.status === 'partial' && <span className="small quiet">{s.books} of 66 books</span>}
                  <button className="btn small primary" onClick={() => void downloadNotesSource(n.id)}><Download /> Download</button>
                </div>
              )}
            </div>
            {s?.status === 'downloading' && (
              <>
                <div className="progress mt" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${n.name} download`}><i style={{ width: `${pct}%` }} /></div>
                <p className="tiny quiet">{fmtBytes(s.loaded ?? 0)} of {fmtBytes(s.total ?? n.bytes)}</p>
              </>
            )}
            {s?.status === 'error' && <p className="small" style={{ color: '#b42318' }}>{s.error}</p>}
            <p className="tiny quiet" style={{ margin: '8px 0 0' }}>By {n.author}. {n.credit} {n.license}{/[.)]$/.test(n.license) ? '' : '.'} Copy from <a className="outlink" href={n.origin.url} target="_blank" rel="noopener noreferrer">{n.origin.name}</a>.</p>
          </div>
        );
      })}
    </>
  );
}

function AiSettings() {
  const me = useMe();
  const { refresh } = useSession();
  const [own, setOwn] = useState<AiProvider[]>([]);
  const [kind, setKind] = useState<AiProviderKind>('anthropic');
  const [key, setKey] = useState('');
  const [base, setBase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const load = () => get<{ own: AiProvider[] }>('/ai/providers').then((r) => setOwn(r.own), () => undefined);
  useEffect(() => void load(), []);
  const k = AI_PROVIDER_KINDS[kind];
  async function add() {
    setBusy(true);
    setError(undefined);
    try {
      await post('/ai/providers', { scope: 'user', kind, apiKey: key || undefined, baseUrl: base || undefined });
      setKey('');
      setBase('');
      await load();
      await refresh();
      toast('Connected. The Ask button is ready.');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <p className="quiet small">
        AI help explains passages, words and questions. It always shows the verses it uses so you can check them.
        {me.ai.mode === 'shared' && ` This server shares one connection with everyone, up to ${me.ai.dailyLimit} questions a day each. You can add your own below for no limit.`}
      </p>
      {own.length > 0 && (
        <div>
          <h2 className="mb">Your connections</h2>
          {own.map((p) => <ProviderRow key={p.id} p={p} onChange={() => { void load(); void refresh(); }} />)}
        </div>
      )}
      <div className="card stack">
        <h2>Connect an AI service</h2>
        <a className="btn primary" href="/api/v1/ai/openrouter/start?scope=user">Sign in with OpenRouter</a>
        <p className="tiny quiet" style={{ margin: 0 }}>{AI_PROVIDER_KINDS.openrouter.note}</p>
        <hr style={{ margin: '8px 0' }} />
        <label className="field">
          <span>Or use a key from</span>
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value as AiProviderKind)}>
            {Object.entries(AI_PROVIDER_KINDS).filter(([id]) => id !== 'openrouter').map(([id, v]) => <option key={id} value={id}>{v.label}</option>)}
          </select>
          <small>{k.note}</small>
        </label>
        {k.needsKey && <label className="field"><span>API key</span><input className="input" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /><small>Kept encrypted on your server. Only the last four characters are ever shown.</small></label>}
        {(!k.needsKey || !k.baseUrl) && <label className="field"><span>Address</span><input className="input" placeholder={k.baseUrl || 'https://'} value={base} onChange={(e) => setBase(e.target.value)} /></label>}
        <ErrorBox error={error} />
        <button className="btn" onClick={() => void add()} disabled={busy || (k.needsKey && !key)}>{busy ? 'Checking the key…' : 'Connect'}</button>
      </div>
    </div>
  );
}

export function ProviderRow({ p, onChange }: { p: AiProvider; onChange: () => void }) {
  const [models, setModels] = useState<{ id: string; name?: string }[] | null>(null);
  const [error, setError] = useState<string>();
  async function loadModels() {
    try {
      const r = await get<{ models: { id: string; name?: string }[] }>(`/ai/models?provider=${p.id}`);
      setModels(r.models);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="card mb">
      <div className="row between wrap">
        <div className="grow">
          <strong>{p.label}</strong>
          <div className="small quiet">{p.keyLast4 ? `Key ending ${p.keyLast4}` : p.baseUrl}{p.defaultModel ? ` · ${p.defaultModel}` : ''}</div>
        </div>
        <button className="btn small ghost" onClick={() => void loadModels()}>Change model</button>
        <button className="icon-btn" aria-label={`Remove ${p.label}`} onClick={async () => { await del(`/ai/providers/${p.id}`); onChange(); }}><Trash2 /></button>
      </div>
      {error && <p className="small" style={{ color: '#b42318' }}>{error}</p>}
      {models && (
        <select className="select mt" value={p.defaultModel ?? ''} onChange={async (e) => { await patch(`/ai/providers/${p.id}`, { model: e.target.value }); setModels(null); onChange(); }} aria-label="Model">
          <option value="" disabled>Choose a model</option>
          {models.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.id}</option>)}
        </select>
      )}
    </div>
  );
}

interface MeInfo { devices: { id: string; createdAt: number; lastSeenAt: number; userAgent: string | null; current: boolean }[]; storage: { used: number; limitMb: number } }

function deviceName(ua: string | null) {
  if (!ua) return 'Unknown device';
  const os = /iphone|ipad/i.test(ua) ? 'iPhone or iPad' : /android/i.test(ua) ? 'Android' : /mac os/i.test(ua) ? 'Mac' : /windows/i.test(ua) ? 'Windows' : /linux/i.test(ua) ? 'Linux' : 'Device';
  const br = /edg\//i.test(ua) ? 'Edge' : /chrome\//i.test(ua) ? 'Chrome' : /firefox\//i.test(ua) ? 'Firefox' : /safari\//i.test(ua) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
}

function Account() {
  const me = useMe();
  const { refresh, signOut } = useSession();
  const [info, setInfo] = useState<MeInfo | null>(null);
  const [name, setName] = useState(me.user.displayName);
  const [email, setEmail] = useState(me.user.email ?? '');
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [error, setError] = useState<unknown>();
  const [delPw, setDelPw] = useState('');
  const load = () => get<MeInfo>('/me').then(setInfo, () => undefined);
  useEffect(() => void load(), []);
  return (
    <div className="stack">
      <section className="card stack">
        <h2>Profile</h2>
        <label className="field"><span>Your name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Email</span><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <p className="tiny quiet" style={{ margin: 0 }}>Username: {me.user.username}</p>
        <button className="btn" onClick={async () => { try { await patch('/me', { displayName: name, email }); await refresh(); toast('Saved.'); } catch (e) { setError(e); } }}>Save profile</button>
      </section>
      {me.server.email && <Reminders hasEmail={!!me.user.email} />}
      <form
        className="card stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const problem = newPasswordProblem(pw.next, pw.again);
          if (problem) return setError(new Error(problem));
          setError(undefined);
          try { await post('/me/password', { current: pw.current, next: pw.next }); setPw({ current: '', next: '', again: '' }); toast('Password changed.'); void load(); } catch (err) { setError(err); }
        }}
      >
        <h2>Password</h2>
        <input type="text" autoComplete="username" value={me.user.username} readOnly hidden />
        <label className="field"><span>Current password</span><input className="input" type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>
        <NewPasswordFields label="New password" hint="At least 8 characters. Other devices are signed out." password={pw.next} again={pw.again} onPassword={(v) => setPw({ ...pw, next: v })} onAgain={(v) => setPw({ ...pw, again: v })} />
        <button className="btn" type="submit" disabled={!pw.current || pw.next.length < 8 || pw.next !== pw.again}>Change password</button>
      </form>
      <ErrorBox error={error} />
      <section className="card">
        <h2 className="mb">Signed-in devices</h2>
        <ul className="list">
          {info?.devices.map((d) => (
            <li key={d.id} className="row" style={{ minHeight: 52 }}>
              <span className="grow"><strong className="small">{deviceName(d.userAgent)}</strong>{d.current && <span className="badge accent" style={{ marginLeft: 8 }}>This device</span>}<br /><span className="tiny quiet">Last used {fmtDate(d.lastSeenAt)}</span></span>
              {!d.current && <button className="btn small ghost" onClick={async () => { await del(`/me/sessions/${d.id}`); void load(); }}><LogOut /> Sign out</button>}
            </li>
          ))}
        </ul>
        {info && <p className="tiny quiet">Your uploads use {fmtBytes(info.storage.used)} of {info.storage.limitMb} MB.</p>}
      </section>
      <section className="card stack">
        <h2>Your data</h2>
        <p className="small quiet" style={{ margin: 0 }}>Download everything you have made on this server: notes, highlights, progress, answers and studies.</p>
        <Link className="btn" to="/export"><FileText /> Export my study</Link>
        <p className="tiny quiet" style={{ margin: 0 }}>Notes, highlights, bookmarks and prayers as a document to read, print or save as a PDF.</p>
        <a className="btn ghost" href="/api/v1/me/export" download><Download /> Download all my data (JSON)</a>
        <hr style={{ margin: '8px 0' }} />
        <h3>Delete my account</h3>
        <p className="small quiet" style={{ margin: 0 }}>This removes your account and everything you made, for good.</p>
        <input className="input" type="password" placeholder="Your password" value={delPw} onChange={(e) => setDelPw(e.target.value)} aria-label="Password to confirm" />
        <button className="btn danger" disabled={!delPw} onClick={async () => {
          if (!confirm('Delete your account and everything in it? This cannot be undone.')) return;
          try { await api('/me', { method: 'DELETE', body: { password: delPw } }); await signOut(); } catch (e) { setError(e); }
        }}><Trash2 /> Delete my account</button>
      </section>
    </div>
  );
}

/** Recordings kept for offline listening, from the player's "Keep for offline". */
/** An email on days you have not read, at an hour you choose. Off until turned on. */
function Reminders({ hasEmail }: { hasEmail: boolean }) {
  const [r, setR] = useState<{ on: boolean; hour: number } | null>(null);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    get<{ on: boolean; hour: number }>('/me/reminders').then(setR, setError);
  }, []);
  async function save(next: { on: boolean; hour: number }) {
    setError(undefined);
    try {
      setR(await put<{ on: boolean; hour: number }>('/me/reminders', { ...next, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' }));
      toast(next.on ? 'Reminders on.' : 'Reminders off.');
    } catch (e) {
      setError(e);
    }
  }
  const label = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' });
  return (
    <section className="card stack">
      <h2>Reading reminders</h2>
      <p className="small quiet" style={{ margin: 0 }}>A short email on days you have not opened your Bible here yet. Nothing is sent on days you read, and every email has a link to stop them.</p>
      {!hasEmail && <p className="small" style={{ margin: 0 }}>Add your email address above first.</p>}
      {r && (
        <>
          <label className="check">
            <input type="checkbox" className="switch" checked={r.on} disabled={!hasEmail && !r.on} onChange={(e) => void save({ ...r, on: e.target.checked })} />
            <span>Email me a reminder</span>
          </label>
          <label className="field">
            <span>After</span>
            <select className="input" value={r.hour} disabled={!r.on} onChange={(e) => void save({ ...r, hour: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{label(h)}</option>)}
            </select>
          </label>
        </>
      )}
      <ErrorBox error={error} />
    </section>
  );
}

function KeptRecordings() {
  const { kept } = useKeepState();
  const [bytes, setBytes] = useState<number | null>(null);
  useEffect(() => {
    void keptBytes().then(setBytes);
  }, [kept]);
  if (!kept?.size) return null;
  return (
    <div className="card">
      <div className="row between wrap">
        <div className="grow">
          <h3>Recordings kept for listening</h3>
          <p className="small quiet" style={{ margin: 0 }}>{kept.size} {kept.size === 1 ? 'file' : 'files'}{bytes ? `, ${fmtBytes(bytes)}` : ''}. Keep more from the player while you listen.</p>
        </div>
        <button className="icon-btn" aria-label="Remove kept recordings" onClick={() => void removeKeptAudio()}><Trash2 /></button>
      </div>
      <p className="tiny quiet" style={{ margin: '8px 0 0' }}>LibriVox recordings of the King James Version. Public domain.</p>
    </div>
  );
}

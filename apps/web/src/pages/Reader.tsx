// The reader: Scripture first. Tapping a verse opens a slim bar of highlighters and markers beside it;
// a note opens over the text with its verse pinned on top.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpenText, ChevronDown, ChevronLeft, ChevronRight, Languages, PanelRight, Pause, Volume2, AlignLeft, List } from 'lucide-react';
import {
  BOOKS, BOOK_BY_ID, FLAG_ADD, FLAG_ND, FLAG_WJ, bookByNumber, formatPassage, readerPath, vid, vVerse, verseText,
  type Book, type Chapter, type Token,
} from '@sb/shared';
import { fmtBytes } from '../lib/api';
import { useBible, usePackState } from '../lib/library';
import { usePrefs, setPrefs } from '../lib/prefs';
import { putRecord, useCollection } from '../lib/sync';
import { useSession } from '../lib/session';
import { Hint, Lines, Sheet, useMedia, useTitle } from '../components/ui';
import { NoteEditor, StudyPanel, VerseTools, WordCard, type Note } from './ReaderTools';
import { ChapterEnd } from '../components/ChapterEnd';
import { useGame } from '../components/Game';
import { chapterAct, logActs, logFirst } from '../lib/game';

export interface Highlight { v: number; color?: string | null; underline?: boolean }

export function Reader() {
  const params = useParams();
  const navigate = useNavigate();
  const prefs = usePrefs();
  const { me } = useSession();
  const { bible, error } = useBible();
  const packs = usePackState();
  const wide = useMedia('(min-width: 1024px)');
  const last = useCollection<{ book: string; ch: number }>('reading');

  // Where to read: the address, else where you stopped, else John 1.
  const book: Book | undefined = params.book ? BOOKS.find((b) => b.slug === params.book) ?? BOOK_BY_ID[params.book.toUpperCase()] : undefined;
  useEffect(() => {
    if (params.book && book) return;
    if (!last) return;
    const l = last.find((x) => x.id === 'last');
    const b = (l && BOOK_BY_ID[l.book]) || BOOK_BY_ID.JHN;
    navigate(`/read/${b.slug}/${l?.ch ?? 1}`, { replace: true });
  }, [params.book, book, last, navigate]);
  const ch = Math.max(1, Math.min(book?.chapters ?? 1, Number(params.chapter) || 1));
  const focusVerse = Number(params.verse) || 0;
  const chapter: Chapter | undefined = bible && book ? bible.text[book.id]?.[ch - 1] : undefined;
  useTitle(book ? `${book.name} ${ch}` : 'Read');

  const [sel, setSel] = useState<number[]>([]);
  const [noteFor, setNoteFor] = useState<{ v: number; end: number; id?: string } | null>(null);
  const [word, setWord] = useState<{ text: string; strongs?: string; verse: number } | null>(null);
  const [panel, setPanel] = useState<'related' | 'reference' | 'notes' | 'intro' | 'words' | null>(null);
  const [picker, setPicker] = useState(false);
  const [wordsMode, setWordsMode] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [fnote, setFnote] = useState<string | null>(null);
  const speakRun = useRef(0);

  const highlights = useCollection<Highlight>('highlights');
  const bookmarks = useCollection<{ v: number }>('bookmarks');
  const notes = useCollection<Note>('notes');
  const base = book ? vid(book.n, ch, 0) : 0;
  const hlMap = useMemo(() => new Map((highlights ?? []).filter((h) => h.v > base && h.v < base + 1000).map((h) => [h.v, h])), [highlights, base]);
  const bmSet = useMemo(() => new Set((bookmarks ?? []).map((b) => b.v)), [bookmarks]);
  const noteSet = useMemo(() => {
    const s = new Set<number>();
    for (const n of notes ?? []) if (n.v > base && n.v < base + 1000) s.add(n.v);
    return s;
  }, [notes, base]);

  // Remember where you are.
  useEffect(() => {
    if (!book) return;
    setSel([]);
    const t = setTimeout(() => void putRecord('reading', 'last', { book: book.id, ch, at: Date.now() }), 800);
    return () => clearTimeout(t);
  }, [book, ch]);

  // Jump to a verse from a link, and let it glow for a moment.
  useEffect(() => {
    if (!chapter) return;
    if (focusVerse) {
      const el = document.getElementById(`v${focusVerse}`);
      if (el) {
        el.scrollIntoView({ block: 'center' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1700);
      }
    } else window.scrollTo(0, 0);
  }, [chapter, focusVerse]);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (!book) return;
      let b = book;
      let c = ch + dir;
      if (c < 1) {
        const prev = bookByNumber(book.n - 1);
        if (!prev) return;
        b = prev;
        c = prev.chapters;
      } else if (c > book.chapters) {
        const next = bookByNumber(book.n + 1);
        if (!next) return;
        b = next;
        c = 1;
      }
      stopSpeaking();
      navigate(`/read/${b.slug}/${c}`);
    },
    [book, ch, navigate],
  );

  // Arrow keys turn the page; a swipe does too, and the buttons below do the same.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable], select') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'Escape') setSel([]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);

  const toggleVerse = useCallback((n: number) => setSel((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n].sort((a, b) => a - b))), []);
  const onWord = useCallback((text: string, strongs: string | undefined, verse: number) => setWord({ text, strongs, verse }), []);

  function stopSpeaking() {
    speakRun.current++;
    speechSynthesis?.cancel();
    setSpeaking(false);
  }
  function readAloud() {
    if (!chapter || !book) return;
    if (speaking) return stopSpeaking();
    const u = new SpeechSynthesisUtterance(`${book.name} chapter ${ch}. ` + chapter.v.map(verseText).join(' '));
    u.rate = 0.95;
    // Listening to the end counts the chapter. Stopping early, or turning the page, does not.
    const heard = { book: book.id, ch };
    const run = ++speakRun.current;
    let failed = false;
    u.onerror = () => {
      failed = true;
    };
    u.onend = () => {
      if (run !== speakRun.current) return;
      setSpeaking(false);
      if (!failed) void logActs([chapterAct(heard.book, heard.ch, 'listen')]);
    };
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setSpeaking(true);
  }
  useEffect(() => () => {
    speakRun.current++;
    speechSynthesis?.cancel();
  }, []);

  const selIds = sel.map((n) => base + n);
  const showPanel = wide && prefs.panel && prefs.tools === 'full';
  const kjv = packs.kjv;

  if (!bible) {
    return (
      <div className="page">
        {error ? (
          <div className="empty">
            <h3>The Bible could not be downloaded</h3>
            <p>{error}</p>
            <button className="btn primary" onClick={() => location.reload()}>Try again</button>
          </div>
        ) : (
          <div className="stack mt">
            <h2>Getting the Bible ready</h2>
            <p className="quiet">The whole King James Bible is downloading to this device, once. After this it opens instantly, even offline.</p>
            {kjv?.progress && (
              <>
                <div className="progress" role="progressbar" aria-valuenow={Math.round((kjv.progress.loaded / kjv.progress.total) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Bible download">
                  <i style={{ width: `${(kjv.progress.loaded / kjv.progress.total) * 100}%` }} />
                </div>
                <p className="tiny quiet">{fmtBytes(kjv.progress.loaded)} of {fmtBytes(kjv.progress.total)}</p>
              </>
            )}
            <Lines n={8} />
          </div>
        )}
      </div>
    );
  }
  if (!book || !chapter) return <div className="page"><Lines /></div>;

  return (
    <div className={`reader-wrap ${showPanel ? 'with-panel' : ''}`}>
      <div
        className={`reader ${wordsMode ? 'words-mode' : ''}`}
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() })}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s || window.getSelection()?.toString()) return;
          const dx = e.changedTouches[0].clientX - s.x;
          const dy = e.changedTouches[0].clientY - s.y;
          if (Date.now() - s.t < 500 && Math.abs(dx) > 80 && Math.abs(dy) < 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <div className="reader-bar">
          <button className="chapter-btn" onClick={() => setPicker(true)} aria-label={`${book.name} ${ch}. Choose a book and chapter`}>
            {book.name} {ch} <ChevronDown aria-hidden />
          </button>
          <span className="spacer" style={{ flex: 1 }} />
          <button className="icon-btn" onClick={readAloud} aria-label={speaking ? 'Stop reading aloud' : 'Read this chapter aloud'} aria-pressed={speaking}>
            {speaking ? <Pause /> : <Volume2 />}
          </button>
          <button className="icon-btn" onClick={() => setPrefs({ layout: prefs.layout === 'paragraph' ? 'verse' : 'paragraph' })} aria-label={prefs.layout === 'paragraph' ? 'Show one verse per line' : 'Show paragraphs'}>
            {prefs.layout === 'paragraph' ? <List /> : <AlignLeft />}
          </button>
          {prefs.tools === 'full' && (
            <button className={`icon-btn ${wordsMode ? 'active' : ''}`} onClick={() => setWordsMode(!wordsMode)} aria-pressed={wordsMode} aria-label="Tap words to see their meaning">
              <Languages />
            </button>
          )}
          <button
            className={`icon-btn ${showPanel || panel ? 'active' : ''}`}
            onClick={() => (wide && prefs.tools === 'full' ? setPrefs({ panel: !prefs.panel }) : setPanel(panel ? null : 'related'))}
            aria-label="Study panel"
          >
            {wide ? <PanelRight /> : <BookOpenText />}
          </button>
        </div>
        <Hint id="reader-tap">Tap a verse to highlight it, bookmark it or write a note. Tap more verses to mark several at once.</Hint>
        <ChapterText
          chapter={chapter}
          book={book}
          ch={ch}
          layout={prefs.layout}
          redLetters={prefs.redLetters}
          sel={sel}
          hl={hlMap}
          bm={bmSet}
          noted={noteSet}
          wordsMode={wordsMode}
          onVerse={toggleVerse}
          onWord={onWord}
          onNote={setFnote}
        />
        <ChapterEnd key={`${book.id}-${ch}`} book={book} ch={ch} chapter={chapter} />
        <nav className="chapter-nav" aria-label="Chapters">
          <button className="btn" onClick={() => go(-1)} disabled={book.n === 1 && ch === 1}>
            <ChevronLeft /> Previous
          </button>
          <button className="btn" onClick={() => go(1)} disabled={book.n === 66 && ch === book.chapters}>
            Next <ChevronRight />
          </button>
        </nav>
      </div>

      {showPanel && (
        <aside className="side-panel" aria-label="Study panel">
          {noteFor ? (
            <NoteEditor key={`${noteFor.v}-${noteFor.id ?? ''}`} target={noteFor} onClose={() => setNoteFor(null)} inline />
          ) : (
            <StudyPanel book={book} ch={ch} verse={selIds[0] ?? (focusVerse ? base + focusVerse : base + 1)} onWord={onWord} onOpenNote={(n) => setNoteFor({ v: n.v, end: n.end ?? n.v, id: n.id })} />
          )}
        </aside>
      )}

      <AnimatePresence>
        {sel.length > 0 && (
          <VerseTools
            key="tools"
            verses={selIds}
            hl={hlMap}
            bookmarked={selIds.every((v) => bmSet.has(v))}
            aiEnabled={!!me?.ai.enabled}
            onClose={() => setSel([])}
            onNote={() => {
              setNoteFor({ v: selIds[0], end: selIds[selIds.length - 1] });
              setSel([]);
            }}
            onRelated={() => {
              void logFirst('related');
              if (showPanel) return;
              setPanel('related');
            }}
            onWords={() => setPanel('words')}
          />
        )}
      </AnimatePresence>

      {!showPanel && (
        <Sheet open={!!noteFor} onClose={() => setNoteFor(null)} title="Note" label="Write a note">
          {noteFor && <NoteEditor key={`${noteFor.v}-${noteFor.id ?? ''}`} target={noteFor} onClose={() => setNoteFor(null)} />}
        </Sheet>
      )}
      {!showPanel && (
        <Sheet open={!!panel} onClose={() => setPanel(null)} title="Study panel">
          <StudyPanel book={book} ch={ch} verse={selIds[0] ?? base + (focusVerse || 1)} initial={panel ?? 'related'} onWord={onWord} onOpenNote={(n) => { setPanel(null); setNoteFor({ v: n.v, end: n.end ?? n.v, id: n.id }); }} />
        </Sheet>
      )}
      <Sheet open={!!word} onClose={() => setWord(null)} title={word?.text ?? 'Word'}>
        {word && <WordCard word={word} />}
      </Sheet>
      <Sheet open={!!fnote} onClose={() => setFnote(null)} title="Translators' note" center>
        <p className="prose">{fnote}</p>
        <p className="tiny quiet">The 1611 translators printed notes like this in the margin: other possible renderings, or the literal Hebrew or Greek.</p>
      </Sheet>
      <Sheet open={picker} onClose={() => setPicker(false)} title="Go to" wide>
        <ChapterPicker current={book} ch={ch} onPick={(b, c) => { setPicker(false); navigate(`/read/${b.slug}/${c}`); }} />
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------- the text itself

interface TextProps {
  chapter: Chapter; book: Book; ch: number; layout: 'paragraph' | 'verse'; redLetters: boolean; sel: number[];
  hl: Map<number, Highlight>; bm: Set<number>; noted: Set<number>; wordsMode: boolean;
  onVerse: (n: number) => void; onWord: (text: string, strongs: string | undefined, verse: number) => void; onNote: (n: string) => void;
}

const ChapterText = memo(function ChapterText(p: TextProps) {
  const base = vid(p.book.n, p.ch, 0);
  const reduce = useReducedMotion();
  const verses = p.chapter.v.map((v, i) => {
    const n = i + 1;
    const id = base + n;
    const h = p.hl.get(id);
    const cls = ['verse', h?.color ? `hl-${h.color}` : '', h?.underline ? 'ul' : '', p.sel.includes(n) ? 'sel' : ''].filter(Boolean).join(' ');
    const notes = notesByToken(v.f);
    return {
      n,
      p: !!v.p,
      h: v.h,
      el: (
        <span
          key={n}
          id={`v${n}`}
          className={cls}
          data-v={n}
          role="button"
          tabIndex={0}
          aria-pressed={p.sel.includes(n)}
          aria-label={`Verse ${n}${h?.color ? `, highlighted ${h.color}` : ''}${p.bm.has(id) ? ', bookmarked' : ''}${p.noted.has(id) ? ', has a note' : ''}`}
          onClick={(e) => {
            const w = (e.target as HTMLElement).closest('.w.tagged') as HTMLElement | null;
            if (p.wordsMode && w) return p.onWord(w.textContent ?? '', w.dataset.s, id);
            if ((e.target as HTMLElement).closest('.fn')) return;
            if (window.getSelection()?.toString()) return;
            p.onVerse(n);
          }}
          onKeyDown={(e) => {
            // A margin-note button inside the verse handles its own Enter and Space.
            if ((e.target as HTMLElement).closest('.fn')) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              p.onVerse(n);
            }
          }}
        >
          {n === 1 && p.layout === 'paragraph' ? <span className="chapter-num" aria-hidden>{p.ch}</span> : <sup className="vnum">{n}</sup>}
          {(p.bm.has(id) || p.noted.has(id)) && (
            <span className="marks" aria-hidden>
              {p.bm.has(id) && <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12v18l-6-4-6 4z" /></svg>}
              {p.noted.has(id) && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>}
            </span>
          )}
          {v.t.map((t, ti) => (
            <TokenView key={ti} t={t} red={p.redLetters} after={notes.get(ti)} onNote={p.onNote} />
          ))}{' '}
        </span>
      ),
    };
  });

  const titleNotes = notesByToken(p.chapter.df);
  const title = p.chapter.d ? (
    <p className="psalm-title">{p.chapter.d.map((t, i) => <TokenView key={i} t={t} red={false} after={titleNotes.get(i)} onNote={p.onNote} />)}</p>
  ) : null;

  let body: ReactNode;
  if (p.layout === 'verse') {
    body = verses.map((v) => (
      <div key={v.n} className="verse-line">
        {v.h && <p className="heading">{v.h}</p>}
        {v.el}
      </div>
    ));
  } else {
    const paras: { h?: string; items: ReactNode[] }[] = [];
    verses.forEach((v, i) => {
      if (i === 0 || v.p || v.h) paras.push({ h: v.h, items: [] });
      paras[paras.length - 1].items.push(v.el);
    });
    body = paras.map((para, i) => (
      <div key={i}>
        {para.h && <p className="heading">{para.h}</p>}
        <p>{para.items}</p>
      </div>
    ));
  }
  return (
    <motion.article
      key={`${p.book.id}-${p.ch}`}
      className={`scripture ${p.layout === 'verse' ? 'by-verse' : ''} ${p.redLetters ? '' : 'no-red'}`}
      initial={reduce ? false : { opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2 }}
      aria-label={`${p.book.name} chapter ${p.ch}`}
      lang="en"
    >
      {title}
      {body}
      {p.chapter.post && <p className="post">{p.chapter.post.map((t, i) => <TokenView key={i} t={t} red={false} />)}</p>}
    </motion.article>
  );
});

/** The translators' margin notes of a verse or title, grouped by the token each mark follows. */
function notesByToken(f: [number, string][] | undefined): Map<number, string[]> {
  const m = new Map<number, string[]>();
  for (const [at, note] of f ?? []) m.set(at, [...(m.get(at) ?? []), note]);
  return m;
}

function TokenView({ t, red, after, onNote }: { t: Token; red: boolean; after?: string[]; onNote?: (n: string) => void }) {
  const mark = after?.length ? (
    <>
      {after.map((note, i) => (
        <button key={i} type="button" className="fn" aria-label={`Translators' note: ${note}`} onClick={() => onNote?.(note)}>†</button>
      ))}
    </>
  ) : null;
  if (typeof t === 'string') return <>{t}{mark}</>;
  const [text, strongs, flags] = t;
  const cls = ['w', strongs ? 'tagged' : '', flags & FLAG_WJ && red ? 'wj' : '', flags & FLAG_ADD ? 'add' : '', flags & FLAG_ND ? 'nd' : ''].filter(Boolean).join(' ');
  if (cls === 'w') return <>{text}{mark}</>;
  return (
    <>
      <span className={cls} data-s={strongs || undefined}>{text}</span>
      {mark}
    </>
  );
}

// ---------------------------------------------------------------- book and chapter picker

function ChapterPicker({ current, ch, onPick }: { current: Book; ch: number; onPick: (b: Book, c: number) => void }) {
  const game = useGame();
  const [book, setBook] = useState<Book | null>(null);
  // Small marks on chapters read, and a full mark on each finished book. They show even with the game off.
  const map = game?.view.map;
  const finished = game?.view.finished;
  const [q, setQ] = useState('');
  if (book)
    return (
      <div>
        <button className="btn ghost small" onClick={() => setBook(null)} style={{ marginLeft: -12 }}>← All books</button>
        <h3 className="mt mb">{book.name}</h3>
        <div className="picker-chapters">
          {Array.from({ length: book.chapters }, (_, i) => (
            <button key={i} className={`${book.id === current.id && i + 1 === ch ? 'current' : ''} ${map?.[book.id]?.[i] ? 'is-read' : ''}`} onClick={() => onPick(book, i + 1)}
              aria-label={`Chapter ${i + 1}${map?.[book.id]?.[i] ? ', read' : ''}`}>{i + 1}</button>
          ))}
        </div>
      </div>
    );
  const list = BOOKS.filter((b) => !q || b.name.toLowerCase().startsWith(q.toLowerCase()) || b.aliases.some((a) => a.startsWith(q.toLowerCase().replace(/\s+/g, ''))));
  const groups = [...new Set(list.map((b) => `${b.t}|${b.group}`))];
  return (
    <div>
      <input className="input" placeholder="Type a book name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a book"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && list[0]) (list[0].chapters === 1 ? onPick(list[0], 1) : setBook(list[0]));
        }}
      />
      {groups.map((g) => {
        const [t, name] = g.split('|');
        return (
          <div key={g}>
            <p className="group-label">{t === 'OT' ? 'Old Testament' : 'New Testament'} · {name}</p>
            <div className="picker-books">
              {list.filter((b) => `${b.t}|${b.group}` === g).map((b) => (
                <button key={b.id} className={`${b.id === current.id ? 'current' : ''} ${finished?.has(b.id) ? 'is-done' : map?.[b.id]?.some(Boolean) ? 'is-started' : ''}`}
                  onClick={() => (b.chapters === 1 ? onPick(b, 1) : setBook(b))} aria-label={`${b.name}${finished?.has(b.id) ? ', finished' : ''}`}>{b.name}</button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export { formatPassage, readerPath, vVerse };

import { useMotionSettings } from '../lib/motion';
// The reader: Scripture first. Tapping a verse opens a slim bar of highlighters and markers beside it;
// a note opens over the text with its verse pinned on top.
import { lazy, Suspense, Fragment, memo, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, Navigate, useLocation, useNavigate, useNavigationType, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { LayoutGrid, BookOpen, BookOpenText, ChevronDown, ChevronLeft, ChevronRight, Languages, MapPin, Network, NotebookPen, PanelRight, Pause, ScrollText, Tags, Volume2, AlignLeft, List } from 'lucide-react';
import {
  notePassages, noteOverlaps, type NoteRange, parseRef, type Passage, APOCRYPHA, BOOKS, BOOK_BY_ID, eventsInChapter, FLAG_ADD, FLAG_ND, FLAG_WJ, bookByNumber, diffWords, editionById, formatPassage, isPart, placePart, rawText, readerPath, segmentTokens, tokenText, vid, vVerse, verseText,
  type InterlinearPack, type DiffPart, type PartMark, type Segment, type Book, type Chapter, type Edition, type Token,
} from '@sb/shared';
import { fmtBytes } from '../lib/api';
import { useBible, usePackState } from '../lib/library';
import { useReaderText } from '../lib/readerText';
import { EditionStatus } from '../components/OnlineBibles';
import { usePrefs, setPrefs } from '../lib/prefs';
import { putRecord, useCollection } from '../lib/sync';
import { usePlan } from '../lib/plan';
import { useSession } from '../lib/session';
import { Hint, Lines, Sheet, useMedia, useTitle } from '../components/ui';
import { SelectionBar, StudyPanel, VerseNotes, VerseTools, WordCard, type Note, type PanelTab } from './ReaderTools';
import { useTextSelection } from '../lib/selection';
import { keepVerseInView } from '../lib/verseScroll';
import { ChapterEnd } from '../components/ChapterEnd';
import { ChapterDateButton, ChapterDateSheet, ChapterEvent } from '../components/ChapterDate';
import { chapterDate } from '../lib/chapterDates';
import { ChapterBanner, CompareLayout, DesignPicker, ParallelBar, useInterlinear } from '../components/ReaderAppearance';
import { BiblePicker } from '../components/BiblePicker';
import { useGame } from '../components/Game';
import { ListenBar } from '../components/ListenBar';
import { VersePicture } from '../components/VersePicture';
import { audioFor, useAudioIndex } from '../lib/audio';
import { speak, spokenBook, stopSpeech } from '../lib/speech';
import { warmPlaces } from '../lib/places';
import { useTimeline } from '../lib/timeline';
import { chapterAct, logActs, logFirst } from '../lib/game';

import type { NoteClose } from './NoteEditor';
import { PlanGuide, usePlanReading } from '../components/PlanGuide';

const loadEditor = () => import('./NoteEditor');
const NoteEditor = lazy(loadEditor);

/** A highlight on a whole verse (id is the verse id), or on part of one (it also has from, to and text; see PartMark). */
export interface Highlight { v: number; color?: string | null; underline?: boolean; from?: number; to?: number; text?: string; createdAt?: number }

// Redirect old bookmarks before mounting the Bible reader or touching reading progress.
export function Reader() {
  const { book, chapter, verse } = useParams();
  const old = APOCRYPHA.find(b => b.slug === book?.toLowerCase() || b.id === book?.toUpperCase());
  if (old) {
    const n = Number(chapter) || old.first;
    const printed = old.id === 'ESG' && n >= 1 && n <= 7 ? n + 9 : n;
    const focus = Number(verse) > 0 ? `?v=${Number(verse)}` : '';
    return <Navigate replace to={`/studies/apocrypha/${old.slug}/${printed}${focus}`} />;
  }
  return <BibleReader />;
}

function BibleReader() {
  const { duration } = useMotionSettings('animatePanels');
  const params = useParams();
  const location = useLocation();
  const query = new URLSearchParams(location.search);
  const noteId = query.get('note');
  const navType = useNavigationType();
  const returning = useMemo<{ tab: PanelTab; verse: number; y: number } | undefined>(
    () => navType === 'POP' ? history.state?.studyReturn : undefined, [location.key, navType]);
  const rangeEnd = Number(query.get('end')) || 0;
  const lookup = !!location.state?.lookup || !!noteId || query.has('plan');
  const closeNote = useRef<NoteClose | null>(null);
  const [appearance, setAppearance] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const { timeline } = useTimeline();
  const [tools, setTools] = useState(false);
  const compact = useMedia('(max-width: 680px), (min-width: 1024px) and (max-width: 1160px)');
  const navigate = useNavigate();
  const prefs = usePrefs();
  const { me } = useSession();
  const { bible, error } = useBible();
  const edition = editionById(prefs.edition);
  // A second Bible to compare with, verse by verse: any one other than the first.
  const interlinear = prefs.compare === 'interlinear';
  const compareEd = !interlinear && prefs.compare && prefs.compare !== edition.id ? editionById(prefs.compare) : null;
  const packs = usePackState();
  const wide = useMedia('(min-width: 1024px)');
  const last = useCollection<{ book: string; ch: number; verse?: number }>('reading');

  // Where to read: the address, else where you stopped, else John 1.
  const book: Book | undefined = params.book
    ? BOOKS.find((b) => b.slug === params.book) ?? BOOK_BY_ID[params.book.toUpperCase()]
    : undefined;
  const guide = useInterlinear(interlinear ? book?.t : undefined);
  const paired = interlinear ? book?.t === 'OT'
    ? { short: 'Heb', name: 'Hebrew interlinear', lang: 'he' }
    : { short: 'Grk', name: 'Greek interlinear', lang: 'grc' }
    : compareEd;
  // Fetch the places map while reading, so the Places tab opens offline later.
  useEffect(() => warmPlaces(), []);
  useEffect(() => {
    if (params.book && book) return;
    if (!last) return;
    const l = last.find((x) => x.id === 'last');
    const b = (l && BOOK_BY_ID[l.book]) || BOOK_BY_ID.JHN;
    navigate(`/read/${b.slug}/${l?.ch ?? 1}${l?.verse ? '/' + l.verse : ''}`, { replace: true });
  }, [params.book, book, last, navigate]);
  const ch = Math.max(1, Math.min(book?.chapters ?? 1, Number(params.chapter) || 1));
  const focusVerse = Number(params.verse) || (rangeEnd ? 1 : 0);
  const shown = useReaderText(edition, book, ch);
  const second = useReaderText(compareEd ?? editionById('kjv'), book, ch);
  // The chapter as the chosen Bible prints it. Verse numbers, and so highlights and notes, are the same in every edition.
  const chapter: Chapter | undefined = shown.pack && book ? shown.pack.text[book.id]?.[ch - 1] : undefined;
  const chapterB: Chapter | undefined = compareEd && second.pack && book ? second.pack.text[book.id]?.[ch - 1] : undefined;
  useTitle(book ? `${book.name} ${ch}` : 'Read');

  // Keep the study verse when the toolbar closes. Only passage actions need Scripture order.
  const [{ picked: sel, target }, setSelection] = useState({ picked: [] as number[], target: focusVerse });
  const clearSelection = useCallback(() => {
    setSelection((s) => s.picked.length ? { ...s, picked: [] } : s);
  }, []);
  const sidePanelRef = useRef<HTMLElement>(null);
  const [noteFor, setNoteFor] = useState<NoteRange & { id?: string } | null>(null);
  const [word, setWord] = useState<{ text: string; strongs?: string; verse: number } | null>(null);
  const [picture, setPicture] = useState<{ text: string; ref: string } | null>(null);
  const [panel, setPanel] = useState(false);
  const sideOk = wide && prefs.tools === 'full';
  // A study panel tab asked for from the reader's tool row, and the verse it was asked for.
  const [panelAt, setPanelAt] = useState<{ tab: PanelTab; verse: number } | null>(null);
  // The verse whose notes are open from the note mark beside it.
  const [notePop, setNotePop] = useState<number | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [picker, setPicker] = useState(false);
  const [biblePicker, setBiblePicker] = useState<false | 'read' | 'online'>(false);
  const [wordsMode, setWordsMode] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [fnote, setFnote] = useState<string | null>(null);
  const speakRun = useRef(0);
  // Human-voice reading (LibriVox), shown as a player above the tab bar.
  const [listening, setListening] = useState(false);
  const audioIdx = useAudioIndex();

  const highlights = useCollection<Highlight>('highlights');
  const bookmarks = useCollection<{ v: number }>('bookmarks');
  const notes = useCollection<Note>('notes');
  const base = book ? vid(book.n, ch, 0) : 0;
  const reading = usePlanReading(query, base);
  const inChapter = useMemo(() => (highlights ?? []).filter((h) => h.v > base && h.v < base + 1000), [highlights, base]);
  const hlMap = useMemo(() => new Map(inChapter.filter((h) => !isPart(h)).map((h) => [h.v, h])), [inChapter]);
  // Highlights on part of a verse, by verse.
  const partMap = useMemo(() => {
    const m = new Map<number, PartMark[]>();
    for (const h of inChapter) if (isPart(h)) m.set(h.v, [...(m.get(h.v) ?? []), h]);
    return m;
  }, [inChapter]);
  // Words picked with a long press or a drag, ready for a highlighter.
  // Word highlights store the selected text in sync. Keep private and streamed words off the server.
  const { ranges: textSel, clear: clearTextSel } = useTextSelection(edition.gateway ? undefined : chapter, base);
  // Picking words closes the verse tools, so the highlighters for those words show.
  useEffect(() => {
    const id = textSel?.[0]?.v;
    if (id && id > base && id < base + 1000) setSelection({ picked: [], target: vVerse(id) });
  }, [textSel, base]);
  const bmSet = useMemo(() => new Set((bookmarks ?? []).map((b) => b.v)), [bookmarks]);
  const noteSet = useMemo(() => {
    const s = new Set<number>();
    for (const n of notes ?? []) {
      if (n.v <= base || n.v >= base + 1000) continue;
      for (const run of notePassages(n)) {
        for (let v = Math.max(run.start, base + 1); v <= run.end && v < base + 1000; v++) s.add(v);
      }
    }
    return s;
  }, [notes, base]);

  const opened = useRef('');
  useEffect(() => {
    if (returning) history.replaceState({ ...history.state, studyReturn: undefined }, '');
    setSelection({ picked: [], target: returning ? vVerse(returning.verse) : focusVerse });
    // An index lookup should land on the chosen note even in the phone's study sheet.
    const requested = location.state?.openReference && base
      ? { tab: 'reference' as const, verse: base + (focusVerse || 1) } : null;
    setPanelAt(returning ?? requested);
    setPanel(returning ? !sideOk : !!requested && !(sideOk && prefs.panel));
    setWord(null);
    setTools(false);
    setDateOpen(false);
    setNotePop(null);
    setNoteFor(null);
    opened.current = '';
  }, [base, location.key, focusVerse, returning]);
  useEffect(() => {
    if (!noteId || opened.current === location.key) return;
    const n = notes?.find(x => x.id === noteId && x.v > base && x.v < base + 1000);
    if (!n) return;
    opened.current = location.key;
    setNoteFor({ id: n.id, v: n.v, end: n.end, verses: n.verses });
  }, [notes, noteId, location.key, base]);

  // Resume using the visible passage only after the reader scrolls past a dismissed selection.
  const followReading = useEffectEvent((verse: number) => {
    if (!target || sel.length || textSel || panel || tools) return;
    const rect = document.getElementById(`v${target}`)?.getBoundingClientRect();
    if (rect && (rect.bottom <= 0 || rect.top >= window.innerHeight)) {
      setSelection({ picked: [], target: verse });
    }
  });

  // Pin an explicit verse until the reader scrolls. A quick lookup never replaces their place.
  useEffect(() => {
    if (!book || !chapter || lookup) return;
    let interacted = false;
    let lastSaved = -1;
    let timer: ReturnType<typeof setTimeout>;
    const save = () => {
      const verse = interacted ? verseInView() : focusVerse;
      if (interacted) followReading(verse);
      if (verse === lastSaved || verse > chapter.v.length) return;
      lastSaved = verse;
      void putRecord('reading', 'last', { book: book.id, ch, verse, at: Date.now() });
    };
    const intent = (event: Event) => {
      if (event instanceof KeyboardEvent && ![' ', 'ArrowDown', 'ArrowUp', 'PageUp', 'PageDown', 'End', 'Home'].includes(event.key)) return;
      if ((event.target as Element)?.closest?.('[role=dialog], .side-panel, .tools, input, textarea, [contenteditable]')) return;
      if (event instanceof PointerEvent && event.clientX < document.documentElement.clientWidth) return;
      interacted = true;
    };
    const scroll = () => {
      if (!interacted) return;
      clearTimeout(timer);
      timer = setTimeout(() => { save(); interacted = false; }, 450);
    };
    save();
    const triggers = ['wheel', 'touchmove', 'pointerdown', 'keydown'];
    triggers.forEach(event => window.addEventListener(event, intent, { passive: true }));
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      clearTimeout(timer);
      triggers.forEach(event => window.removeEventListener(event, intent));
      window.removeEventListener('scroll', scroll);
    };
  }, [book, chapter, ch, focusVerse, lookup]);

  // The flash is part of render state so late highlights and notes cannot
  // overwrite it when the reader first opens.
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const flashStart = flashKey === location.key ? focusVerse : 0;
  const flashEnd = flashStart ? Math.max(flashStart, rangeEnd) : 0;

  // A different edition can load before the KJV. Wait for the reader itself to mount.
  const ready = !!bible && !!chapter;
  useLayoutEffect(() => {
    if (!ready || !barRef.current) return;
    if (returning || !focusVerse) {
      window.scrollTo(0, returning?.y ?? 0);
      return;
    }
    const stop = keepVerseInView(barRef.current, focusVerse);
    setFlashKey(location.key);
    const timer = setTimeout(() => setFlashKey(null), 1700);
    return () => { stop(); clearTimeout(timer); setFlashKey(null); };
  }, [ready, base, focusVerse, rangeEnd, returning, location.key]);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (!book) return;
      if (reading) {
        const destination = dir < 0 ? reading.prevPath : reading.nextPath;
        stopSpeaking();
        if (destination) navigate(destination);
        else if (dir > 0) document.getElementById('plan-guide')?.scrollIntoView({ block: 'center' });
        else window.scrollTo(0, 0);
        return;
      }
      let b: Book = book;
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
      navigate(`/read/${b.slug}/${c}`, { state: lookup ? { lookup: true } : null });
    },
    [book, ch, navigate, lookup, reading],
  );

  // Arrow keys turn the page; a swipe does too, and the buttons below do the same.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[aria-modal=true]')) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable], select, [role=tablist]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'Escape') clearSelection();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, clearSelection]);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);

  const toggleVerse = useCallback((n: number) => {
    setSelection(({ picked }) => {
      const next = picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n];
      return { picked: next, target: next.at(-1) ?? n };
    });
  }, []);
  const openVerseNotes = useCallback((n: number) => {
    setSelection({ picked: [], target: n });
    setNotePop(n);
  }, []);
  const onWord = useCallback((text: string, strongs: string | undefined, verse: number) => setWord({ text, strongs, verse }), []);

  const onReaderWord = useCallback((text: string, strongs: string | undefined, verse: number) => {
    setSelection({ picked: [], target: vVerse(verse) });
    onWord(text, strongs, verse);
  }, [onWord]);
  const onMarginNote = useCallback((note: string, n = 1) => {
    setSelection({ picked: [], target: n });
    setFnote(note);
  }, []);

  function stopSpeaking() {
    speakRun.current++;
    stopSpeech();
    markReading(0);
    setSpeaking(false);
  }
  /** Shows which verse the device voice is reading, and keeps it on screen. */
  function markReading(n: number) {
    document.querySelectorAll('.is-reading').forEach((el) => el.classList.remove('is-reading'));
    if (!n) return;
    const el = document.querySelector<HTMLElement>(`.reader [data-v="${n}"]`);
    if (!el) return;
    el.classList.add('is-reading');
    const r = el.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight - 120) el.scrollIntoView({ block: 'center', behavior: !prefs.motion || !prefs.animateVerses || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  // The recordings are of the KJV, so they play only with a King James text on screen.
  const recording = book && edition.kjvText && prefs.voice !== 'device' ? audioFor(audioIdx, book.id, ch) : null;
  function readAloud() {
    if (!chapter || !book) return;
    if (speaking) return stopSpeaking();
    if (listening) return setListening(false);
    if (recording) return setListening(true);
    // Listening to the end counts the chapter. Stopping early, or turning the page, does not.
    const heard = { book: book.id, ch };
    const run = ++speakRun.current;
    const title = chapter.d ? chapter.d.map(tokenText).join('').trim() : '';
    const items = [{ n: 0, text: book.id === 'PSA' ? `Psalm ${ch}.` : `${spokenBook(book.name)}, chapter ${ch}.` }, ...(title ? [{ n: 0, text: title }] : []), ...chapter.v.map((v, i) => ({ n: i + 1, text: verseText(v) }))];
    const ok = speak(items, {
      rate: prefs.speechRate,
      onVerse: (n) => run === speakRun.current && markReading(n),
      onDone: (done) => {
        if (run !== speakRun.current) return;
        markReading(0);
        setSpeaking(false);
        if (done) void logActs([chapterAct(heard.book, heard.ch, 'listen')]);
      },
    });
    setSpeaking(ok);
  }
  useEffect(() => () => {
    speakRun.current++;
    stopSpeech();
  }, []);

  useEffect(() => {
    if (sel.length) void loadEditor().catch(() => undefined);
  }, [sel.length]);
  const selIds = sel.map((n) => base + n).sort((a, b) => a - b);
  const onlineSelection = !sel.length && target === focusVerse && focusVerse > 0 && rangeEnd > focusVerse && rangeEnd <= (chapter?.v.length ?? 0)
    ? Array.from({ length: rangeEnd - focusVerse + 1 }, (_, i) => base + focusVerse + i) : selIds;
  const panelVerse = target ? base + target : panelAt?.verse ?? base + 1;
  const { setPassage } = usePlan();
  const selectedPassage = base && (target || panelAt?.verse)
    ? formatPassage({ start: panelVerse, end: panelVerse }) : undefined;
  useEffect(() => {
    setPassage(selectedPassage);
    return () => setPassage(undefined);
  }, [selectedPassage, setPassage]);
  useEffect(() => { sidePanelRef.current?.scrollTo(0, 0); }, [panelVerse]);
  const tab = panelAt?.tab ?? 'related';
  const switchTab = (tab: PanelTab) => setPanelAt({ tab, verse: panelVerse });
  const showPanel = sideOk && prefs.panel;
  const popNotes = notePop ? (notes ?? []).filter((n) => noteOverlaps(n, base + notePop)).sort((a, b) => a.createdAt - b.createdAt) : [];
  // Anything open over the reader keeps its tools where they are.
  const covered = tools || appearance || !!sel.length || !!(noteFor && !showPanel) || !!panel || !!word || !!fnote || !!picture || picker || !!biblePicker || popNotes.length > 0;
  // The scroll to a linked verse is automatic. Keep the chapter heading visible
  // while the reader is marking that verse, even if the previous chapter was scrolled.
  const showHeading = prefs.chapterDates && !!flashStart;
  const [barHidden, showBar] = useAutoHide(barRef, prefs.readerBar !== 'pinned' && !!chapter && !showHeading, covered || dateOpen);

  /** The first verse that shows below the reader's tools: what a tool opens for when no verse is picked. */
  function verseInView(): number {
    const top = Math.max(64, barRef.current?.getBoundingClientRect().bottom ?? 0);
    for (const el of document.querySelectorAll<HTMLElement>('.reader .scripture [data-v]')) {
      if (el.getBoundingClientRect().bottom > top + 4) return Number(el.dataset.v) || 1;
    }
    return 1;
  }
  async function openTool(tab: PanelTab) {
    const verse = base + (target || verseInView());
    if (closeNote.current && !await closeNote.current()) return;
    setTools(false);
    setPanelAt({ tab, verse });
    if (sideOk) {
      if (!prefs.panel) setPrefs({ panel: true });
    } else setPanel(true);
  }
  const kjv = packs.kjv;

  if (!bible) {
    return (
      <div className="page">
        {error ? (
          <div className="empty">
            <h3>The Bible could not be downloaded</h3>
            <p>{error}</p>
            <button className="btn primary" onClick={() => window.location.reload()}>Try again</button>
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
  if (book && !chapter && shown.remote) {
    return <div className="page">
      <h2>{book.name} {ch}</h2>
      <EditionStatus text={shown} verse={panelVerse} cancel={() => {
        setBiblePicker(false);
        setPrefs({ edition: compareEd && !compareEd.gateway ? compareEd.id : 'kjv', compare: '' });
      }} />
    </div>;
  }
  if (book && !chapter && (shown.error || (shown.pack && !shown.pack.text[book.id]))) {
    return (
      <div className="page">
        <div className="empty">
          <h3>{shown.error ? `${edition.name} could not be downloaded` : `${book.name} is not in ${edition.name}`}</h3>
          <p>{shown.error ?? 'Switch back to the KJV to read it.'}</p>
          <button className="btn primary" onClick={() => setPrefs({ edition: 'kjv' })}>Read the KJV instead</button>
        </div>
      </div>
    );
  }
  if (book && !chapter && !shown.pack) {
    const st = packs[edition.pack];
    const pct = st?.progress ? Math.round((st.progress.loaded / st.progress.total) * 100) : 0;
    return (
      <div className="page">
        <div className="stack mt">
          <h2>Getting {edition.name} ready</h2>
          <p className="quiet">It downloads to this device once. After that it opens instantly, even offline.</p>
          {st?.progress && (
            <>
              <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${edition.name} download`}><i style={{ width: `${pct}%` }} /></div>
              <p className="tiny quiet">{fmtBytes(st.progress.loaded)} of {fmtBytes(st.progress.total)}</p>
            </>
          )}
          <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => setPrefs({ edition: 'kjv' })}>Read the KJV meanwhile</button>
          <Lines n={8} />
        </div>
      </div>
    );
  }
  if (!book || !chapter) return <div className="page"><Lines /></div>;
  const date = prefs.chapterDates ? chapterDate(book, ch) : null;
  const event = timeline ? eventsInChapter(timeline, book.n, ch)[0] : undefined;

  return (
    <div className={`reader-wrap ${showPanel ? 'with-panel' : ''}`}>
      {!reading && <ChapterBanner book={book} ch={ch} go={go} pick={() => setPicker(true)} />}
      <div
        className={`reader ${wordsMode ? 'words-mode' : ''}`}
        onTouchStart={(e) => {
          // Swiping through the tool row scrolls the row; it must not turn the page.
          touch.current = (e.target as HTMLElement).closest('.reader-tools') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
        }}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s || window.getSelection()?.toString()) return;
          const dx = e.changedTouches[0].clientX - s.x;
          const dy = e.changedTouches[0].clientY - s.y;
          if (Date.now() - s.t < 500 && Math.abs(dx) > 80 && Math.abs(dy) < 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <div
          ref={barRef}
          className={`reader-tools ${barHidden ? 'is-hidden' : ''}`}
          onFocus={showBar}
        >
        <div className="reader-bar">
          <button className="chapter-btn" onClick={() => setPicker(true)} aria-label={`${book.name} ${ch}. Choose a book and chapter`}>
            <span>{compact && (book.name.length > 9 || !!paired) ? book.short : book.id === 'PSA' ? 'Psalm' : book.name}</span> {ch} <ChevronDown aria-hidden />
          </button>
          <button className="edition-btn" onClick={() => setBiblePicker('read')} aria-label={`${edition.short}${paired ? ` + ${paired.short}` : ''}: reading the ${edition.name}${paired ? `, compared with the ${paired.name}` : ''}. Choose a Bible and notes`}>
            {edition.short}{paired ? ` + ${paired.short}` : ''} <ChevronDown aria-hidden />
          </button>
          <span className="spacer" style={{ flex: 1 }} />
          <button className="icon-btn type-control" aria-label="Reading appearance" onClick={() => setAppearance(true)}>Aa</button>
          <button className="icon-btn" onClick={readAloud} aria-label={speaking || listening ? 'Stop reading aloud' : 'Read this chapter aloud'} aria-pressed={speaking || listening}>
            {speaking || listening ? <Pause /> : <Volume2 />}
          </button>
          {!compact && <><button className="icon-btn" onClick={() => setPrefs({ layout: prefs.layout === 'paragraph' ? 'verse' : 'paragraph' })} aria-label={prefs.layout === 'paragraph' ? 'Show one verse per line' : 'Show paragraphs'}>
            {prefs.layout === 'paragraph' ? <List /> : <AlignLeft />}
          </button>
          {prefs.tools === 'full' && edition.strongs && (
            <button className={`icon-btn ${wordsMode ? 'active' : ''}`} onClick={() => setWordsMode(!wordsMode)} aria-pressed={wordsMode} aria-label="Tap words to see their meaning">
              <Languages />
            </button>
          )}
          <button
            className={`icon-btn ${showPanel || panel ? 'active' : ''}`}
            onClick={() => {
              if (showPanel) setPrefs({ panel: false });
              else if (panel) setPanel(false);
              else void openTool(panelAt?.tab ?? 'related');
            }}
            aria-label="Study panel"
          >
            {wide ? <PanelRight /> : <BookOpenText />}
          </button>
          </>}
        </div>
        <div className="reader-dock" role="toolbar" aria-label="Study tools for the verse you are reading">
          {DOCK.filter(t => ['related','words','notes'].includes(t.id) || (wide && t.id === 'reference')).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`dock-btn ${((showPanel || panel) && tab === id && !noteFor) ? 'on' : ''}`}
              aria-pressed={(showPanel || panel) && tab === id && !noteFor}
              onClick={() => openTool(id)}
            >
              <Icon aria-hidden />{id === 'notes' ? 'Notes' : label}
            </button>
          ))}
          <button className={`dock-btn all-tools${(showPanel || panel) && !noteFor && !['related', 'words', 'notes', ...(wide ? ['reference'] : [])].includes(tab) ? ' on' : ''}`} onClick={() => setTools(true)}><LayoutGrid aria-hidden />Tools</button>
        </div>
        {prefs.chapterDates && <ChapterDateButton date={date} onClick={() => setDateOpen(true)} />}
        </div>
        {reading && <div className="note-box mb row between wrap">
          <span className="grow small"><strong>{reading.plan.name}</strong><br />
            Day {reading.day + 1} of {reading.plan.days.length} · Reading {reading.part + 1} of {reading.refs.length}</span>
          <Link className="small" to="/me/plans">Leave plan</Link>
        </div>}
        {location.state?.fromStep && <button className="btn small mb" onClick={() => navigate(-1)}>← Back to {location.state.fromStep}</button>}
        {location.state?.fromStudy && <button className="btn small mb" onClick={() => navigate(-1)}>← Back to study</button>}
        {lookup && !query.has('plan') && !noteId && !location.state?.fromStep &&
          <button className="btn small mb" onClick={() => navigate(location.pathname, { replace: true })}>Continue reading from here</button>}
        <AnimatePresence>
          {barHidden && (
            <motion.button
              key="peek"
              type="button"
              className="bar-peek"
              onClick={showBar}
              aria-label={`Show the reader tools for ${book.name} ${ch}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: duration(0.18) }}
            >
              {compact && book.name.length > 9 ? book.short : book.name} {ch} <ChevronDown aria-hidden />
            </motion.button>
          )}
        </AnimatePresence>
        <ParallelBar first={edition} book={book} onOnline={() => setBiblePicker('online')} />
        <EditionStatus text={shown} verse={panelVerse} cancel={() => setPrefs({ edition: 'kjv', compare: '' })} />
        <EditionStatus text={second} verse={panelVerse} cancel={() => setPrefs({ compare: '' })} />
        {chapter.s && <p className="chapter-contents">{chapter.s}</p>}
        {chapter.n && <p className="numbering-note">{chapter.n}</p>}
        {event && <ChapterEvent event={event} date={date} />}
        <Hint id="reader-tap">Tap a verse to highlight it, bookmark it or write a note. Tap more verses to mark several at once.{!edition.gateway && ' To mark just a few words, press and hold (or drag across them) and pick a color.'}</Hint>
        {paired && (!second.remote || chapterB) ? (
          <CompareText
            flashStart={flashStart} flashEnd={flashEnd}
            a={chapter}
            b={chapterB}
            edA={edition}
            edB={paired}
            guide={interlinear ? guide : undefined}
            onWord={onReaderWord}
            loadingB={interlinear ? !guide.data && !guide.error : !second.pack && !second.error}
            errorB={interlinear ? guide.error : second.error}
            book={book}
            ch={ch}
            sel={sel}
            hl={hlMap}
            parts={partMap}
            bm={bmSet}
            noted={noteSet}
            onVerse={toggleVerse}
            onNotes={openVerseNotes}
            onStop={() => setPrefs({ compare: '' })}
          />
        ) : (
        <ChapterText
          flashStart={flashStart} flashEnd={flashEnd}
          chapter={chapter}
          book={book}
          ch={ch}
          layout={prefs.layout}
          redLetters={prefs.redLetters}
          sel={sel}
          hl={hlMap}
          parts={partMap}
          bm={bmSet}
          noted={noteSet}
          wordsMode={wordsMode && edition.strongs}
          edition={edition}
          onVerse={toggleVerse}
          onWord={onReaderWord}
          onNote={onMarginNote}
          onNotes={openVerseNotes}
        />
        )}
        {<ChapterEnd key={`${book.id}-${ch}`} book={book} ch={ch} chapter={chapter} />}
        {reading ? <PlanGuide reading={reading} /> :
        <nav className="chapter-nav"  aria-label="Chapters">
          <button className="btn" onClick={() => go(-1)} disabled={book.n === 1 && ch === 1}>
            <ChevronLeft /> Previous
          </button>
          <button className="btn" onClick={() => go(1)} disabled={book.n === 66 && ch === book.chapters}>
            Next <ChevronRight />
          </button>
        </nav>}
      </div>

      {showPanel && (
        <aside ref={sidePanelRef} className="side-panel" aria-label="Study panel">
          {noteFor ? (
            <Suspense fallback={<Lines />}><NoteEditor closeRef={closeNote} key={`${noteFor.v}-${noteFor.id ?? ''}`} target={noteFor} onClose={() => setNoteFor(null)} inline /></Suspense>
          ) : (
            <StudyPanel book={book} ch={ch} verse={panelVerse} tab={tab} onTab={switchTab} onWord={onWord} onOpenNote={(n) => setNoteFor({ v: n.v, end: n.end, verses: n.verses, id: n.id })} />
          )}
        </aside>
      )}

      <AnimatePresence>
        {listening && recording && book && (
          <ListenBar
            key="listen"
            tucked={sel.length > 0 || !!textSel}
            book={book}
            ch={ch}
            entry={recording}
            onHeard={(b, c) => void logActs([chapterAct(b, c, 'listen')])}
            onNext={() => {
              if (book.n === 66 && ch === book.chapters) return false;
              go(1);
              return true;
            }}
            onClose={() => setListening(false)}
          />
        )}
        {textSel && !edition.gateway && (
          <SelectionBar key="selbar" ranges={textSel} parts={partMap} chapter={chapter} base={base} onDone={clearTextSel} />
        )}
        {sel.length > 0 && (
          <VerseTools
            key="tools"
            verses={selIds}
            activeVerse={panelVerse}
            hl={hlMap}
            parts={partMap}
            bookmarked={selIds.every((v) => bmSet.has(v))}
            aiEnabled={!!me && me.ai.mode !== 'off'}
            onOnline={() => setBiblePicker('online')}
            edition={edition.id !== 'kjv' && shown.pack ? { pack: shown.pack, short: edition.short, strongs: edition.strongs, credit: shown.online?.credit } : undefined}
            onClose={clearSelection}
            onReference={() => void openTool('reference')}
            onNote={() => {
              const v = selIds[0], end = selIds[selIds.length - 1];
              setNoteFor({ v, end, verses: end - v + 1 === selIds.length ? undefined : selIds });
              clearSelection();
            }}
            onReadNote={noteSet.has(panelVerse) ? () => openVerseNotes(target) : undefined}
            onRelated={() => {
              void logFirst('related');
              void openTool('related');
            }}
            onWords={() => void openTool('words')}
            onPicture={edition.gateway ? undefined : (p) => {
              setPicture(p);
              clearSelection();
            }}
          />
        )}
      </AnimatePresence>

      <Sheet open={tools} title="Study tools" onClose={() => setTools(false)}>
        <div className="add-menu">
          {DOCK.map(({id, label, Icon}) => <button key={id} onClick={() => void openTool(id)}><Icon aria-hidden /> {label}</button>)}
          {edition.strongs && prefs.tools === 'full' && <button aria-pressed={wordsMode} onClick={() => { setWordsMode(!wordsMode); setTools(false); }}>{wordsMode ? 'Stop word lookup' : 'Tap words for meanings'}</button>}
          <button onClick={() => { setTools(false); setBiblePicker('read'); }}>Choose or compare Bibles</button>
        </div>
      </Sheet>
      <ChapterDateSheet open={dateOpen} onClose={() => setDateOpen(false)} date={date} book={book} ch={ch} event={event} />
      <Sheet open={appearance} title="Reading appearance" onClose={() => setAppearance(false)}>
        <div className="stack">
          <div className="small quiet">Your design applies throughout Study Buddy.</div>
          <DesignPicker />
          <CompareLayout />
          <label className="field">Text size · {prefs.textSize}px
            <input type="range" min={14} max={32} value={prefs.textSize} onChange={e => setPrefs({ textSize: Number(e.target.value) })} />
          </label>
          <div className="pick-modes">{(['paragraph','verse'] as const).map(layout =>
            <button key={layout} aria-pressed={prefs.layout === layout} onClick={() => setPrefs({ layout })}>{layout === 'paragraph' ? 'Paragraphs' : 'Verse by verse'}</button>)}</div>
          <label className="check"><input type="checkbox" checked={prefs.readerBar === 'pinned'} onChange={e => setPrefs({ readerBar: e.target.checked ? 'pinned' : 'auto' })} /> Keep tools visible</label>
          <label className="check"><input type="checkbox" checked={prefs.chapterDates} onChange={e => setPrefs({ chapterDates: e.target.checked })} /> Show estimated chapter dates</label>
          <Link to="/settings?tab=appearance">Design, interlinear and animations</Link>
          <Link to="/settings">Font, theme and reading settings</Link>
        </div>
      </Sheet>
      <Sheet open={!!picture} onClose={() => setPicture(null)} title="Verse picture" label={`Picture of ${picture?.ref ?? 'a verse'}`}>
        {picture && <VersePicture text={picture.text} refLabel={picture.ref} />}
      </Sheet>
      {!showPanel && (
        <Sheet open={!!noteFor} onClose={() => { if (closeNote.current) void closeNote.current(); else setNoteFor(null); }} title="Note" label="Write a note">
          {noteFor && <Suspense fallback={<Lines />}><NoteEditor closeRef={closeNote} key={`${noteFor.v}-${noteFor.id ?? ''}`} target={noteFor} onClose={() => setNoteFor(null)} /></Suspense>}
        </Sheet>
      )}
      {!showPanel && (
        <Sheet open={!!panel} onClose={() => setPanel(false)} title="Study panel">
          <StudyPanel book={book} ch={ch} verse={panelVerse} tab={tab} onTab={switchTab} onWord={onWord} onOpenNote={(n) => { setPanel(false); setNoteFor({ v: n.v, end: n.end, verses: n.verses, id: n.id }); }} />
        </Sheet>
      )}
      <Sheet open={!!word} onClose={() => setWord(null)} title={word?.text ?? 'Word'}>
        {word && <WordCard word={word} />}
      </Sheet>
      <Sheet open={popNotes.length > 0} onClose={() => setNotePop(null)} title={popNotes.length > 1 ? `Your ${popNotes.length} notes` : 'Your note'} label={`Your notes on ${book.name} ${ch}:${notePop ?? ''}`} center>
        {notePop && (
          <VerseNotes
            verse={base + notePop}
            notes={popNotes}
            onEdit={(n) => {
              setNotePop(null);
              setNoteFor({ v: n.v, end: n.end, verses: n.verses, id: n.id });
            }}
            onNew={() => {
              setNotePop(null);
              setNoteFor({ v: base + notePop, end: base + notePop });
            }}
          />
        )}
      </Sheet>
      <Sheet open={!!fnote} onClose={() => setFnote(null)} title="Translators' note" center>
        <p className="prose">{fnote}</p>
        <p className="tiny quiet">The 1611 translators printed notes like this in the margin: other possible renderings, or the literal Hebrew or Greek.</p>
      </Sheet>
      <Sheet open={picker} onClose={() => setPicker(false)} title="Go to" wide>
        <ChapterPicker current={book} ch={ch} edition={edition} onPick={target => { setPicker(false); navigate(readerPath(target)); }} />
      </Sheet>
      <Sheet open={!!biblePicker} onClose={() => setBiblePicker(false)} title="Bible and notes">
        <BiblePicker verse={panelVerse} selected={onlineSelection} chapter={!sel.length && !target && !panelAt} online={biblePicker === 'online'} onDone={() => setBiblePicker(false)} />
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------- comparing two Bibles

/** The chapter in two Bibles, verse by verse: side by side on a wide screen, one under the other on a phone. Words that differ are marked in both. */
function CompareText(p: {
  a: Chapter; b?: Chapter; edA: Edition; edB: Pick<Edition, 'name' | 'short' | 'lang'>;
  guide?: { data?: InterlinearPack; error?: string; retry: () => void };
  onWord: (text: string, strongs: string, verse: number) => void;
  loadingB: boolean; errorB?: string; book: Book; ch: number; sel: number[];
  flashStart: number; flashEnd: number;
  hl: Map<number, Highlight>; parts: Map<number, PartMark[]>; bm: Set<number>; noted: Set<number>;
  onVerse: (n: number) => void; onNotes: (n: number) => void; onStop: () => void;
}) {
  const [marks, setMarks] = useState(true);
  const prefs = usePrefs();
  const flipped = !!p.guide && prefs.originalFirst;
  const columns = useMedia('(min-width: 760px)');
  const layout = prefs.compareLayout === 'auto'
    ? (columns && prefs.design !== 'daybreak' ? 'columns' : 'stacked') : prefs.compareLayout;
  function original(id: number) {
    const terms = p.guide?.data?.[id];
    if (!terms) return <span className="quiet tiny" lang="en">{p.loadingB ? '…' : 'No word data'}</span>;
    return <span className="word-line" dir={p.book.t === 'OT' ? 'rtl' : 'ltr'}>
      {terms.map(([word, reading, gloss, strong], i) => {
        const item = <>
          <bdi>{word}</bdi>
          {prefs.transliteration && <small lang="und-Latn" dir="ltr">{reading}</small>}
          {prefs.glosses && <small lang="en" dir="ltr">{gloss}</small>}
        </>;
        return strong ? <button type="button" className="term" key={i} title={strong}
          onClick={() => p.onWord(word, strong, id === base ? base + 1 : id)}>{item}</button>
          : <span className="term" key={i}>{item}</span>;
      })}
    </span>;
  }
  const base = vid(p.book.n, p.ch, 0);
  const rows = useMemo(() => {
    const n = Math.max(p.a.v.length, p.b?.v.length ?? 0);
    return Array.from({ length: n }, (_, i) => {
      // The first Bible's verse is kept exactly as the reader draws it, so a selection in it gives
      // the same offsets as in the plain reader and part highlights land on the same words.
      const ta = p.a.v[i] ? rawText(p.a.v[i].t) : '';
      const tb = p.b?.v[i] ? verseText(p.b.v[i]) : '';
      // Where a Bible has no words for the verse, it says why ("The BSB leaves this verse out.").
      return { n: i + 1, ta, tb, xa: p.a.v[i]?.x, xb: p.b?.v[i]?.x, d: p.b && ta.trim() && tb ? diffWords(ta, tb) : null };
    });
  }, [p.a, p.b]);
  const differ = rows.filter(r => r.d ? !r.d.same : !!r.ta.trim() !== !!r.tb.trim()).length;
  const plain = (t: Token[] | undefined) => (t ? t.map(tokenText).join('').replace(/\s+/g, ' ').trim() : '');
  const extras = (key: 'd' | 'post') => {
    const ta = plain(p.a[key]);
    const tb = plain(p.b?.[key]);
    if (!ta && !tb && !(p.guide?.data?.[base] && key === 'd')) return null;
    const d = ta && tb ? diffWords(ta, tb) : null;
    return (
      <div className={`compare-row compare-extra ${key === 'd' ? 'psalm-title' : 'post'}`}>
        <p className="compare-a" lang={p.edA.lang}>{ta ? <MarkedText text={ta} diff={marks ? d?.a : undefined} /> : <span className="quiet">Not in the {p.edA.short}</span>}</p>
        <p className="compare-b" lang={p.edB.lang}>
          <span className="compare-tag" aria-hidden>{p.edB.short}</span>
          <span className="sr-only">{p.edB.short}: </span>
          {p.guide ? (key === 'd' && p.guide.data?.[base] ? original(base) : null) : p.b ? (tb ? <MarkedText text={tb} diff={marks ? d?.b : undefined} /> : <span className="quiet">Not in the {p.edB.short}</span>) : <span className="quiet">…</span>}
        </p>
      </div>
    );
  };
  return (
    <article key={`${base}-${p.edA.id}-${p.edB.short}-${flipped}`} className={`scripture compare parallel-${layout}${flipped ? ' original-first' : ''}`} aria-label={`${p.book.name} ${p.ch} in the ${p.edA.name} and the ${p.edB.name}`}>
      <div className="compare-head">
        <span className="compare-cols" aria-hidden>
          <b>{p.edA.short}</b>
          <b>{p.edB.short}</b>
        </span>
        <span className={p.guide?.data ? 'tiny quiet guide-help' : 'tiny quiet'}>
          {p.guide?.data ? 'Select a word for its Strong’s entry.' : p.b ? (differ ? `${differ} of ${rows.length} verses differ` : 'Every verse reads the same') : p.errorB ? `The ${p.edB.short} could not be opened: ${p.errorB}` : p.loadingB ? `Opening the ${p.edB.short}…` : `The ${p.edB.short} does not print this chapter.`}
        </span>
        <span className="row wrap" style={{ gap: 6 }}>
          {p.guide?.error && <button className="btn small" onClick={p.guide.retry}>Retry</button>}
          {p.guide?.data && <>
            <button className="btn small" aria-pressed={prefs.glosses} onClick={() => setPrefs({ glosses: !prefs.glosses })}>Meanings</button>
            <button className="btn small" aria-pressed={prefs.transliteration} onClick={() => setPrefs({ transliteration: !prefs.transliteration })}>Transliteration</button>
          </>}
          {p.b && <button type="button" className="btn small" aria-pressed={marks} onClick={() => setMarks(!marks)}>{marks ? 'Hide differences' : 'Show differences'}</button>}
          <button type="button" className="btn small" onClick={p.onStop}>Stop comparing</button>
        </span>
      </div>
      {extras('d')}
      {rows.map((r) => {
        const id = base + r.n;
        const h = p.hl.get(id);
        const parts = p.parts.get(id);
        const placed = parts?.length && r.ta ? placeParts(r.ta, parts) : null;
        const said = [h?.color ? `highlighted ${h.color}` : '', h?.underline ? 'underlined' : '', parts?.length ? 'part highlighted' : '', p.bm.has(id) ? 'bookmarked' : '', p.noted.has(id) ? 'has a note' : ''].filter(Boolean);
        return (
          <div
            key={r.n}
            id={`v${r.n}`}
            className={`compare-row ${r.n >= p.flashStart && r.n <= p.flashEnd ? 'flash' : ''} ${p.sel.includes(r.n) ? 'sel' : ''} ${r.d && !r.d.same ? 'differs' : ''}`}
          >
            {/* Keep the first Bible's offsets intact for partial highlights. Original-language
                buttons are siblings, never interactive descendants of another button. */}
            <p className="compare-a" lang={p.edA.lang} role="button" tabIndex={0} aria-pressed={p.sel.includes(r.n)}
              onClick={e => !(e.target as HTMLElement).closest('.note-mark') && !window.getSelection()?.toString() && p.onVerse(r.n)}
              onKeyDown={e => {
                if ((e.target as HTMLElement).closest('.note-mark')) return;
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onVerse(r.n); }
              }}>
              <span className={['verse', h?.color ? `hl-${h.color}` : '', h?.underline ? 'ul' : ''].filter(Boolean).join(' ')} data-v={r.n}>
                <sup className="vnum">{r.n}</sup>
                <VerseMarks n={r.n} bm={p.bm.has(id)} noted={p.noted.has(id)} onNotes={p.onNotes} />
                {r.ta ? <MarkedText text={r.ta} diff={marks ? r.d?.a : undefined} parts={placed?.placed} /> : <span className="quiet">{r.xa ?? `Not in the ${p.edA.short}`}</span>}
                {!!placed?.lost && <span className="part-lost" title="Part of this verse is marked in another Bible, where the words read differently" aria-hidden>◦</span>}
                {said.length > 0 && <span className="sr-only">{` (${said.join(', ')})`}</span>}
              </span>
            </p>
            <p className="compare-b" lang={p.edB.lang} onClick={() => !p.guide && !window.getSelection()?.toString() && p.onVerse(r.n)}>
              <span className="compare-tag" aria-hidden>{p.edB.short}</span>
              <span className="sr-only">{p.edB.short}: </span>
              {p.guide ? original(id) : p.b ? (r.tb ? <MarkedText text={r.tb} diff={marks ? r.d?.b : undefined} /> : <span className="quiet">{r.xb ?? `Not in the ${p.edB.short}`}</span>) : <span className="quiet">…</span>}
            </p>
          </div>
        );
      })}
      {extras('post')}
      {p.guide && <details className="guide-credit tiny quiet">
        <summary>About the {p.edB.name}</summary>
        <p>These English glosses explain individual words. Read the full translation for context.
          {' '}<a href="https://STEPBible.github.io/STEPBible-Data/" target="_blank" rel="noreferrer">STEPBible.org, Tyndale House, Cambridge</a>
          {' '}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.
          {' '}{p.book.t === 'OT' ? 'TAHOT Hebrew and Aramaic (Leningrad, Qere and restored parallels).' : 'TAGNT traditional readings marked K, in STEP order.'}
          {' '}Grouped by verse with simplified tags and punctuation.</p>
      </details>}
    </article>
  );
}

/** Where each part highlight sits in a verse's text, oldest first so the newest colour wins; and how many could not be placed. */
function placeParts(text: string, parts: PartMark[]): { placed: { a: number; b: number; m: PartMark }[]; lost: number } {
  const placed: { a: number; b: number; m: PartMark }[] = [];
  let lost = 0;
  for (const m of [...parts].sort((x, y) => (x.createdAt ?? 0) - (y.createdAt ?? 0))) {
    const at = placePart(text, m);
    if (at && at[1] > at[0]) placed.push({ a: at[0], b: at[1], m });
    else lost++;
  }
  return { placed, lost };
}

/** Text with the words that differ marked and part highlights drawn over it. Draws every character of the text, so offsets in it stay true. */
function MarkedText({ text, diff, parts }: { text: string; diff?: DiffPart[]; parts?: { a: number; b: number; m: PartMark }[] }) {
  const changed: [number, number][] = [];
  if (diff) {
    // diffWords drops leading spaces; count from where its words begin.
    let pos = text.length - text.trimStart().length;
    for (const d of diff) {
      const core = d.text.trimEnd().length;
      if (d.changed) changed.push([pos, pos + core]);
      pos += d.text.length;
    }
  }
  if (!changed.length && !parts?.length) return <>{text}</>;
  const cuts = new Set([0, text.length]);
  for (const [a, b] of changed) cuts.add(a).add(b);
  for (const x of parts ?? []) cuts.add(x.a).add(x.b);
  const edges = [...cuts].filter((x) => x >= 0 && x <= text.length).sort((x, y) => x - y);
  const out: ReactNode[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    let node: ReactNode = text.slice(a, b);
    if (changed.some(([x, y]) => x <= a && y >= b)) node = <mark className="diff">{node}</mark>;
    let color: string | null | undefined;
    let underline = false;
    for (const x of parts ?? []) {
      if (x.a <= a && x.b >= b) {
        if (x.m.color) color = x.m.color;
        if (x.m.underline) underline = true;
      }
    }
    if (color || underline) node = <mark className={`part ${color ? `hl-${color}` : ''} ${underline ? 'ul' : ''}`}>{node}</mark>;
    out.push(<Fragment key={i}>{node}</Fragment>);
  }
  return <>{out}</>;
}

// ---------------------------------------------------------------- the reader's tools, docked with the text

/** The study panel tabs the reader's tool row opens, in the order a reader reaches for them. */
const DOCK: { id: PanelTab; label: string; Icon: typeof Network }[] = [
  { id: 'reference', label: 'Reference', Icon: ScrollText },
  { id: 'related', label: 'Related', Icon: Network },
  { id: 'notes', label: 'My notes', Icon: NotebookPen },
  { id: 'words', label: 'Words', Icon: Languages },
  { id: 'topics', label: 'Topics', Icon: Tags },
  { id: 'places', label: 'Places', Icon: MapPin },
  { id: 'intro', label: 'Book', Icon: BookOpen },
];

/** How long the tools wait, untouched, before they tuck away. */
const IDLE_MS = 4000;
/** Near the top of the chapter the tools always show: there is nothing under them to read yet. */
const TOP_ZONE = 160;

/**
 * Keeps the reader's tools with the text, and tucks them away while you read: after a few quiet seconds,
 * or as soon as you scroll on down. Scrolling back up, tapping the tab that stays, or moving focus into
 * them with the keyboard brings them back. Nothing hides while the pointer rests on them, while one of
 * them has focus, or while something is open over the reader.
 */
function useAutoHide(ref: RefObject<HTMLElement | null>, on: boolean, hold: boolean): [boolean, () => void] {
  const [hidden, setHidden] = useState(false);
  const over = useRef(false);
  const show = useCallback(() => setHidden(false), []);
  useEffect(() => {
    if (!on) setHidden(false);
  }, [on]);
  // Whether the mouse rests on the tools, followed all the time, even while a sheet holds them in place.
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') over.current = true;
    };
    const leave = () => {
      over.current = false;
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    return () => {
      over.current = false;
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
    };
  }, [on, ref]);
  // The quiet timer, started again by anything done in the tools.
  useEffect(() => {
    if (!on || hidden || hold) return;
    const el = ref.current;
    let t: ReturnType<typeof setTimeout>;
    const arm = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (window.scrollY < TOP_ZONE || over.current || el?.contains(document.activeElement)) return arm();
        setHidden(true);
      }, IDLE_MS);
    };
    arm();
    el?.addEventListener('pointerleave', arm);
    el?.addEventListener('pointerdown', arm);
    el?.addEventListener('focusin', arm);
    return () => {
      clearTimeout(t);
      el?.removeEventListener('pointerleave', arm);
      el?.removeEventListener('pointerdown', arm);
      el?.removeEventListener('focusin', arm);
    };
  }, [on, hidden, hold, ref]);
  // Down hides, up shows. Small wobbles of a finger do neither.
  useEffect(() => {
    if (!on) return;
    let anchor = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < TOP_ZONE) {
        setHidden(false);
        anchor = y;
      } else if (y - anchor > 32) {
        if (!hold && !over.current && !ref.current?.contains(document.activeElement)) setHidden(true);
        anchor = y;
      } else if (anchor - y > 32) {
        setHidden(false);
        anchor = y;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [on, hold, ref]);
  return [hidden, show];
}

/** The small marks after a verse number: a bookmark, and a note you can tap to read. */
function VerseMarks({ n, bm, noted, onNotes }: { n: number; bm: boolean; noted: boolean; onNotes: (n: number) => void }) {
  if (!bm && !noted) return null;
  return (
    <span className="marks">
      {bm && <svg aria-hidden viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12v18l-6-4-6 4z" /></svg>}
      {noted && (
        // A tap target for fingers and mice. A verse is itself a button, and a button inside it would confuse
        // screen readers and keyboards, so they reach the note from the verse's tools instead (My note).
        <span
          className="note-mark"
          aria-hidden
          title="Read your note"
          onClick={(e) => {
            e.stopPropagation();
            onNotes(n);
          }}
        >
          <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
        </span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------- the text itself

interface TextProps {
  chapter: Chapter; book: Book; ch: number; layout: 'paragraph' | 'verse'; redLetters: boolean; sel: number[];
  flashStart: number; flashEnd: number;
  hl: Map<number, Highlight>; parts: Map<number, PartMark[]>; bm: Set<number>; noted: Set<number>; wordsMode: boolean; edition: Edition;
  onVerse: (n: number) => void; onWord: (text: string, strongs: string | undefined, verse: number) => void; onNote: (note: string, n?: number) => void;
  /** Opens your notes on a verse, from the note mark beside it. */
  onNotes: (n: number) => void;
}

const ChapterText = memo(function ChapterText(p: TextProps) {
  const base = vid(p.book.n, p.ch, 0);
  const { reduce, duration } = useMotionSettings('animateChapters');
  const verses = p.chapter.v.map((v, i) => {
    const n = i + 1;
    const id = base + n;
    const h = p.hl.get(id);
    const cls = ['verse', n >= p.flashStart && n <= p.flashEnd ? 'flash' : '', h?.color ? `hl-${h.color}` : '', h?.underline ? 'ul' : '', p.sel.includes(n) ? 'sel' : '', p.parts.get(id)?.length ? 'has-parts' : ''].filter(Boolean).join(' ');
    const notes = notesByToken(v.f);
    const openMarginNote = (note: string) => p.onNote(note, n);
    const parts = p.parts.get(id);
    const seg = parts?.length ? segmentTokens(v.t, parts) : null;
    const lost = !!seg?.unplaced.length;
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
          onClick={(e) => {
            const w = (e.target as HTMLElement).closest('.w.tagged') as HTMLElement | null;
            if (p.wordsMode && w) return p.onWord(w.textContent ?? '', w.dataset.s, id);
            if ((e.target as HTMLElement).closest('.fn, .note-mark')) return;
            if (window.getSelection()?.toString()) return;
            p.onVerse(n);
          }}
          onKeyDown={(e) => {
            // A margin-note or note-mark button inside the verse handles its own Enter and Space.
            if ((e.target as HTMLElement).closest('.fn, .note-mark')) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              p.onVerse(n);
            }
          }}
        >
          {n === 1 && p.layout === 'paragraph' ? <><span className="chapter-num" aria-hidden>{p.ch}</span><span className="sr-only">1 </span></> : <sup className="vnum">{n}</sup>}
          {v.o && <sup className="vnum-own" title={`Numbered ${v.o} in the ${p.edition.name}`}><span className="sr-only">(the {p.edition.short}’s {v.o})</span><span aria-hidden>{v.o}</span></sup>}
          <VerseMarks n={n} bm={p.bm.has(id)} noted={p.noted.has(id)} onNotes={p.onNotes} />
          {v.t.map((t, ti) => (
            <TokenView key={ti} t={t} red={p.redLetters} after={notes.get(ti)} onNote={openMarginNote} segs={seg?.pieces[ti]} />
          ))}
          {v.x && (
            <span className="verse-missing">
              {v.x}
              {[...notes.values()].flat().map((note, i) => (
                <button key={i} type="button" className="fn" aria-label={`Translators' note: ${note}`} onClick={() => openMarginNote(note)}>†</button>
              ))}
            </span>
          )}
          {lost && <span className="part-lost" title="Part of this verse is marked in another Bible, where the words read differently" aria-hidden>◦</span>}
          {/* The verse's own words are its name for screen readers; its marks are read after them. */}
          {(h?.color || h?.underline || p.bm.has(id) || p.noted.has(id) || parts?.length) && (
            <span className="sr-only">{`(${[h?.color ? `highlighted ${h.color}` : '', h?.underline ? 'underlined' : '', parts?.length ? 'part highlighted' : '', p.bm.has(id) ? 'bookmarked' : '', p.noted.has(id) ? 'has a note' : ''].filter(Boolean).join(', ')})`}</span>
          )}{' '}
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
      key={`${p.book.id}-${p.ch}-${p.edition.id}`}
      className={`scripture ${p.layout === 'verse' ? 'by-verse' : ''} ${p.redLetters ? '' : 'no-red'} ed-${p.edition.id}`}
      initial={reduce ? false : { opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: duration(0.2) }}
      aria-label={`${p.book.name} chapter ${p.ch}`}
      lang={p.edition.lang}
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

/** A token's text, split into the pieces that highlights on part of the verse cover. */
function Pieces({ text, segs }: { text: string; segs?: Segment[] }) {
  if (!segs || (segs.length === 1 && !segs[0].color && !segs[0].underline)) return <>{text}</>;
  return (
    <>
      {segs.map((g, i) =>
        g.color || g.underline ? <mark key={i} className={`part ${g.color ? `hl-${g.color}` : ''} ${g.underline ? 'ul' : ''}`}>{g.text}</mark> : g.text,
      )}
    </>
  );
}

function TokenView({ t, red, after, onNote, segs }: { t: Token; red: boolean; after?: string[]; onNote?: (n: string) => void; segs?: Segment[] }) {
  const mark = after?.length ? (
    <>
      {after.map((note, i) => (
        <button key={i} type="button" className="fn" aria-label={`Translators' note: ${note}`} onClick={() => onNote?.(note)}>†</button>
      ))}
    </>
  ) : null;
  if (typeof t === 'string') return <><Pieces text={t} segs={segs} />{mark}</>;
  const [text, strongs, flags] = t;
  const cls = ['w', strongs ? 'tagged' : '', flags & FLAG_WJ && red ? 'wj' : '', flags & FLAG_ADD ? 'add' : '', flags & FLAG_ND ? 'nd' : ''].filter(Boolean).join(' ');
  if (cls === 'w') return <><Pieces text={text} segs={segs} />{mark}</>;
  return (
    <>
      <span className={cls} data-s={strongs || undefined}><Pieces text={text} segs={segs} /></span>
      {mark}
    </>
  );
}

// ---------------------------------------------------------------- book and chapter picker

function ChapterPicker({ current, ch, edition, onPick }: { current: Book; ch: number; edition: Edition; onPick: (target: number | Passage) => void }) {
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
            <button key={i} className={`${book.id === current.id && i + 1 === ch ? 'current' : ''} ${map?.[book.id]?.[i] ? 'is-read' : ''}`} onClick={() => onPick(vid(book.n, i + 1, 0))}
              aria-label={`Chapter ${i + 1}${map?.[book.id]?.[i] ? ', read' : ''}`}>{i + 1}</button>
          ))}
        </div>
      </div>
    );
  const match = (b: Book) => !q || b.name.toLowerCase().startsWith(q.toLowerCase()) || b.aliases.some((a) => a.startsWith(q.toLowerCase().replace(/\s+/g, '')));
  const list = BOOKS.filter(match);
  const passage = parseRef(q);
  const jump = () => {
    if (passage) onPick(passage);
  };
  const groups = [...new Set(list.map((b) => `${b.t}|${b.group}`))];
  return (
    <div>
      <input className="input" placeholder="Book or reference, e.g. John 3:16" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a book"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && passage) return jump();
          if (e.key === 'Enter' && list[0]) (list[0].chapters === 1 ? onPick(vid(list[0].n, 1, 0)) : setBook(list[0]));
        }}
      />
      {passage && <button className="btn primary mt" onClick={jump}>Open {formatPassage(passage)}</button>}
      {q.trim() && !list.length && !passage && (
        <Link className="btn mt" to={`/studies/apocrypha?q=${encodeURIComponent(q)}`}>
          Search the Apocrypha &amp; other writings · Study only
        </Link>
      )}
      {groups.map(g => {
        const [t, name] = g.split('|');
        return (
          <div key={g}>
            <p className="group-label">{t === 'OT' ? 'Old Testament' : 'New Testament'} · {name}</p>
            <div className="picker-books">
              {list.filter((b) => `${b.t}|${b.group}` === g).map((b) => (
                <button key={b.id} className={`${b.id === current.id ? 'current' : ''} ${finished?.has(b.id) ? 'is-done' : map?.[b.id]?.some(Boolean) ? 'is-started' : ''}`}
                  onClick={() => (b.chapters === 1 ? onPick(vid(b.n, 1, 0)) : setBook(b))} aria-label={`${b.name}${finished?.has(b.id) ? ', finished' : ''}`}>{b.name}</button>
              ))}
            </div>
          </div>
        );
      })}
      {edition.apocrypha && !q.trim() && <Link className="btn mt" to="/studies/apocrypha">Apocrypha · Study only</Link>}
    </div>
  );
}

export { formatPassage, readerPath, vVerse };

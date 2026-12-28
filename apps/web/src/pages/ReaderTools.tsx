import { useMotionSettings } from '../lib/motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import {
  Ellipsis, Bookmark, Image as ImageIcon, HandHeart, Copy, Flag, NotebookPen, Share2, Sparkles, Trash2, Underline, X, Network, Languages, StickyNote, ScrollText, Globe,
} from 'lucide-react';
import { HIGHLIGHT_COLORS, formatSelection, selectedPassages, editionById, partId, partsOverlapping, rawText, type Chapter, type PartMark, type NoteRange, noteReference, noteOverlaps, formatVerse, newId, readerPath, vBook, vChapter, vVerse, type BiblePack, type Book, type StrongsEntry } from '@sb/shared';
import { bibleNow, passageVerses, relatedVerses, strongsEntry, useContent, verseTextOf } from '../lib/library';
import { deleteRecord, getRecord, putRecord, useCollection, useRecord } from '../lib/sync';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Lines, RefText, Tabs, toast, useMedia } from '../components/ui';
import { useAsk } from './Ask';
import { useSession } from '../lib/session';
import type { Highlight } from './Reader';
import { VerseTopics } from '../components/Dictionary';
import { ReferenceNotes } from './ReferenceNotes';
import { PlacesTab } from './Places';
import { logFirst, logWords } from '../lib/game';
import type { TextRange } from '../lib/selection';

export interface Note extends NoteRange { html: string; text: string; tags?: string[]; followup?: string | null; createdAt: number; _conflict?: { data: Note; updatedAt: number } }

const COLOR_NAMES: Record<string, string> = { sun: 'Sun', leaf: 'Leaf', sky: 'Sky', rose: 'Rose', plum: 'Plum', clay: 'Clay' };

// ---------------------------------------------------------------- the verse tool bar

export function VerseTools(props: {
  verses: number[]; activeVerse: number; hl: Map<number, Highlight>; bookmarked: boolean; aiEnabled: boolean;
  /** Highlights on part of a verse, by verse. */
  parts?: Map<number, PartMark[]>;
  onOnline: () => void;
  onClose: () => void; onNote: () => void; onReference: () => void; onRelated: () => void; onWords: () => void;
  /** Opens the notes already written on the picked verse, when it has any. */
  onReadNote?: () => void;
  /** Make a picture of the verses: their words and their reference with the Bible's short name. */
  onPicture?: (p: { text: string; ref: string }) => void;
  /** The Bible on screen, when it is not the KJV: copy and share use its text and name. Word meanings need the KJV's Strong's numbers. */
  edition?: { pack: BiblePack; short: string; strongs: boolean; credit?: string };
}) {
  const { verses, activeVerse, hl } = props;
  const { reduce, spring } = useMotionSettings('animatePanels');
  const wide = useMedia('(min-width: 1024px)');
  const ask = useAsk();
  const navigate = useNavigate();
  const ref = formatSelection(verses);
  const [more, setMore] = useState(false);
  const [tooTall, setTooTall] = useState(false);
  const [folded, setFolded] = useState(false);
  const all = verses.map((v) => hl.get(v));
  const color = all.every((h) => h?.color && h.color === all[0]?.color) ? all[0]?.color : null;
  const underlined = all.every((h) => h?.underline);
  const tray = useRef<HTMLDivElement>(null);
  const selected = verses.join(',');
  useEffect(() => {
    const box = tray.current;
    const reader = document.querySelector('.reader');
    if (!box || !reader) return;
    const position = () => {
      const r = reader.getBoundingClientRect();
      if (wide) {
        box.style.left = `${r.left + r.width / 2}px`;
        box.style.maxWidth = `${r.width - 20}px`;
      } else {
        box.style.removeProperty('left');
        box.style.removeProperty('max-width');
      }
      const last = document.getElementById(`v${vVerse(activeVerse)}`);
      if (!last) return;
      const rect = last.getBoundingClientRect();
      const bottom = window.innerHeight - parseFloat(getComputedStyle(box).bottom) - box.offsetHeight - 12;
      const top = (document.querySelector('.reader-tools:not(.is-hidden)')?.getBoundingClientRect().bottom ?? 56) + 8;
      if (!folded) setTooTall(rect.height > bottom - top);
      if (rect.bottom > bottom && rect.top > top) window.scrollBy(0, Math.min(rect.bottom - bottom, rect.top - top));
    };
    const observer = new ResizeObserver(position);
    observer.observe(reader);
    observer.observe(box);
    window.addEventListener('resize', position);
    return () => { observer.disconnect(); window.removeEventListener('resize', position); };
  }, [wide, selected, activeVerse, folded]);

  async function setHighlight(patch: Partial<Highlight>) {
    const before = verses.map((v) => [v, hl.get(v)] as const);
    for (const v of verses) {
      const cur = hl.get(v) ?? { v };
      const next = { ...cur, ...patch, v };
      if (!next.color && !next.underline) await deleteRecord('highlights', String(v));
      else await putRecord('highlights', String(v), next);
    }
    if (patch.color || patch.underline) void logFirst('highlight');
    if (patch.color === null || patch.underline === false) {
      toast('Mark removed.', {
        label: 'Undo',
        run: () => before.forEach(([v, h]) => (h ? void putRecord('highlights', String(v), h) : undefined)),
      });
    }
  }
  const partMarks = verses.flatMap((v) => props.parts?.get(v) ?? []);
  async function clearParts() {
    for (const m of partMarks) await deleteRecord('highlights', partId(m));
    toast(partMarks.length === 1 ? 'Marked words cleared.' : `${partMarks.length} marked words cleared.`, {
      label: 'Undo',
      run: () => partMarks.forEach((m) => void putRecord('highlights', partId(m), m)),
    });
  }
  async function toggleBookmark() {
    for (const v of verses) {
      if (props.bookmarked) await deleteRecord('bookmarks', String(v));
      else await putRecord('bookmarks', String(v), { v, createdAt: Date.now() });
    }
    if (!props.bookmarked) void logFirst('bookmark');
    toast(props.bookmarked ? 'Bookmark removed.' : `Bookmarked ${ref}.`);
  }
  function words() {
    const b = bibleNow();
    if (!b) return '';
    const from = props.edition?.pack ?? b;
    return selectedPassages(verses).map(run => passageVerses(from, run).map(v => v.text).join(' ')).join(' … ');
  }
  const text = () => `${words()}\n${ref} ${props.edition?.short ?? 'KJV'}` + (props.edition?.credit ? '\n' + props.edition.credit : '');
  async function copy(withLink = false) {
    try {
      const link = withLink ? `\n${location.origin}${readerPath(verses[0])}` : '';
      await navigator.clipboard.writeText(text() + link);
      toast(withLink ? 'Copied with a link.' : 'Copied.');
      props.onClose();
    } catch {
      toast('Copy failed. Allow clipboard access or use Share.');
    }
  }
  async function share() {
    const url = `${location.origin}${readerPath(verses[0])}`;
    if (navigator.share) await navigator.share({ title: ref, text: text(), url }).catch(() => undefined);
    else await copy(true);
  }
  async function followUp() {
    const id = newId();
    await putRecord('followups', id, { text: `Look into ${ref}`, ref, done: false, createdAt: Date.now() });
    void logFirst('later');
    toast('Saved for later on Home.', { label: 'Undo', run: () => void deleteRecord('followups', id) });
  }

  return (
    <motion.div
      className="tools"
      role="toolbar"
      aria-label={`Tools for ${ref}`}
      ref={tray}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      transition={spring(520, 40)}
    >
      <div className="row between">
        <span className="ref grow">{tooTall && verses.length === 1 ? formatVerse(activeVerse, 'short') : ref}</span>
        {!folded && (
          <button className="btn small ghost" onClick={props.onReference} aria-label={`Reference for ${formatVerse(activeVerse)}`}>
            <ScrollText aria-hidden />{!tooTall && 'Reference'}
          </button>
        )}
        {(tooTall || folded) && <button className="btn small ghost" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
          {folded ? 'Show tools' : 'Hide tools'}
        </button>}
        <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={props.onClose} aria-label="Close tools">
          <X size={18} />
        </button>
      </div>
      {!folded && <>
      <div className="tools-row" role="group" aria-label="Highlighters">
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c}
            className={`swatch ${color === c ? 'on' : ''}`}
            style={{ background: `var(--hl-${c})` }}
            aria-label={`${COLOR_NAMES[c]} highlighter${color === c ? ', on. Tap to remove' : ''}`}
            aria-pressed={color === c}
            onClick={() => void setHighlight({ color: color === c ? null : c })}
          />
        ))}
        <button className={`tool ${underlined ? 'on' : ''}`} aria-pressed={underlined} onClick={() => void setHighlight({ underline: !underlined })}>
          <Underline aria-hidden />Underline
        </button>
        {partMarks.length > 0 && (
          <button className="tool" onClick={() => void clearParts()}><Trash2 aria-hidden />Clear marked words</button>
        )}
      </div>
      <div className="tools-row wrap" role="group" aria-label="Markers">

        <button className="tool" onClick={props.onNote}><NotebookPen aria-hidden />{props.onReadNote ? 'New note' : 'Note'}</button>
        <button className={`tool ${props.bookmarked ? 'on' : ''}`} aria-pressed={props.bookmarked} onClick={() => void toggleBookmark()}><Bookmark aria-hidden />Bookmark</button>
        <button className="tool" onClick={() => void copy()}><Copy aria-hidden />Copy</button>
        <button className="tool" onClick={props.onOnline}><Globe aria-hidden />Versions</button>
        {!wide && <button className="tool" aria-expanded={more} onClick={() => setMore(!more)}><Ellipsis aria-hidden />{more ? 'Less' : 'More'}</button>}
        {(wide || more) && <>
        {props.onReadNote && <button className="tool" onClick={props.onReadNote}><StickyNote aria-hidden />My note</button>}
        <button className="tool" onClick={props.onRelated}><Network aria-hidden />Related</button>
        {(props.edition?.strongs ?? true) && <button className="tool" onClick={props.onWords}><Languages aria-hidden />Words</button>}
        <button className="tool" onClick={() => void share()}><Share2 aria-hidden />Share</button>
        {props.onPicture && <button className="tool" onClick={() => props.onPicture!({ text: words(), ref: `${ref} ${props.edition?.short ?? 'KJV'}` })}><ImageIcon aria-hidden />Picture</button>}
        <button className="tool" onClick={() => void followUp()}><Flag aria-hidden />Later</button>
        <button className="tool" onClick={() => navigate(`/me/prayers?verse=${verses[0]}`)}><HandHeart aria-hidden />Pray</button>
        {props.aiEnabled && (
          <button className="tool" onClick={() => ask.open({ ref, mode: 'explain' })}><Sparkles aria-hidden />Ask</button>
        )}
        </>}
      </div>
      </>}
    </motion.div>
  );
}

// ---------------------------------------------------------------- highlighting part of a verse

/** Shown while words are selected in the reader: highlighters and an underline for just those words. */
export function SelectionBar({ ranges, parts, chapter, base, onDone }: {
  ranges: TextRange[]; parts: Map<number, PartMark[]>; chapter: Chapter; base: number; onDone: () => void;
}) {
  const { reduce, spring } = useMotionSettings('animatePanels');
  const words = ranges.map((r) => r.text).join(' … ');
  const label = words.length > 48 ? `${words.slice(0, 46).trimEnd()}…` : words;
  const textOf = (v: number) => rawText(chapter.v[v - base - 1]?.t ?? []);
  const touching = ranges.flatMap((r) => partsOverlapping(textOf(r.v), parts.get(r.v) ?? [], r.from, r.to));

  async function mark(patch: { color?: string; underline?: boolean }) {
    const now = Date.now();
    for (const r of ranges) {
      const id = partId(r);
      const same = (parts.get(r.v) ?? []).find((m) => partId(m) === id);
      await putRecord('highlights', id, { ...(same ?? {}), v: r.v, from: r.from, to: r.to, text: r.text, ...patch, createdAt: now });
    }
    void logFirst('highlight');
    onDone();
  }
  async function remove() {
    const gone = [...new Map(touching.map((m) => [partId(m), m])).values()];
    for (const m of gone) await deleteRecord('highlights', partId(m));
    toast(gone.length === 1 ? 'Mark removed.' : `${gone.length} marks removed.`, {
      label: 'Undo',
      run: () => gone.forEach((m) => void putRecord('highlights', partId(m), m)),
    });
    onDone();
  }

  return (
    <motion.div
      className="tools selection-bar"
      role="toolbar"
      aria-label={`Mark the words “${label}”`}
      onMouseDown={(e) => e.preventDefault()}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      transition={spring(520, 40)}
    >
      <div className="row between">
        <span className="ref">“{label}”</span>
        <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={onDone} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <div className="tools-row wrap" role="group" aria-label="Highlighters for these words">
        {HIGHLIGHT_COLORS.map((c) => (
          <button key={c} className="swatch" style={{ background: `var(--hl-${c})` }} aria-label={`${COLOR_NAMES[c]} highlighter`} onClick={() => void mark({ color: c })} />
        ))}
        <button className="tool" onClick={() => void mark({ underline: true })}><Underline aria-hidden />Underline</button>
        {touching.length > 0 && <button className="tool" onClick={() => void remove()}><Trash2 aria-hidden />Remove</button>}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------- your notes on a verse, read without editing

/** Tags a note may use when it is shown read-only. Anything else is unwrapped to its text; every attribute is dropped but a web link's address. */
const NOTE_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'H3', 'BLOCKQUOTE', 'CODE', 'PRE', 'A', 'HR']);

/** A note's formatted text as safe HTML: the note editor's own tags, nothing that runs or loads. */
export function safeNoteHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const clean = (el: Element) => {
    for (const child of [...el.children]) {
      clean(child);
      if (!NOTE_TAGS.has(child.tagName)) {
        if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE'].includes(child.tagName)) child.remove();
        else child.replaceWith(...child.childNodes);
        continue;
      }
      const href = child.tagName === 'A' ? child.getAttribute('href') : null;
      for (const a of [...child.attributes]) child.removeAttribute(a.name);
      if (href && /^https?:\/\//i.test(href)) {
        child.setAttribute('href', href);
        child.setAttribute('target', '_blank');
        child.setAttribute('rel', 'noopener noreferrer');
      }
    }
  };
  clean(doc.body);
  return doc.body.innerHTML;
}

/** What opens when the note mark beside a verse is tapped: the verse pinned on top and every note you wrote on it, to read, and a button to edit each. */
export function VerseNotes({ verse, notes, onEdit, onNew }: { verse: number; notes: (Note & { id: string })[]; onEdit: (n: Note & { id: string }) => void; onNew: () => void }) {
  const b = bibleNow();
  const text = b ? verseTextOf(b, verse) : '';
  return (
    <div className="verse-notes">
      <blockquote className="pinned" aria-label={`The verse: ${formatVerse(verse)}`}>
        <span className="ref">{formatVerse(verse)}</span>
        {text}
      </blockquote>
      {notes.map((n) => (
        <article key={n.id} className="verse-note" aria-label={`Note on ${noteReference(n)}`}>
          {(n.end ?? n.v) !== n.v && <p className="tiny quiet verse-note-ref">On {noteReference(n)}</p>}
          {n.html ? <div className="prose" dangerouslySetInnerHTML={{ __html: safeNoteHtml(n.html) }} /> : <p className="prose">{n.text}</p>}
          {!!n.tags?.length && <p className="word-list">{n.tags.map((t) => <span key={t} className="chip">{t}</span>)}</p>}
          <div className="row between verse-note-foot">
            <span className="tiny quiet">{n.followup ? 'Following up later. ' : ''}Written {new Date(n.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            <button type="button" className="btn small" onClick={() => onEdit(n)}><NotebookPen aria-hidden /> Edit</button>
          </div>
        </article>
      ))}
      <button type="button" className="btn ghost small" onClick={onNew}>Add another note</button>
    </div>
  );
}

// ---------------------------------------------------------------- word card

export function WordCard({ word }: { word: { text: string; strongs?: string; verse: number } }) {
  const content = useContent();
  const ask = useAsk();
  const [data, setData] = useState<{ entry: StrongsEntry; count?: number; sample?: { id: number; ref: string; text: string }[] } | null | undefined>(undefined);
  const [error, setError] = useState<string>();
  const ids = (word.strongs ?? '').split(/\s+/).filter((s) => /^[HG]\d+/i.test(s));
  const sid = ids[0]?.replace(/[a-z]$/i, '');
  useEffect(() => {
    if (!sid) return setData(null);
    strongsEntry(sid).then(setData, (e) => setError((e as Error).message));
  }, [sid]);
  const helper = content?.glossary.filter((g) => word.text.toLowerCase().split(/\W+/).includes(g.word));
  const met = helper?.map((g) => g.word).join('|') ?? '';
  useEffect(() => {
    if (met) void logWords(met.split('|'));
  }, [met]);
  return (
    <div className="stack">
      <p className="quiet small">In {formatVerse(word.verse)}</p>
      {!!helper?.length && helper.map((g) => (
        <div key={g.word} className="note-box">
          <strong>{g.word}</strong> in KJV English means <em>{g.meaning}</em>.{g.ref && <> See <RefText text={g.ref} />.</>}
        </div>
      ))}
      {!sid && <p className="quiet">This word has no original-language tag.</p>}
      {sid && data === undefined && !error && <Lines n={4} />}
      {error && <p className="quiet">Word meanings need a connection, or download them in Settings, Offline. ({error})</p>}
      {data && (
        <>
          <div>
            <div className="lemma" lang={sid.startsWith('H') ? 'he' : 'el'} dir={sid.startsWith('H') ? 'rtl' : 'ltr'}>{data.entry.l}</div>
            <div className="quiet small">{[data.entry.x, data.entry.p && `(${data.entry.p})`, `Strong's ${sid}`].filter(Boolean).join(' ')}</div>
          </div>
          {data.entry.d && <p><strong>Meaning.</strong> {data.entry.d.trim()}</p>}
          {data.entry.k && <p><strong>How the KJV translates it.</strong> {data.entry.k}</p>}
          {data.entry.r && <p className="small quiet"><strong>Comes from.</strong> {data.entry.r}</p>}
          {!!data.sample?.length && (
            <div>
              <h3 className="mb">Other verses with this word{data.count ? ` (${data.count}${data.count >= 50 ? '+' : ''})` : ''}</h3>
              <div className="verse-list">
                {data.sample.slice(0, 25).map((s) => (
                  <div key={s.id} className="item">
                    <Link className="ref" state={{ lookup: true, fromStudy: true }} to={readerPath(s.id)}>{s.ref}</Link>
                    <div className="text">{s.text}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className="tiny quiet">From Strong's Exhaustive Concordance (1890), public domain.</p>
        </>
      )}
      {useAskButton() && <button className="btn" onClick={() => ask.open({ ref: formatVerse(word.verse), word: { text: word.text, strongs: sid }, mode: 'word' })}><Sparkles /> Ask about this word</button>}
    </div>
  );
}
function useAskButton() {
  const { me } = useSession();
  return !!me && me.ai.mode !== 'off';
}

// ---------------------------------------------------------------- study panel: related verses, notes, intro, words

export type PanelTab = 'related' | 'reference' | 'topics' | 'notes' | 'intro' | 'words' | 'places';

export function StudyPanel({ book, ch, verse, tab, onTab, onWord, onOpenNote }: {
  book: Book; ch: number; verse: number; tab: PanelTab; onTab: (tab: PanelTab) => void;
  onWord: (text: string, strongs: string | undefined, verse: number) => void; onOpenNote: (n: Note & { id: string }) => void;
}) {
  const edition = editionById(usePrefs().edition);
  const content = useContent();
  const notes = useCollection<Note>('notes');
  const navigate = useNavigate();
  const [related, setRelated] = useState<{ start: number; end: number; ref: string; text: string }[] | null>(null);
  const [relErr, setRelErr] = useState<string>();
  useEffect(() => {
    if (tab !== 'related') return;
    setRelated(null);
    setRelErr(undefined);
    let live = true;
    relatedVerses(verse).then(
      (items) => { if (live) setRelated(items); },
      (e) => { if (live) setRelErr((e as Error).message); },
    );
    return () => { live = false; };
  }, [verse, tab]);
  const chNotes = (notes ?? []).filter((n) => vBook(n.v) === book.n && vChapter(n.v) === ch).sort((a, b) => a.v - b.v);
  const coversVerse = (n: Note) => noteOverlaps(n, verse);
  const here = chNotes.filter(coversVerse).sort((a, b) => Number(b.v === verse) - Number(a.v === verse));
  const other = chNotes.filter((n) => !coversVerse(n));
  const noteList = (items: typeof chNotes) => (
    <ul className="list">
      {items.map((n) => (
        <li key={n.id}>
          <button className="list-item btn ghost block" style={{ justifyContent: 'flex-start', textAlign: 'left', borderRadius: 0, height: 'auto', whiteSpace: 'normal' }} onClick={() => onOpenNote(n)}>
            <span className="stack tight grow">
              <strong className="small">{noteReference(n)}</strong>
              <span className="small quiet">{n.text.slice(0, 160)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
  const intro = content?.intros[book.id];
  const b = bibleNow();
  const words = useMemo(() => {
    if (!b || !content) return [];
    const v = b.text[book.id]?.[ch - 1]?.v[vVerse(verse) - 1];
    if (!v) return [];
    const text = verseTextOf(b, verse).toLowerCase();
    const gl = content.glossary.filter((g) => new RegExp(`\\b${g.word.replace(/[^a-z' ]/g, '')}\\b`).test(text));
    const tagged = v.t.filter((t): t is [string, string, number] => typeof t !== 'string' && !!t[1] && /[A-Za-z]/.test(t[0]));
    return [gl, tagged] as const;
  }, [b, content, book, ch, verse]);
  // Old words shown on the Words tab count as met.
  const met = tab === 'words' && words ? (words[0] ?? []).map((g) => g.word).join('|') : '';
  useEffect(() => {
    if (met) void logWords(met.split('|'));
  }, [met]);

  return (
    <div style={{ paddingTop: 8 }} onClickCapture={e => {
      const link = (e.target as Element).closest('a[href^="/read/"]');
      if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      // This history entry owns the panel, even when the citation points into this chapter.
      history.replaceState({ ...history.state, studyReturn: { tab, verse, y: window.scrollY } }, '');
    }}>
      <Tabs label="Study panel" value={tab} onChange={onTab} items={[
        { id: 'related', label: 'Related' },
        { id: 'reference', label: 'Reference' },
        { id: 'topics', label: 'Topics' },
        { id: 'words', label: 'Words' },
        { id: 'places', label: 'Places' },
        { id: 'notes', label: `Notes${chNotes.length ? ` (${chNotes.length})` : ''}` },
        { id: 'intro', label: 'Book' },
      ]} />
      {tab === 'related' && (
        <div>
          <p className="small quiet mb">Verses that speak to {formatVerse(verse)}, strongest first.</p>
          {relErr && <p className="quiet">Related verses need a connection, or download them in Settings, Offline.</p>}
          {!related && !relErr && <Lines n={5} />}
          {related && !related.length && <p className="quiet">No related verses are listed for this verse.</p>}
          <div className="verse-list">
            {related?.map((r) => (
              <div key={r.ref} className="item">
                <Link className="ref" state={{ lookup: true, fromStudy: true }} to={readerPath(r)}>{r.ref}</Link>
                <div className="text">{r.text}</div>
              </div>
            ))}
          </div>
          {related && related.length > 0 && <p className="tiny quiet mt">From OpenBible.info, drawn mainly from the Treasury of Scripture Knowledge.</p>}
        </div>
      )}
      {tab === 'reference' && <ReferenceNotes key={verse} book={book} ch={ch} verse={verse} />}
      {tab === 'topics' && <VerseTopics verse={verse} />}
      {tab === 'places' && <PlacesTab book={book} ch={ch} />}
      {tab === 'words' && words && (
        <div className="stack">
          {!edition.strongs && (
            <div className="note-box small">
              The {edition.name} has no Strong’s numbers, so its words cannot be looked up. These are the same words in the KJV.{' '}
              <button className="reflink" onClick={() => setPrefs({ edition: 'kjv' })}>Read the KJV</button>
            </div>
          )}
          <p className="small quiet">Words in {formatVerse(verse)}. Tap one to see what it means in Hebrew or Greek.</p>
          {words[0]?.length ? (
            <div className="stack tight">
              {words[0].map((g) => <div key={g.word} className="note-box small"><strong>{g.word}</strong>: {g.meaning}</div>)}
            </div>
          ) : null}
          <div className="word-list">
            {words[1]?.map((t, i) => (
              <button key={i} className="chip" onClick={() => onWord(t[0], t[1], verse)}>{t[0]}</button>
            ))}
          </div>
        </div>
      )}
      {tab === 'notes' && (
        <div className="stack">
          <h3 className="small">Notes on {formatVerse(verse)}</h3>
          {here.length ? noteList(here) : <p className="quiet">No notes on this verse yet. Tap the verse, then Note.</p>}
          {other.length > 0 && (
            <details key={verse} className="ref-intro">
              <summary>Other notes in {book.name} {ch} ({other.length})</summary>
              {noteList(other)}
            </details>
          )}
        </div>
      )}
      {tab === 'intro' && (
        <div className="stack">
          <h3>{book.name}</h3>
          {!intro && <p className="quiet">An introduction to this book is not written yet.</p>}
          {intro && (
            <>
              <p><strong>Who wrote it.</strong> {intro.author}</p>
              <p><strong>When.</strong> {intro.date}</p>
              <p><strong>Why.</strong> <RefText text={intro.purpose} /></p>
              {intro.key && <p><strong>Key verses.</strong> <button className="reflink" onClick={() => navigate(`/search?q=${encodeURIComponent(intro.key)}`)}>{intro.key}</button></p>}
              {intro.christ && <p><strong>Where it points to Christ.</strong> <RefText text={intro.christ} /></p>}
              <p className="tiny quiet">Draft. Written for Study Buddy and waiting for review.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

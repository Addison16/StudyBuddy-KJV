// What the assistant may see of the app besides the Bible text: the page the person has open, the studies and
// answers they can open, and (only when they allow it) their own notes, marks and study answers.
import {
  BOOKS, chapterCount, formatPassage, noteOverlaps, noteReference, parseRef, parseRefList, verseCount, vid, vVerse,
  type AnswerDoc, type NoteRange, type Passage, type StudyDoc,
} from '@sb/shared';
import type { SessionUser } from '../auth';
import { all } from '../db';
import { library } from '../library';
import { visibleAnswers } from '../routes/answers';
import { loadStudy, visibleStudies } from '../routes/studies';

const stem = (w: string) => (w.length > 4 ? w.replace(/(?:ies|es|s)$/, '') : w);
const stems = (text: string) => new Set((text.toLowerCase().match(/[a-z]+/g) ?? []).map(stem));

function score(terms: string[], title: string, body: string) {
  const head = stems(title), rest = stems(body);
  return terms.reduce((n, t) => n + (head.has(stem(t)) ? 3 : rest.has(stem(t)) ? 1 : 0), 0);
}
const best = <T>(items: { item: T; score: number }[], limit: number, need: number) =>
  items.filter((x) => x.score >= need).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.item);

// ---------------------------------------------------------------- studies and answers

/** The studies and written answers that fit a question, each with the marker the model writes to link to it. */
export function findInApp(user: SessionUser, terms: string[], limit = 3) {
  if (!terms.length) return [];
  // A word in the title counts three times. One passing mention is enough only when it is all that was asked about.
  const need = Math.min(3, terms.length);
  const studies = best(visibleStudies(user).map((s) => ({ item: s, score: score(terms, s.title, `${s.promise} ${s.tags.join(' ')}`) })), limit, need);
  const answers = best(visibleAnswers(user).map((a) => ({ item: a, score: score(terms, a.question, a.sentence) })), limit, need);
  return [
    ...studies.map((s) => ({ link: `[[study:${s.id}]]`, title: s.title, about: s.promise })),
    ...answers.map((a) => ({ link: `[[answer:${a.id}]]`, title: a.question, about: a.sentence })),
  ];
}

const plainTitle = (s: string) => s.replace(/[[\]()\n]/g, ' ').replace(/\s+/g, ' ').trim();

/** Turn the model's link markers into links to pages this person can open. Anything else is dropped. */
export function renderAppLinks(text: string, user: SessionUser) {
  return text.replace(/\[\[(study|answer):\s*([^\]\n]{1,80})\]\]/gi, (_, kind: string, raw: string) => {
    const id = raw.trim();
    if (kind.toLowerCase() === 'answer') {
      const answer = visibleAnswers(user).find((a) => a.id === id);
      return answer ? `[${plainTitle(answer.question)}](/answers/${encodeURIComponent(id)})` : '';
    }
    try {
      return `[${plainTitle(loadStudy(user, id).doc.title)}](/studies/${encodeURIComponent(id)})`;
    } catch {
      return '';
    }
  });
}

function blockText(b: StudyDoc['sessions'][number]['blocks'][number]) {
  switch (b.type) {
    case 'read': return `Read ${b.ref}${b.focus ? `: ${b.focus}` : ''}`;
    case 'teach': return b.text;
    case 'memorize': return `Memorize ${b.ref}`;
    case 'check': return `Question: ${b.prompt} Choices: ${b.options.join(' / ')}`;
    default: return `${b.type}: ${b.prompt}`;
  }
}

export function studyText(doc: StudyDoc, session?: number, max = 4000) {
  const chosen = session === undefined ? undefined : doc.sessions[session];
  return [
    `Study: ${doc.title}. ${doc.promise}`,
    `Sessions: ${doc.sessions.map((s, i) => `${i + 1}. ${s.title}`).join('; ')}`,
    ...(chosen ? [`Session ${session! + 1}: ${chosen.title}`, ...chosen.blocks.map(blockText)] : []),
  ].join('\n').slice(0, max);
}

export function answerText(a: AnswerDoc) {
  return [
    `Question: ${a.question} (status: ${a.status})`,
    `In a sentence: ${a.sentence}`,
    `What the Bible says: ${a.bible.map((b) => `${b.ref} - ${b.note}`).join('; ')}`,
    `Thinking it through: ${a.thinking.join(' ')}`,
    `Evidence: ${a.evidence.map((e) => `[${e.label}] ${e.claim} (${e.source})`).join(' ')}`,
    `Pushbacks: ${a.pushbacks.map((p) => `"${p.objection}" - ${p.reply}`).join(' ')}`,
    a.differ ? `Where Christians differ: ${a.differ}` : '',
  ].filter(Boolean).join('\n');
}

// ---------------------------------------------------------------- the open page

export interface OpenPage { label: string; range?: Passage; verse?: number; text?: string; answerId?: string; refs?: Passage[] }

/** What the person is looking at, worked out from the app's own address. Never trusts it for access. */
export function openPage(user: SessionUser, path: string | undefined): OpenPage | undefined {
  const [, area, a, b, c] = (path ?? '').split(/[?#]/)[0].split('/').map((x) => {
    try { return decodeURIComponent(x); } catch { return ''; }
  });
  if (area === 'read') {
    let book = BOOKS.find((x) => x.slug === a), chapter = Number(b ?? 1), verse = Number(c ?? 0);
    if (!a) {
      // The plain reader address opens where they last read.
      const last = records<{ book: string; ch: number; verse?: number }>(user.id, 'reading').find((r) => r.id === 'last')?.data;
      book = BOOKS.find((x) => x.id === last?.book);
      chapter = Number(last?.ch);
      verse = Number(last?.verse ?? 0);
    }
    if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > chapterCount(book.n)) return;
    const range = { start: vid(book.n, chapter, 1), end: vid(book.n, chapter, verseCount(book.n, chapter)) };
    const focus = Number.isInteger(verse) && verse > 1 && verse <= vVerse(range.end) ? range.start + verse - 1 : undefined;
    return { label: formatPassage(range), range, verse: focus };
  }
  if (area === 'studies' && a) {
    try {
      const { doc } = loadStudy(user, a);
      const n = b === 'session' ? Number(c) - 1 : undefined;
      const session = n !== undefined && doc.sessions[n] ? n : undefined;
      const refs = session === undefined ? [] : doc.sessions[session].blocks.flatMap((x) => (x.type === 'read' ? parseRefList(x.ref) : []));
      return { label: `the study “${doc.title}”`, text: studyText(doc, session), refs: refs.slice(0, 3) };
    } catch {
      return;
    }
  }
  if (area === 'answers' && a) {
    const answer = visibleAnswers(user).find((x) => x.id === a);
    return answer && { label: `the answer “${answer.question}”`, answerId: a, text: answerText(answer).slice(0, 3000) };
  }
}

// ---------------------------------------------------------------- the person's own study

function records<T>(userId: string, collection: string) {
  return all<{ id: string; data: string; updated_at: number }>(
    'SELECT id, data, updated_at FROM records WHERE user_id = ? AND collection = ? AND deleted = 0 ORDER BY updated_at DESC', userId, collection,
  ).map((r) => ({ id: r.id, at: r.updated_at, data: JSON.parse(r.data) as T }));
}

const ABOUT_MINE = /\b(?:my|mine|i|i've|i'd|i'm)\b[^.?!]*\b(?:notes?|notebook|highlight\w*|bookmark\w*|mark(?:s|ed)?|underlin\w*|wrote|written|stud(?:y|ies|ied|ying)|answers?|answered|follow|progress|read(?:ing)?|memor\w+)\b/i;
const day = (at: number) => new Date(at).toISOString().slice(0, 10);

interface Entry { kind: string; ref?: string; text: string; at: number; passages: Passage[] }

function entries(user: SessionUser): Entry[] {
  const out: Entry[] = [];
  for (const { data: n, at } of records<NoteRange & { text?: string }>(user.id, 'notes')) {
    if (n.v && n.text?.trim()) out.push({ kind: 'Note', ref: noteReference(n), text: n.text.trim(), at, passages: [{ start: n.verses?.length ? Math.min(...n.verses) : n.v, end: n.verses?.length ? Math.max(...n.verses) : n.end ?? n.v }] });
  }
  for (const { data: h, at } of records<{ v: number; text?: string; color?: string | null; underline?: boolean }>(user.id, 'highlights')) {
    const verse = h.v && library.verse(h.v);
    if (!verse) continue;
    const how = [h.color, h.underline && 'underlined'].filter(Boolean).join(', ');
    const p = { start: h.v, end: h.v };
    out.push({ kind: `Highlight${how ? ` (${how})` : ''}`, ref: formatPassage(p), text: h.text ?? verse, at, passages: [p] });
  }
  for (const { data: b, at } of records<{ v?: number; title?: string }>(user.id, 'bookmarks')) {
    const p = b.v ? { start: b.v, end: b.v } : undefined;
    if (p || b.title) out.push({ kind: 'Bookmark', ref: p && formatPassage(p), text: b.title ?? library.verse(b.v!) ?? '', at, passages: p ? [p] : [] });
  }
  for (const { data: f, at } of records<{ text?: string; ref?: string; done?: boolean }>(user.id, 'followups')) {
    if (f.text) out.push({ kind: f.done ? 'Follow-up (done)' : 'Follow-up (open)', ref: f.ref, text: f.text, at, passages: f.ref ? parseRefList(f.ref) : [] });
  }
  for (const { data: m, at } of records<{ ref?: string }>(user.id, 'memory')) {
    const p = m.ref ? parseRef(m.ref) : null;
    if (p) out.push({ kind: 'Memory verse', ref: m.ref, text: '', at, passages: [p] });
  }
  const docs = new Map<string, StudyDoc | null>();
  const study = (id: string) => {
    if (!docs.has(id)) {
      try { docs.set(id, loadStudy(user, id).doc); } catch { docs.set(id, null); }
    }
    return docs.get(id);
  };
  for (const { data: r, at } of records<{ studyId: string; s: number; b: number; text?: string }>(user.id, 'responses')) {
    const block = r.text?.trim() && study(r.studyId)?.sessions[r.s]?.blocks[r.b];
    if (block) out.push({ kind: `Answer in the study “${study(r.studyId)!.title}”`, text: `${'prompt' in block ? block.prompt + ' ' : ''}They wrote: ${r.text!.trim()}`, at, passages: [] });
  }
  for (const { id, data: p, at } of records<{ done?: unknown[] }>(user.id, 'progress')) {
    const doc = study(id);
    if (doc && Array.isArray(p.done)) out.push({ kind: 'Study progress', text: `${doc.title}: ${p.done.length} of ${doc.sessions.length} sessions done`, at, passages: [] });
  }
  return out;
}

/** The parts of a person's own study that fit a question. Prayers are never read. Newest first, within a size limit. */
export function ownStudy(user: SessionUser, question: string, terms: string[], ranges: Passage[]) {
  const mine = entries(user);
  if (!mine.length) return { count: 0, text: 'They have no notes, highlights, bookmarks or study answers yet.' };
  const broad = ABOUT_MINE.test(question);
  const fits = (e: Entry) =>
    e.passages.some((p) => ranges.some((r) => p.start <= r.end && p.end >= r.start)) ||
    terms.some((t) => stems(`${e.kind} ${e.ref ?? ''} ${e.text}`).has(stem(t)));
  const matched = mine.filter(fits);
  const rest = broad ? mine.filter((e) => !matched.includes(e)).sort((a, b) => b.at - a.at) : [];
  const max = broad ? 12000 : 5000;
  const lines: string[] = [];
  let size = 0;
  for (const e of [...matched.sort((a, b) => b.at - a.at), ...rest]) {
    const line = `${day(e.at)} ${e.kind}${e.ref ? ` on ${e.ref}` : ''}${e.text ? `: ${e.text.slice(0, e.kind === 'Note' ? 1500 : 400)}` : ''}`;
    if (size + line.length > max || lines.length >= 80) break;
    lines.push(line);
    size += line.length;
  }
  const totals = new Map<string, number>();
  for (const e of mine) {
    const kind = e.kind.replace(/ [(“].*$/, '').replace('Answer in the study', 'Study answer');
    totals.set(kind, (totals.get(kind) ?? 0) + 1);
  }
  const summary = `In total they have: ${[...totals].map(([k, n]) => `${k} ${n}`).join(', ')}.`;
  return { count: lines.length, text: [summary, lines.length ? `The ${lines.length} that fit this question:` : 'None of them clearly fit this question.', ...lines].join('\n') };
}

/** This person's own notes on a passage, for the lookup tool. */
export function notesOn(userId: string, p: Passage) {
  return records<NoteRange & { text?: string }>(userId, 'notes').map((r) => r.data).filter((n) => n.v && noteOverlaps(n, p.start, p.end)).slice(0, 20);
}

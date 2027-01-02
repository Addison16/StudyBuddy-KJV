// Compiles the built-in writing in /content into apps/server/library/content.json.
// Writers give Bible references; the build checks every one against the KJV, and checks that every quotation
// followed by a reference in brackets matches the KJV text. Any failure stops the build.
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { ANSWER_SOURCE_LABELS, STUDY_BOOK_KEYS, BOOKS, BOOK_BY_ID, parseRef, parseRefList, formatPassage, vid, verseText, STAGES, INCREASE, SEALS, finishPool, makeRound, roundRng, whereQuestion, wordQuestion, type GlossaryEntry, type PoolPassage, type AnswerDoc, type Block, type BiblePack, type Session, type StudyDoc, type TemplateDoc } from '../shared/src/index';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const contentDir = join(root, 'content');
const out = join(root, 'apps/server/library/content.json');
const problems: string[] = [];

const pack: BiblePack = JSON.parse(gunzipSync(readFileSync(join(root, 'apps/server/library/kjv.json.gz'))).toString('utf8'));
const plain = new Map<number, string>();
for (const b of BOOKS) pack.text[b.id].forEach((c, ci) => c.v.forEach((v, vi) => plain.set(vid(b.n, ci + 1, vi + 1), verseText(v))));

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

function checkRef(ref: string, where: string) {
  const list = parseRefList(ref);
  if (!list.length) problems.push(`${where}: "${ref}" is not a KJV reference`);
  return list;
}

function checkQuotes(text: string, where: string) {
  for (const m of text.matchAll(/"([^"]{8,})"\s*\(([^)]+)\)/g)) {
    const list = parseRefList(m[2]);
    if (!list.length) {
      problems.push(`${where}: quote reference "${m[2]}" is not a KJV reference`);
      continue;
    }
    let hay = '';
    for (const p of list) for (const [id, t] of plain) if (id >= p.start && id <= p.end) hay += ` ${t}`;
    const parts = m[1].split(/\s*(?:\.\.\.|…)\s*/).map(norm).filter(Boolean);
    if (!parts.every((q) => norm(hay).includes(q))) problems.push(`${where}: the quotation "${m[1]}" does not match the KJV text of ${m[2]}`);
  }
}

// ---------------------------------------------------------------- front matter

function frontMatter(src: string, file: string): { meta: Record<string, string | string[]>; body: string } {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing front matter`);
  const meta: Record<string, string | string[]> = {};
  let listKey = '';
  for (const line of m[1].split('\n')) {
    if (/^\s*-\s+/.test(line) && listKey) {
      (meta[listKey] as string[]).push(line.replace(/^\s*-\s+/, '').trim());
      continue;
    }
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (!kv) continue;
    if (kv[2] === '') {
      listKey = kv[1];
      meta[listKey] = [];
    } else {
      listKey = '';
      meta[kv[1]] = kv[2].trim();
    }
  }
  return { meta, body: m[2] };
}

// ---------------------------------------------------------------- sessions

const BLOCK_KEYS = ['read', 'teach', 'reflect', 'check', 'memorize', 'pray', 'act', 'followup'];
const handouts = new Map<string, Buffer>();

function parseSessions(body: string, where: string): Session[] {
  const sessions: Session[] = [];
  let s: Session | null = null;
  let last: Block | null = null;
  let lastKey = '';
  for (const raw of body.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      if (last && (last.type === 'teach')) lastKey = 'teach-break';
      continue;
    }
    const h = line.match(/^#\s+(.+)$/);
    if (h) {
      s = { title: h[1].trim(), blocks: [] };
      sessions.push(s);
      last = null;
      continue;
    }
    if (!s) continue;
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv?.[1] === 'compare') {
      const match = kv[2].match(/^([a-z0-9-]{1,80})\/([1-9]\d{0,2})$/);
      if (!match || last?.type !== 'teach' || last.compare) {
        problems.push(`${where}: expected compare: study-id/session-number after teaching`);
      } else last.compare = { study: match[1], session: Number(match[2]) };
      continue;
    }
    if (kv?.[1] === 'handout') {
      const match = kv[2].match(/^([a-z0-9-]{1,32})\s*\|\s*(.+)$/);
      if (last?.type !== 'teach' || !match || !match[2].trim() || match[2].length > 200 || (last.media?.length ?? 0) >= 12) {
        problems.push(`${where}: expected handout: file-name | Label after teaching`);
        continue;
      }
      const fileId = `builtin-${match[1]}`;
      const path = join(contentDir, 'handouts', `${match[1]}.pdf`);
      const pdf = existsSync(path) && readFileSync(path);
      if (!pdf || pdf.toString('ascii', 0, 5) !== '%PDF-') {
        problems.push(`${where}: missing or invalid handout ${match[1]}.pdf`);
        continue;
      }
      handouts.set(fileId, pdf);
      (last.media ??= []).push({ fileId, name: match[2].trim(), kind: 'pdf' });
      continue;
    }
    if (kv && (BLOCK_KEYS.includes(kv[1]) || ['focus', 'explain', 'minutes'].includes(kv[1]))) {
      const [, key, val] = kv;
      lastKey = key;
      if (key === 'minutes') { s.minutes = Number(val); continue; }
      if (key === 'focus' && last?.type === 'read') { last.focus = val; continue; }
      if (key === 'explain' && last?.type === 'check') { last.explain = val; continue; }
      let b: Block;
      switch (key) {
        case 'read': b = { type: 'read', ref: val }; break;
        case 'memorize': b = { type: 'memorize', ref: val }; break;
        case 'teach': b = { type: 'teach', text: val }; break;
        case 'check': b = { type: 'check', prompt: val, options: [], answer: -1 }; break;
        case 'reflect': case 'pray': case 'act': case 'followup': b = { type: key, prompt: val } as Block; break;
        default: continue;
      }
      s.blocks.push(b);
      last = b;
      continue;
    }
    const opt = line.match(/^\s*-\s+(.*)$/);
    if (opt && last?.type === 'check') {
      let t = opt[1].trim();
      if (/\s\*$/.test(t)) {
        t = t.replace(/\s\*$/, '');
        last.answer = last.options.length;
      }
      last.options.push(t);
      continue;
    }
    // A continuation line joins the block above it.
    if (last) {
      // In teaching, each line is its own paragraph.
      if (last.type === 'teach') last.text += '\n\n' + line.trim();
      else if (last.type === 'check' && lastKey === 'explain') last.explain = `${last.explain ?? ''} ${line.trim()}`;
      else if ('prompt' in last) last.prompt += ' ' + line.trim();
      if (lastKey === 'teach-break') lastKey = 'teach';
    }
  }
  sessions.forEach((sess, si) =>
    sess.blocks.forEach((b, bi) => {
      const w = `${where} session ${si + 1} (${sess.title}) block ${bi + 1}`;
      if (b.type === 'read' || b.type === 'memorize') checkRef(b.ref, w);
      if (b.type === 'check' && (b.options.length < 2 || b.answer < 0)) problems.push(`${w}: a check needs options and one marked with *`);
      const textOf = b.type === 'teach' ? b.text : 'prompt' in b ? b.prompt : '';
      if (textOf) checkQuotes(textOf, w);
      if (b.type === 'check' && b.explain) checkQuotes(b.explain, w);
    }),
  );
  return sessions;
}

const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? v.split(/\s*,\s*/) : []);

// ---------------------------------------------------------------- studies

const studies: (StudyDoc & { id: string; order: number })[] = [];
for (const f of readdirSync(join(contentDir, 'studies')).filter((x) => x.endsWith('.md')).sort()) {
  const { meta, body } = frontMatter(readFileSync(join(contentDir, 'studies', f), 'utf8'), f);
  const sessions = parseSessions(body, f);
  const sourceBook = STUDY_BOOK_KEYS.find(key => key === meta.sourceBook);
  if (meta.sourceBook !== undefined && !sourceBook) problems.push(`${f}: unknown study book "${meta.sourceBook}"`);
  studies.push({
    format: 1,
    sourceBook,
    id: String(meta.id),
    order: Number(meta.order ?? studies.length + 1),
    title: String(meta.title),
    promise: String(meta.promise ?? ''),
    summary: meta.summary ? String(meta.summary) : undefined,
    depth: Number(meta.depth),
    minutes: meta.minutes ? Number(meta.minutes) : undefined,
    tags: list(meta.tags),
    learn: list(meta.learn),
    before: list(meta.before),
    sessions,
    author: { name: 'Study Buddy' },
    review: { status: (meta.review as 'draft' | 'reviewed') ?? 'draft' },
  });
}

// Resolve cross-study links after every study has been compiled. Do not add a
// step to the source lesson, since saved responses are keyed by block index.
for (const study of studies) for (const session of study.sessions) for (const block of session.blocks) {
  if (block.type !== 'teach' || !block.compare) continue;
  const { study: target, session: n } = block.compare;
  if (!studies.find(s => s.id === target)?.sessions[n - 1]) {
    problems.push(`${study.id} / ${session.title}: unknown comparison ${target}/${n}`);
  }
}

// ---------------------------------------------------------------- templates

const templates: TemplateDoc[] = [];
if (existsSync(join(contentDir, 'templates.md'))) {
  const src = readFileSync(join(contentDir, 'templates.md'), 'utf8');
  for (const chunk of src.split(/^===\s+/m).slice(1)) {
    const [idLine, ...rest] = chunk.split('\n');
    const head: Record<string, string> = {};
    let i = 0;
    for (; i < rest.length; i++) {
      const kv = rest[i].match(/^(name|bestFor|shape|depth|minutes):\s*(.*)$/);
      if (!kv) break;
      head[kv[1]] = kv[2];
    }
    const sessions = parseSessions(rest.slice(i).join('\n'), `template ${idLine}`);
    templates.push({
      id: idLine.trim(),
      name: head.name,
      bestFor: head.bestFor,
      shape: head.shape,
      depth: Number(head.depth ?? 2),
      minutes: Number(head.minutes ?? 20),
      session: sessions[0],
    });
  }
}

// ---------------------------------------------------------------- answers

const answers: AnswerDoc[] = [];
for (const f of readdirSync(join(contentDir, 'answers')).filter((x) => x.endsWith('.md')).sort()) {
  const { meta, body } = frontMatter(readFileSync(join(contentDir, 'answers', f), 'utf8'), f);
  const sections: Record<string, string[]> = {};
  let cur = '';
  for (const line of body.split('\n')) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) { cur = h[1].trim().toLowerCase(); sections[cur] = []; continue; }
    if (cur) sections[cur].push(line);
  }
  const para = (k: string) => (sections[k] ?? []).join('\n').trim();
  const items = (k: string) => (sections[k] ?? []).filter((l) => /^\s*-\s+/.test(l)).map((l) => l.replace(/^\s*-\s+/, '').trim());
  const bible = items('what the bible says').map((l) => {
    const [ref, ...note] = l.split('|');
    checkRef(ref.trim(), `${f} bible`);
    return { ref: ref.trim(), note: note.join('|').trim() };
  });
  const evidence = items('the evidence').map((l) => {
    const [label, claim, source, url] = l.split('|').map((x) => x.trim());
    if (!ANSWER_SOURCE_LABELS.some((allowed) => allowed === label)) problems.push(`${f}: unknown source label "${label}". Choose from ${ANSWER_SOURCE_LABELS.join(', ')}.`);
    if (!source) problems.push(`${f}: the claim "${claim}" has no source`);
    return { label: label as AnswerDoc['evidence'][number]['label'], claim, source, ...(url ? { url } : {}) };
  });
  const pushbacks: { objection: string; reply: string }[] = [];
  let pb: { objection: string; reply: string } | null = null;
  for (const line of sections['common pushbacks'] ?? []) {
    const h = line.match(/^###\s+(.+)$/);
    if (h) { pb = { objection: h[1].trim(), reply: '' }; pushbacks.push(pb); continue; }
    // As in teaching, each line of a reply is its own paragraph.
    if (pb && line.trim()) pb.reply += (pb.reply ? '\n\n' : '') + line.trim();
  }
  const deeperLines = sections['go deeper'] ?? [];
  const readLine = deeperLines.find((l) => l.startsWith('read:'));
  const read = readLine ? readLine.slice(5).split(';').map((x) => x.trim()).filter(Boolean) : [];
  read.forEach((r) => checkRef(r, `${f} go deeper`));
  const further = deeperLines.filter((l) => /^\s*-\s+/.test(l)).map((l) => l.replace(/^\s*-\s+/, '').trim());
  const a: AnswerDoc = {
    id: String(meta.id),
    number: Number(meta.number),
    group: String(meta.group),
    question: String(meta.question),
    sentence: para('in a sentence'),
    bible,
    thinking: items('thinking it through'),
    evidence,
    pushbacks,
    differ: para('where christians differ') || undefined,
    say: para('how to say it'),
    deeper: { study: meta.study ? String(meta.study) : undefined,
      session: meta.session === undefined ? undefined : Number(meta.session), read, further },
    status: (meta.review as 'draft' | 'reviewed') ?? 'draft',
    origin: 'builtin',
  };
  for (const [k, v] of Object.entries({ sentence: a.sentence, say: a.say, differ: a.differ ?? '', thinking: a.thinking.join(' '), replies: pushbacks.map((p) => p.reply).join(' '), notes: bible.map((b) => b.note).join(' ') })) {
    checkQuotes(v, `${f} ${k}`);
  }
  if (a.sentence.split(/\s+/).length > 40) problems.push(`${f}: "In a sentence" should be 40 words or fewer`);
  const target = studies.find(s => s.id === a.deeper.study);
  if (a.deeper.study && !target) problems.push(`${f}: go-deeper study "${a.deeper.study}" does not exist`);
  if (a.deeper.session !== undefined && !target?.sessions[a.deeper.session - 1]) {
    problems.push(`${f}: session must name an existing session in the linked study`);
  }
  answers.push(a);
}

// ---------------------------------------------------------------- word helper and book introductions

const glossary: { word: string; meaning: string; ref?: string }[] = [];
if (existsSync(join(contentDir, 'glossary.md'))) {
  for (const line of readFileSync(join(contentDir, 'glossary.md'), 'utf8').split('\n')) {
    const m = line.match(/^-\s+(.+?)\s*\|\s*(.+?)(?:\s*\|\s*(.+))?$/);
    if (!m) continue;
    if (m[3]) {
      // The example verse must actually contain the word.
      let hay = '';
      for (const p of checkRef(m[3], `glossary ${m[1]}`)) for (const [id, t] of plain) if (id >= p.start && id <= p.end) hay += ` ${t}`;
      if (hay && !` ${norm(hay)} `.includes(` ${norm(m[1])} `)) problems.push(`glossary: "${m[1]}" does not appear in ${m[3]}`);
    }
    glossary.push({ word: m[1].toLowerCase(), meaning: m[2], ...(m[3] ? { ref: m[3] } : {}) });
  }
}

const intros: Record<string, { author: string; date: string; purpose: string; key: string; christ?: string }> = {};
if (existsSync(join(contentDir, 'intros.md'))) {
  let cur: string | null = null;
  for (const line of readFileSync(join(contentDir, 'intros.md'), 'utf8').split('\n')) {
    const h = line.match(/^##\s+(\w{3})\s*$/);
    if (h) {
      cur = h[1];
      if (!BOOK_BY_ID[cur]) problems.push(`intros: unknown book ${cur}`);
      intros[cur] = { author: '', date: '', purpose: '', key: '' };
      continue;
    }
    const kv = line.match(/^(author|date|purpose|key|christ):\s*(.*)$/);
    if (cur && kv) (intros[cur] as Record<string, string>)[kv[1]] = kv[2].trim();
  }
  for (const [b, i] of Object.entries(intros)) {
    if (i.key) checkRef(i.key, `intro ${b}`);
    for (const t of [i.purpose, i.christ ?? '']) checkQuotes(t, `intro ${b}`);
  }
  for (const b of BOOKS) if (!intros[b.id]) problems.push(`intros: ${b.name} has no introduction`);
}

// ---------------------------------------------------------------- reading plans and memory sets

function chaptersOf(ids: string[]) {
  return ids.flatMap((id) => Array.from({ length: BOOK_BY_ID[id].chapters }, (_, i) => `${BOOK_BY_ID[id].name} ${i + 1}`));
}
function spread(chapters: string[], days: number) {
  const out: string[][] = [];
  for (let d = 0; d < days; d++) {
    const a = Math.round((d * chapters.length) / days);
    const b = Math.round(((d + 1) * chapters.length) / days);
    out.push(chapters.slice(a, b));
  }
  return out;
}
const allBooks = BOOKS.map((b) => b.id);
const ntBooks = BOOKS.filter((b) => b.t === 'NT').map((b) => b.id);
const plans = [
  { id: 'start-here', name: 'Start here: John, Acts and Romans', description: 'Meet Jesus, watch the church begin, then hear the gospel explained. One chapter a day.', days: chaptersOf(['JHN', 'ACT', 'ROM']).map((c) => [c]) },
  { id: 'gospels', name: 'The four Gospels', description: 'The life of Jesus told four ways. One chapter a day.', days: chaptersOf(['MAT', 'MRK', 'LUK', 'JHN']).map((c) => [c]) },
  { id: 'psalms-proverbs', name: 'Psalms and Proverbs', description: 'Prayer and wisdom for every day. One chapter a day.', days: chaptersOf(['PSA', 'PRO']).map((c) => [c]) },
  { id: 'new-testament', name: 'The New Testament', description: 'From Matthew to Revelation. One chapter a day.', days: chaptersOf(ntBooks).map((c) => [c]) },
  { id: 'bible-year', name: 'The whole Bible in a year', description: 'Genesis to Revelation in 365 days, three or four chapters a day.', days: spread(chaptersOf(allBooks), 365) },
  { id: 'bible-two-years', name: 'The whole Bible in two years', description: 'Genesis to Revelation at a gentle pace, one or two chapters a day.', days: spread(chaptersOf(allBooks), 730) },
];
for (const p of plans) for (const d of p.days) for (const c of d) checkRef(c, `plan ${p.id}`);

const memorySets = [
  { id: 'first-five', name: 'First five', refs: ['1 John 5:11-12', 'John 16:24', '1 Corinthians 10:13', '1 John 1:9', 'Proverbs 3:5-6'] },
  { id: 'romans-road', name: 'The Romans Road', refs: ['Romans 3:23', 'Romans 6:23', 'Romans 5:8', 'Romans 10:9-10', 'Romans 10:13'] },
  { id: 'promises', name: 'Promises to hold', refs: ['Isaiah 41:10', 'Matthew 11:28', 'Romans 8:28', 'Philippians 4:6-7', 'Hebrews 13:5', 'Joshua 1:9'] },
  { id: 'psalm-23', name: 'Psalm 23', refs: ['Psalm 23:1', 'Psalm 23:2', 'Psalm 23:3', 'Psalm 23:4', 'Psalm 23:5', 'Psalm 23:6'] },
  { id: 'ten-commandments', name: 'The Ten Commandments', refs: ['Exodus 20:1-3', 'Exodus 20:4-6', 'Exodus 20:7', 'Exodus 20:8-11', 'Exodus 20:12', 'Exodus 20:13', 'Exodus 20:14', 'Exodus 20:15', 'Exodus 20:16', 'Exodus 20:17'] },
];
for (const s of memorySets) for (const r of s.refs) checkRef(r, `memory set ${s.id}`);

const verseOfDay = [
  'John 3:16', 'Psalm 23:1', 'Proverbs 3:5-6', 'Isaiah 40:31', 'Romans 8:28', 'Philippians 4:13', 'Jeremiah 29:11', 'Matthew 11:28',
  'Joshua 1:9', 'Psalm 46:1', 'Romans 5:8', '2 Corinthians 5:17', 'Galatians 2:20', 'Ephesians 2:8-9', 'Hebrews 11:1', 'James 1:5',
  '1 Peter 5:7', '1 John 1:9', 'Lamentations 3:22-23', 'Psalm 119:105', 'Isaiah 41:10', 'Matthew 6:33', 'John 14:6', 'Romans 12:2',
  'Philippians 4:6-7', 'Colossians 3:23', '2 Timothy 1:7', 'Hebrews 4:16', 'Psalm 27:1', 'Micah 6:8', 'Psalm 37:4', 'Isaiah 26:3',
  'John 15:5', 'Romans 15:13', 'Psalm 121:1-2', 'Matthew 5:16', 'John 1:12', 'Psalm 34:8', 'Zephaniah 3:17', '1 Corinthians 13:4',
];
for (const r of verseOfDay) checkRef(r, 'verse of the day');

// ---------------------------------------------------------------- practice rounds and the game's own words

/** The KJV text of a reference, one entry for each verse. */
function kjvVerses(ref: string) {
  const out: string[] = [];
  for (const p of parseRefList(ref)) for (let id = p.start; id <= p.end; id++) if (plain.has(id)) out.push(plain.get(id)!);
  return out;
}
// Finish the verse and Where is it found draw on the memory sets and the verses of the day: 63 passages, since nine are in both.
const practice: PoolPassage[] = [];
for (const ref of [...memorySets.flatMap((s) => s.refs), ...verseOfDay]) {
  if (practice.some((v) => v.ref === ref)) continue;
  const verses = kjvVerses(ref);
  if (!verses.length) problems.push(`practice: no KJV text for ${ref}`);
  else practice.push({ ref, verses });
}
// The round rules run over the app's own text, and every answer they give is checked against the KJV:
// an ending is how its verse ends, a reference gives back the verse shown, and a meaning belongs to its word.
{
  const words: GlossaryEntry[] = glossary.map((g) => [g.word, g.meaning, g.ref]);
  for (let i = 0; i < words.length; i++) if (!wordQuestion(words, i, roundRng(i + 1))) problems.push(`practice: "${words[i][0]}" cannot make a Word match question`);
  const cut = finishPool(practice);
  for (const c of cut) {
    const shown = norm(kjvVerses(c.ref).join(' '));
    if (!shown.endsWith(norm(c.ending)) || !shown.includes(norm(c.stem))) problems.push(`practice: the cut of ${c.ref} is not the KJV text`);
  }
  for (let i = 0; i < practice.length; i++) if (!whereQuestion(practice, i, roundRng(i + 1))) problems.push(`practice: ${practice[i].ref} cannot make a Where is it found question`);
  for (let seed = 1; seed <= 100; seed++) {
    for (const game of ['words', 'order', 'finish', 'where'] as const) {
      const qs = makeRound(game, { glossary: words, pool: practice }, roundRng(seed));
      if (qs.length !== 5) problems.push(`practice: a ${game} round built ${qs.length} questions, not 5`);
      for (const q of qs) {
        if (q.game === 'order') continue;
        if (new Set(q.choices.map(norm)).size !== 4) problems.push(`practice: a ${game} question has two choices alike: ${q.choices.join(' / ')}`);
        const right = q.choices[q.answer];
        if (q.game === 'finish' && !norm(kjvVerses(q.ref).join(' ')).endsWith(norm(right))) problems.push(`practice: "${right}" is not how ${q.ref} ends`);
        if (q.game === 'where' && !norm(kjvVerses(right).join(' ')).startsWith(norm(q.text.replace(/ \.\.\.$/, '')))) problems.push(`practice: ${right} is not the verse shown`);
        if (q.game === 'words' && !glossary.some((g) => g.word === q.word && g.meaning === right)) problems.push(`practice: the meaning given for ${q.word} is not its own`);
      }
    }
  }
}
// The verses the game quotes: each stage, and the line on the Progress tab.
for (const st of STAGES) checkQuotes(`"${st.verse}" (${st.ref})`, `stage ${st.name}`);
checkQuotes(`"${INCREASE.verse}" (${INCREASE.ref})`, 'progress line');
for (const z of SEALS) if (z.how.includes('"')) checkQuotes(z.how, `seal ${z.id}`);

if (problems.length) {
  console.error(`CONTENT CHECK FAILED with ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

// The signed-in device saves this pack atomically. Include each built-in PDF
// once so a cold offline start needs neither a prior file visit nor a public
// service-worker cache for signed-in file routes. User uploads never enter it.
const offlineHandouts = Object.fromEntries([...handouts].map(([id, pdf]) => [id, pdf.toString('base64')]));
const content = { handouts: offlineHandouts, generated: new Date().toISOString(), studies, answers, templates, glossary, intros, plans, memorySets, verseOfDay, practice };
const handoutDir = join(dirname(out), 'handouts');
mkdirSync(handoutDir, { recursive: true });
for (const [id, pdf] of handouts) writeFileSync(join(handoutDir, `${id}.pdf`), pdf);
writeFileSync(out, JSON.stringify(content));
const sessions = studies.reduce((a, s) => a + s.sessions.length, 0);
console.log(`Content ok: ${studies.length} studies (${sessions} sessions), ${templates.length} templates, ${answers.length} answers, ${glossary.length} word helper entries, ${Object.keys(intros).length} book introductions, ${plans.length} reading plans, ${memorySets.length} memory sets, ${practice.length} practice passages.`);
void formatPassage;
void parseRef;

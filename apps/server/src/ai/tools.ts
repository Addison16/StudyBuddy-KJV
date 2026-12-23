// The library tools the assistant may call. The server answers every one from the app's own KJV and data,
// so a quoted verse always comes from the real text.
import { z } from 'zod';
import { noteReference, formatPassage, formatVerse, parseRef, findRefs, vVerse } from '@sb/shared';
import type { SessionUser } from '../auth';
import { library } from '../library';
import { visibleAnswers } from '../routes/answers';
import { loadStudy } from '../routes/studies';
import { commentaryAt } from './commentary';
import { answerText, findInApp, notesOn, ownStudy, studyText } from './library-aids';

export interface ToolDef {
  name: string;
  description: string;
  schema: z.ZodTypeAny;
  json: Record<string, unknown>;
  /** Reads the person's own study, so it is offered only when they allow it. */
  personal?: true;
  run: (input: never, ctx: ToolCtx) => string;
}

export interface ToolCtx {
  userId: string;
  allowNotes: boolean;
  /** Decides which shared and private studies and answers can be found. */
  user?: SessionUser;
}

const searchTerms = (text: string) => text.toLowerCase().match(/[a-z]{3,}/g) ?? [];

const ref = { type: 'string', description: 'A Bible reference such as "John 3:16" or "Romans 8:28-39"' };

export const TOOLS: ToolDef[] = [
  {
    name: 'get_passage',
    description: 'Get the exact KJV text of a Bible reference. Use this before quoting any verse.',
    schema: z.object({ reference: z.string().min(2).max(80) }),
    json: { type: 'object', properties: { reference: ref }, required: ['reference'], additionalProperties: false },
    run: (input: { reference: string }) => {
      const p = parseRef(input.reference);
      if (!p) return `No such reference in the KJV: ${input.reference}`;
      const verses = library.passage(p, 80);
      return `${formatPassage(p)} (KJV)\n` + verses.map((v) => `${vVerse(v.id)} ${v.text}`).join('\n');
    },
  },
  {
    name: 'search_bible',
    description: 'Find KJV verses that contain every word of a query, or an exact phrase in double quotes.',
    schema: z.object({ query: z.string().min(2).max(100), testament: z.enum(['OT', 'NT']).optional() }),
    json: {
      type: 'object',
      properties: { query: { type: 'string' }, testament: { type: 'string', enum: ['OT', 'NT'] } },
      required: ['query'],
      additionalProperties: false,
    },
    run: (input: { query: string; testament?: 'OT' | 'NT' }) => {
      const r = library.search(input.query, { testament: input.testament, limit: 25 });
      if (!r.total) return 'No verses found.';
      return `${r.total} verses found. First ${r.results.length}:\n` + r.results.map((v) => `${v.ref}: ${v.text}`).join('\n');
    },
  },
  {
    name: 'get_cross_references',
    description: 'Get related verses for one verse, ranked by how strongly readers link them.',
    schema: z.object({ reference: z.string().min(2).max(80) }),
    json: { type: 'object', properties: { reference: ref }, required: ['reference'], additionalProperties: false },
    run: (input: { reference: string }) => {
      const p = parseRef(input.reference);
      if (!p) return `No such reference: ${input.reference}`;
      const rel = library.related(p.start).slice(0, 10);
      if (!rel.length) return 'No related verses are listed.';
      return rel
        .map(([s, e]) => {
          const label = formatPassage({ start: s, end: e ?? s });
          return `${label}: ${library.verse(s) ?? ''}`;
        })
        .join('\n');
    },
  },
  {
    name: 'lookup_strongs',
    description: "Look up a Strong's number such as H430 or G25: the original word, its meaning and how the KJV renders it.",
    schema: z.object({ number: z.string().regex(/^[GHgh]\d{1,5}$/) }),
    json: { type: 'object', properties: { number: { type: 'string', description: 'H for Hebrew or G for Greek, then digits' } }, required: ['number'], additionalProperties: false },
    run: (input: { number: string }) => {
      const e = library.strongs(input.number);
      if (!e) return `No entry for ${input.number}.`;
      const uses = library.strongsUsage(input.number);
      return [
        `${input.number.toUpperCase()} ${e.l} (${e.x ?? ''}, pronounced ${e.p ?? ''})`,
        e.d ? `Meaning: ${e.d}` : '',
        e.k ? `KJV renders it: ${e.k}` : '',
        e.r ? `Derivation: ${e.r}` : '',
        `Used in ${uses.length} verses, for example ${uses.slice(0, 6).map((u) => formatVerse(u)).join(', ')}.`,
      ].filter(Boolean).join('\n');
    },
  },
  {
    name: 'get_reviewed_answer',
    description: "Get one of this app's written answers to a hard question (for example 'evil and suffering' or 'resurrection').",
    schema: z.object({ topic: z.string().min(2).max(100) }),
    json: { type: 'object', properties: { topic: { type: 'string' } }, required: ['topic'], additionalProperties: false },
    run: (input: { topic: string }, ctx: ToolCtx) => {
      const words = input.topic.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
      const answers = ctx.user ? visibleAnswers(ctx.user) : library.content().answers;
      let best = answers.find((a) => a.id === input.topic);
      if (!best) {
        let score = 0;
        for (const a of answers) {
          const hay = `${a.question} ${a.sentence}`.toLowerCase();
          const s = words.filter((w) => hay.includes(w)).length;
          if (s > score) { score = s; best = a; }
        }
      }
      if (!best) return 'No written answer matches that topic.';
      return answerText(best);
    },
  },
  {
    name: 'get_my_notes',
    description: "Get the person's own notes on a passage. Only available when they allow it.",
    personal: true,
    schema: z.object({ reference: z.string().min(2).max(80) }),
    json: { type: 'object', properties: { reference: ref }, required: ['reference'], additionalProperties: false },
    run: (input: { reference: string }, ctx: ToolCtx) => {
      if (!ctx.allowNotes) return 'The person has not shared their notes for this question.';
      const p = parseRef(input.reference);
      if (!p) return `No such reference: ${input.reference}`;
      const notes = notesOn(ctx.userId, p);
      if (!notes.length) return 'No notes on that passage.';
      return notes.map((n) => `${noteReference(n)}: ${(n.text ?? '').slice(0, 1500)}`).join('\n\n');
    },
  },
  {
    name: 'search_my_study',
    description: "Search everything the person has saved: notes, highlights, bookmarks, follow-ups, memory verses, study answers and study progress. Use a few topic words, or 'my recent notes' for the newest.",
    personal: true,
    schema: z.object({ query: z.string().min(2).max(100) }),
    json: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false },
    run: (input: { query: string }, ctx: ToolCtx) => {
      if (!ctx.allowNotes || !ctx.user) return 'The person has not shared their notes for this question.';
      const p = findRefs(input.query).flatMap((r) => r.passage ?? []);
      return ownStudy(ctx.user, input.query, searchTerms(input.query), p).text;
    },
  },
  {
    name: 'find_in_app',
    description: 'Find studies and written answers in this app on a topic. Each result has a link marker you can write in the reply.',
    schema: z.object({ topic: z.string().min(2).max(100) }),
    json: { type: 'object', properties: { topic: { type: 'string' } }, required: ['topic'], additionalProperties: false },
    run: (input: { topic: string }, ctx: ToolCtx) => {
      const found = ctx.user ? findInApp(ctx.user, searchTerms(input.topic), 5) : [];
      return found.length ? found.map((f) => `${f.link} ${f.title}: ${f.about}`).join('\n') : 'Nothing in the app matches that topic.';
    },
  },
  {
    name: 'read_study',
    description: 'Read a study found with find_in_app: its outline, and one session in full when a session number is given.',
    schema: z.object({ id: z.string().min(1).max(80), session: z.number().int().min(1).max(200).optional() }),
    json: { type: 'object', properties: { id: { type: 'string' }, session: { type: 'integer' } }, required: ['id'], additionalProperties: false },
    run: (input: { id: string; session?: number }, ctx: ToolCtx) => {
      if (!ctx.user) return 'That study is not available.';
      return studyText(loadStudy(ctx.user, input.id).doc, input.session && input.session - 1, 8000);
    },
  },
  {
    name: 'get_commentary',
    description: 'Read the reference notes in this app (such as Matthew Henry, John Gill or Dr. Gene Kim) on one verse. Name an author to read only that one.',
    schema: z.object({ reference: z.string().min(2).max(80), author: z.string().max(60).optional() }),
    json: { type: 'object', properties: { reference: ref, author: { type: 'string' } }, required: ['reference'], additionalProperties: false },
    run: (input: { reference: string; author?: string }) => {
      const p = parseRef(input.reference);
      if (!p) return `No such reference: ${input.reference}`;
      const wanted = input.author?.toLowerCase();
      const found = library.notesSources()
        .filter((s) => !s.optIn && !s.linksOnly && (!wanted || `${s.name} ${s.author}`.toLowerCase().includes(wanted)))
        .flatMap((s) => commentaryAt(s.id, p.start) ?? []).slice(0, 4);
      return found.length ? found.map((n) => `${n.title} on ${n.location}: ${n.text}`).join('\n\n') : 'No reference notes on that verse.';
    },
  },
];

export function runTool(name: string, input: unknown, ctx: ToolCtx): { ok: boolean; text: string } {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { ok: false, text: `Unknown tool ${name}` };
  const parsed = t.schema.safeParse(input);
  if (!parsed.success) return { ok: false, text: `INVALID_INPUT: ${parsed.error.issues.map((i) => i.message).join('; ')}` };
  try {
    return { ok: true, text: (t.run as (i: unknown, c: ToolCtx) => string)(parsed.data, ctx) };
  } catch (e) {
    return { ok: false, text: `The tool failed: ${(e as Error).message}` };
  }
}

/** Check every reference in a reply against the KJV and attach the verse text. */
export function checkReferences(text: string) {
  const seen = new Set<string>();
  const out: { text: string; ref: string | null; valid: boolean; start?: number; verse?: string }[] = [];
  for (const m of findRefs(text)) {
    const key = m.text.replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    if (!m.passage) {
      out.push({ text: key, ref: null, valid: false });
      continue;
    }
    const verses = library.passage(m.passage, 3);
    out.push({
      text: key,
      ref: formatPassage(m.passage),
      valid: true,
      start: m.passage.start,
      verse: verses.map((v) => v.text).join(' ') + (m.passage.end > verses[verses.length - 1].id ? ' …' : ''),
    });
  }
  return out;
}

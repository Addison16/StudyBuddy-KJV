import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { newId, parseRef, type AnswerDoc } from '@sb/shared';
import { requireUser, type SessionUser } from '../auth';
import { all, one, run } from '../db';
import { library } from '../library';
import { HttpError, bad, forbidden, getSettings, notFound, now, parse, saveSettings } from '../util';
import { reviews } from './studies';

const s = (max: number) => z.string().trim().max(max);
const answerSchema = z.object({
  group: s(60).min(1),
  question: s(300).min(5),
  sentence: s(400).min(5),
  bible: z.array(z.object({ ref: s(80), note: s(2000) })).max(20),
  thinking: z.array(s(3000)).max(20),
  evidence: z.array(z.object({ label: z.enum(['Established', 'Majority view', 'Debated']), claim: s(2000), source: s(400), url: s(400).optional() })).max(20),
  pushbacks: z.array(z.object({ objection: s(600), reply: s(4000) })).max(10),
  differ: s(4000).optional(),
  say: s(3000),
  deeper: z.object({ study: s(80).optional(), read: z.array(s(80)).max(20).optional(), further: z.array(s(300)).max(20).optional() }).default({}),
});

function builtins(): AnswerDoc[] {
  const rv = reviews();
  return library.content().answers.map((a) => {
    const r = rv[`answer:${a.id}`];
    return { ...a, origin: 'builtin', ...(r ? { status: r.status, reviewedBy: r.by, reviewedAt: r.at } : {}) };
  });
}

/** Answers members wrote. A taken-down answer is shown only to its author and admins, with the reason. */
function custom(viewer: SessionUser): AnswerDoc[] {
  const rv = reviews();
  return all<{ id: string; data: string; author: string | null; author_id: string | null; published: number; takedown: string | null }>(
    'SELECT a.id, a.data, a.author_id, a.published, a.takedown, u.display_name AS author FROM answers a LEFT JOIN users u ON u.id = a.author_id ORDER BY a.created_at',
  )
    .filter((r) => r.published || r.author_id === viewer.id || viewer.role === 'admin')
    .map((r) => {
      const review = rv[`answer:${r.id}`];
      const own = r.author_id === viewer.id || viewer.role === 'admin';
      return {
        ...(JSON.parse(r.data) as AnswerDoc),
        id: r.id,
        origin: 'user' as const,
        author: r.author ?? 'A member',
        authorId: r.author_id,
        live: !!r.published,
        takedown: own && r.takedown ? JSON.parse(r.takedown) : null,
        ...(review ? { status: review.status, reviewedBy: review.by, reviewedAt: review.at } : {}),
      };
    });
}

/** Every answer this person can open. */
export const visibleAnswers = (viewer: SessionUser) => [...builtins(), ...custom(viewer)] as AnswerDoc[];

export async function answerRoutes(app: FastifyInstance) {
  app.get('/api/v1/answers', async (req) => {
    return { answers: visibleAnswers(requireUser(req)) };
  });

  app.get('/api/v1/answers/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const a = visibleAnswers(u).find((x) => x.id === id);
    if (!a) throw notFound('That answer');
    return { answer: a };
  });

  const canWrite = (role: string, trusted: boolean) => role === 'admin' || trusted;

  app.post('/api/v1/answers', async (req) => {
    const u = requireUser(req);
    if (!canWrite(u.role, u.trusted)) throw forbidden('Only the admin and trusted members can add questions.');
    const body = parse(answerSchema, (req.body as { answer?: unknown })?.answer);
    const badRefs = body.bible.filter((b) => !parseRef(b.ref)).map((b) => b.ref);
    if (badRefs.length) throw new HttpError(400, 'bad_refs', `These are not KJV references: ${badRefs.join(', ')}`);
    const id = newId();
    run('INSERT INTO answers(id, author_id, data, published, created_at, updated_at) VALUES(?, ?, ?, 1, ?, ?)', id, u.id, JSON.stringify({ ...body, status: 'draft' }), now(), now());
    return { id };
  });

  app.put('/api/v1/answers/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const row = one<{ author_id: string }>('SELECT author_id FROM answers WHERE id = ?', id);
    if (!row) throw notFound('That answer');
    if (row.author_id !== u.id && u.role !== 'admin') throw forbidden();
    const body = parse(answerSchema, (req.body as { answer?: unknown })?.answer);
    if (body.bible.some((b) => !parseRef(b.ref))) throw bad('Every Bible reference must exist in the KJV.');
    // Answers go up straight away, so saving a taken-down answer shares it again. The board still shows its history.
    run('UPDATE answers SET data = ?, published = 1, updated_at = ? WHERE id = ?', JSON.stringify({ ...body, status: 'draft' }), now(), id);
    const settings = getSettings() as unknown as { reviews?: Record<string, unknown> };
    if (settings.reviews?.[`answer:${id}`]) {
      const { [`answer:${id}`]: _old, ...rest } = settings.reviews;
      void _old;
      saveSettings({ reviews: rest } as never);
    }
    return { ok: true };
  });

  app.delete('/api/v1/answers/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const row = one<{ author_id: string }>('SELECT author_id FROM answers WHERE id = ?', id);
    if (!row) throw notFound('That answer');
    if (row.author_id !== u.id && u.role !== 'admin') throw forbidden();
    run('DELETE FROM answers WHERE id = ?', id);
    return { ok: true };
  });

  // The built-in library content (studies, answers, templates, word helper, plans) for the offline pack.
  app.get('/api/v1/library/content', async (req) => {
    requireUser(req);
    return library.content();
  });
}

import { createReadStream, existsSync, statSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { formatPassage, formatVerse, parseRef } from '@sb/shared';
import { requireUser } from '../auth';
import { dict } from '../dict';
import { library } from '../library';
import { bad, notFound } from '../util';

export async function bibleRoutes(app: FastifyInstance) {
  app.get('/api/v1/bible/passage', async (req) => {
    requireUser(req);
    const { ref } = req.query as { ref?: string };
    const p = ref ? parseRef(ref) : null;
    if (!p) throw bad('That is not a Bible reference the KJV holds.');
    return { ref: formatPassage(p), passage: p, verses: library.passage(p, 500) };
  });

  app.get('/api/v1/bible/search', async (req) => {
    requireUser(req);
    const q = req.query as { q?: string; book?: string; testament?: 'OT' | 'NT' };
    return library.search(q.q ?? '', { book: q.book ? Number(q.book) : undefined, testament: q.testament, limit: 200 });
  });

  app.get('/api/v1/bible/strongs/:id', async (req) => {
    requireUser(req);
    const { id } = req.params as { id: string };
    const e = library.strongs(id);
    if (!e) throw notFound(`Strong's ${id}`);
    const uses = library.strongsUsage(id);
    return { id: id.toUpperCase(), entry: e, count: uses.length, sample: uses.slice(0, 50).map((v) => ({ id: v, ref: formatVerse(v), text: library.verse(v) })) };
  });

  app.get('/api/v1/bible/related', async (req) => {
    requireUser(req);
    const { ref } = req.query as { ref?: string };
    const p = ref ? parseRef(ref) : null;
    if (!p) throw bad('That is not a Bible reference the KJV holds.');
    return {
      related: library.related(p.start).map(([s, e]) => ({ start: s, end: e ?? s, ref: formatPassage({ start: s, end: e ?? s }), text: library.verse(s) })),
    };
  });

  // ---------------------------------------------------------------- reference notes

  app.get('/api/v1/notes', async (req) => {
    requireUser(req);
    return { sources: library.notesSources() };
  });

  /** One book of one notes source, gzipped JSON (NotesBook), sent as raw bytes like the packs below. */
  app.get('/api/v1/notes/:source/:book', async (req, reply) => {
    requireUser(req);
    const { source, book } = req.params as { source: string; book: string };
    const file = /^[a-z]+$/.test(source) && /^[1-3A-Z]{3}$/.test(book) ? library.notesFile(source, book) : null;
    if (!file) throw notFound('Those notes');
    reply.header('content-type', 'application/octet-stream');
    reply.header('content-length', String(statSync(file).size));
    reply.header('cache-control', 'private, max-age=0, must-revalidate');
    reply.header('x-pack-gzip', '1');
    return reply.send(createReadStream(file));
  });

  /** A whole document that comes with a notes source (Dr. Hovind's seminar notebook), sent as it is. */
  app.get('/api/v1/notes/:source/files/:name', async (req, reply) => {
    requireUser(req);
    const { source, name } = req.params as { source: string; name: string };
    const doc = /^[a-z]+$/.test(source) && /^[\w.-]+$/.test(name) ? library.notesDocument(source, name) : null;
    if (!doc || !existsSync(doc.path)) throw notFound('That document');
    reply.header('content-type', doc.type);
    reply.header('content-length', String(statSync(doc.path).size));
    reply.header('content-disposition', `inline; filename="${name}"`);
    reply.header('cache-control', 'private, max-age=86400');
    return reply.send(createReadStream(doc.path));
  });

  // ---------------------------------------------------------------- Bible dictionaries and topical indexes

  app.get('/api/v1/dict', async (req) => {
    requireUser(req);
    return { sources: dict.sources() };
  });

  app.get('/api/v1/dict/search', async (req) => {
    requireUser(req);
    const { q } = req.query as { q?: string };
    return { results: dict.search(String(q ?? '').slice(0, 80)) };
  });

  /** Where a verse is cited in the dictionaries and topical indexes, and the headwords that name its words. */
  app.get('/api/v1/dict/verse/:id', async (req) => {
    requireUser(req);
    const v = Number((req.params as { id: string }).id);
    const text = Number.isInteger(v) ? library.verse(v) : undefined;
    if (!text) throw notFound('That verse');
    return dict.verse(v, text);
  });

  app.get('/api/v1/dict/:source/:key', async (req) => {
    requireUser(req);
    const { source, key } = req.params as { source: string; key: string };
    const a = /^[a-z]+$/.test(source) && key.length <= 120 ? dict.article(source, key) : null;
    if (!a) throw notFound('That article');
    return a;
  });

  // ---------------------------------------------------------------- offline packs

  app.get('/api/v1/packs', async (req) => {
    requireUser(req);
    return { packs: library.packs() };
  });

  app.get('/api/v1/packs/:id', async (req, reply) => {
    requireUser(req);
    const { id } = req.params as { id: string };
    const pack = library.packs().find((p) => p.id === id);
    if (!pack) throw notFound('That download');
    const file = library.packFile(id);
    const size = statSync(file).size;
    // Sent as raw bytes (not transfer-compressed) so the app can show true download progress and unzip it itself.
    reply.header('content-type', 'application/octet-stream');
    reply.header('content-length', String(size));
    reply.header('cache-control', 'private, max-age=0, must-revalidate');
    reply.header('x-pack-gzip', id === 'content' ? '0' : '1');
    return reply.send(createReadStream(file));
  });
}

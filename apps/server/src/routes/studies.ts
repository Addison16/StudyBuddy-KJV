import { createHash } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { z } from 'zod';
import { STUDY_BOOK_KEYS, COVER_FILE_ID, COVER_PRESETS, COVER_TONES, defaultCover, newId, parseRef, shelfForDepth, type StudyDoc, type StudySummary } from '@sb/shared';
import { requireAdmin, requireUser, type SessionUser } from '../auth';
import { all, one, run, tx } from '../db';
import { library } from '../library';
import { HttpError, audit, bad, forbidden, getSettings, notFound, now, parse, saveSettings, type ServerSettings } from '../util';
import { coverFile, storeFileFromBuffer, studyFile } from './uploads';

// Limits for unpacking an imported study file.
const IMPORT_MAX_ENTRIES = 500;
const IMPORT_MAX_BYTES = 200 * 1024 * 1024;
const IMPORT_MAX_JSON = 4 * 1024 * 1024;

/**
 * Unpacks a .sbstudy file. Only study.json and files/ are read, and their unpacked size is
 * checked against the limits before anything is unpacked, so a small file cannot expand into gigabytes.
 */
export function unpackStudyFile(data: Uint8Array): Record<string, Uint8Array> {
  let count = 0;
  let total = 0;
  let tooBig = false;
  try {
    return unzipSync(data, {
      filter: (e) => {
        const wanted = e.name === 'study.json' || /^files\/[\w-]+\.\w{1,8}$/.test(e.name);
        if (!wanted) return false;
        count++;
        total += e.originalSize;
        if (count > IMPORT_MAX_ENTRIES || total > IMPORT_MAX_BYTES || (e.name === 'study.json' && e.originalSize > IMPORT_MAX_JSON)) {
          tooBig = true;
          throw new Error('too large');
        }
        return true;
      },
    });
  } catch {
    if (tooBig) throw bad('That study file is too large to import.');
    throw bad('That file is not a study file.');
  }
}

const text = (max: number) => z.string().max(max);
const blockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('read'), ref: text(120), focus: text(400).optional() }),
  z.object({ type: z.literal('teach'), text: text(20000),
    compare: z.object({ study: z.string().regex(/^[a-z0-9-]{1,80}$/), session: z.number().int().min(1).max(120) }).optional(),
    media: z.array(z.object({ fileId: z.string().max(40), name: text(200), kind: z.enum(['image', 'pdf']) })).max(12).optional() }),
  z.object({ type: z.literal('reflect'), prompt: text(2000) }),
  z.object({ type: z.literal('check'), prompt: text(2000), options: z.array(text(400)).min(2).max(6), answer: z.number().int().min(0).max(5), explain: text(2000).optional() }),
  z.object({ type: z.literal('memorize'), ref: text(120) }),
  z.object({ type: z.literal('pray'), prompt: text(2000) }),
  z.object({ type: z.literal('act'), prompt: text(2000) }),
  z.object({ type: z.literal('followup'), prompt: text(2000) }),
]);

const position = z.number().int().min(0).max(100).optional();
const framing = { x: position, y: position, zoom: z.number().int().min(100).max(250).optional(), tone: z.enum(COVER_TONES).optional() };
export const studySchema = z.object({
  format: z.literal(1).default(1),
  sourceBook: z.enum(STUDY_BOOK_KEYS).optional(),
  cover: z.union([
    z.strictObject({ preset: z.enum(COVER_PRESETS), ...framing }),
    z.strictObject({ fileId: z.string().regex(COVER_FILE_ID), ...framing }),
  ]).optional(),
  title: z.string().trim().min(1).max(120),
  promise: text(240).default(''),
  summary: text(4000).optional(),
  depth: z.number().int().min(1).max(4),
  tags: z.array(text(40)).max(12).optional(),
  learn: z.array(text(300)).max(12).optional(),
  before: z.array(text(300)).max(12).optional(),
  minutes: z.number().int().min(1).max(240).optional(),
  sessions: z.array(z.object({ title: z.string().trim().min(1).max(160), minutes: z.number().int().min(1).max(240).optional(), blocks: z.array(blockSchema).max(60) })).max(120),
  author: z.object({ name: text(80), id: text(40).optional() }).optional(),
  credit: text(300).optional(),
  review: z.object({ status: z.enum(['draft', 'reviewed']), by: text(80).optional(), at: text(40).optional() }).optional(),
});

function checkCover(doc: StudyDoc, ownerId: string) {
  if (doc.cover && 'fileId' in doc.cover && !coverFile(ownerId, doc.cover.fileId)) {
    throw bad('That cover is unavailable. Choose another image or restore the default cover.');
  }
}

// The exact JSON persisted by the save is the only document a publish can select.
function draftRevision(draft: string) {
  return createHash('sha256').update(draft).digest('hex');
}

/** Every Bible reference in a study must exist in the KJV. */
export function checkStudyRefs(doc: StudyDoc): string[] {
  const problems: string[] = [];
  doc.sessions.forEach((s, si) =>
    s.blocks.forEach((b, bi) => {
      if (b.type === 'read' && b.focus?.trim() && !parseRef(b.focus)) {
        problems.push(`Check the focus reference in session ${si + 1}, step ${bi + 1}.`);
      }
      if ((b.type === 'read' || b.type === 'memorize') && !parseRef(b.ref)) {
        problems.push(`Session ${si + 1}, step ${bi + 1}: "${b.ref}" is not a KJV reference.`);
      }
    }),
  );
  return problems;
}

interface StudyRow {
  id: string;
  owner_id: string;
  title: string;
  depth: number;
  visibility: 'private' | 'public';
  status: 'draft' | 'published';
  current_version: number;
  draft: string;
  copied_from: string | null;
  review: 'draft' | 'reviewed';
  takedown: string | null;
  created_at: number;
  updated_at: number;
  owner_name?: string;
}

export function reviews(): Record<string, { status: 'draft' | 'reviewed'; by?: string; at?: string }> {
  return ((getSettings() as unknown as Record<string, unknown>).reviews as Record<string, { status: 'draft' | 'reviewed'; by?: string; at?: string }>) ?? {};
}

const minutesOf = (d: StudyDoc) =>
  d.minutes ?? (d.sessions.length ? Math.round(d.sessions.reduce((a, s) => a + (s.minutes ?? 15), 0) / d.sessions.length) : 15);

const refsOf = (d: StudyDoc) => [...new Set(d.sessions.flatMap((s) => s.blocks.filter((b) => b.type === 'read').map((b) => (b as { ref: string }).ref)))].slice(0, 40);

function builtinSummaries(): StudySummary[] {
  const rv = reviews();
  return library.content().studies.map((s) => ({
    id: s.id,
    cover: s.cover ?? defaultCover(s.id),
    title: s.title,
    promise: s.promise,
    depth: s.depth,
    shelf: shelfForDepth(s.depth),
    sessions: s.sessions.length,
    minutes: minutesOf(s),
    tags: s.tags ?? [],
    origin: 'builtin',
    author: s.author?.name ?? 'Study Buddy',
    visibility: 'public',
    status: 'published',
    review: rv[`study:${s.id}`]?.status ?? s.review?.status ?? 'draft',
    version: 1,
    order: s.order,
    refs: refsOf(s),
  }));
}

function rowSummary(r: StudyRow, doc: StudyDoc, viewer: SessionUser): StudySummary {
  const seesTakedown = r.takedown && (viewer.id === r.owner_id || viewer.role === 'admin');
  return {
    id: r.id,
    cover: doc.cover,
    title: doc.title,
    promise: doc.promise,
    depth: doc.depth,
    shelf: shelfForDepth(doc.depth),
    sessions: doc.sessions.length,
    minutes: minutesOf(doc),
    tags: doc.tags ?? [],
    origin: 'user',
    author: r.owner_name ?? doc.author?.name ?? 'A member',
    ownerId: r.owner_id,
    visibility: r.visibility,
    status: r.status,
    review: r.review,
    version: r.current_version,
    updatedAt: new Date(r.updated_at).toISOString(),
    refs: refsOf(doc),
    takedown: seesTakedown ? JSON.parse(r.takedown!) : null,
  };
}

function publishedDoc(r: StudyRow): StudyDoc | null {
  if (!r.current_version) return null;
  const v = one<{ data: string }>('SELECT data FROM study_versions WHERE study_id = ? AND version = ?', r.id, r.current_version);
  return v ? JSON.parse(v.data) : null;
}

function getRow(id: string) {
  return one<StudyRow>('SELECT s.*, u.display_name AS owner_name FROM studies s LEFT JOIN users u ON u.id = s.owner_id WHERE s.id = ?', id);
}

function canSee(u: SessionUser, r: StudyRow) {
  return r.owner_id === u.id || u.role === 'admin' || (r.visibility === 'public' && r.status === 'published');
}

/** A study the person may open: built-in, their own, or public on this server. */
export function loadStudy(u: SessionUser, id: string, wantDraft = false) {
  const builtin = library.content().studies.find((s) => s.id === id);
  if (builtin) {
    const rv = reviews()[`study:${id}`];
    const summary = builtinSummaries().find((s) => s.id === id)!;
    return { doc: { ...builtin, cover: summary.cover, review: rv ?? builtin.review }, summary, canEdit: false, draft: false };
  }
  const r = getRow(id);
  if (!r || !canSee(u, r)) throw notFound('That study');
  const mine = r.owner_id === u.id;
  const draft = mine && (wantDraft || !r.current_version);
  const doc = draft ? (JSON.parse(r.draft) as StudyDoc) : publishedDoc(r) ?? (JSON.parse(r.draft) as StudyDoc);
  // Review access to a non-public study must not grant access to its
  // author's private upload through the document, a copy or an export.
  if (!mine && (r.visibility !== 'public' || r.status !== 'published') && doc.cover && 'fileId' in doc.cover) {
    delete doc.cover;
  }
  doc.id = r.id;
  doc.author = { name: r.owner_name ?? 'A member', id: r.owner_id };
  return { doc, summary: rowSummary(r, doc, u), canEdit: mine, draft };
}

function ownRow(u: SessionUser, id: string) {
  const r = getRow(id);
  if (!r) throw notFound('That study');
  if (r.owner_id !== u.id) throw forbidden('Only the author can change this study.');
  return r;
}

/** Every study this person can open: built-in, their own, and those shared on this server. */
export function visibleStudies(u: SessionUser): StudySummary[] {
  const rows = all<StudyRow>(
    `SELECT s.*, u.display_name AS owner_name FROM studies s LEFT JOIN users u ON u.id = s.owner_id
     WHERE s.owner_id = ? OR (s.visibility = 'public' AND s.status = 'published')
     ORDER BY s.updated_at DESC`,
    u.id,
  );
  const user = rows.map((r) => {
    const doc = (r.owner_id === u.id ? JSON.parse(r.draft) : publishedDoc(r) ?? JSON.parse(r.draft)) as StudyDoc;
    return rowSummary(r, doc, u);
  });
  return [...builtinSummaries(), ...user];
}

export async function studyRoutes(app: FastifyInstance) {
  app.get('/api/v1/studies', async (req) => {
    const u = requireUser(req);
    return { studies: visibleStudies(u) };
  });

  app.get('/api/v1/studies/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const { draft } = req.query as { draft?: string };
    const s = loadStudy(u, id, draft === '1');
    const row = s.draft ? ownRow(u, id) : undefined;
    return {
      study: s.doc, summary: s.summary, canEdit: s.canEdit, isDraft: s.draft, problems: checkStudyRefs(s.doc),
      revision: row && draftRevision(row.draft),
      isDraftChanged: row && row.draft !== JSON.stringify(publishedDoc(row)),
    };
  });

  app.post('/api/v1/studies', async (req) => {
    const u = requireUser(req);
    const doc = parse(studySchema, (req.body as { study?: unknown })?.study) as StudyDoc;
    checkCover(doc, u.id);
    const id = newId();
    run(
      'INSERT INTO studies(id, owner_id, title, depth, draft, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?)',
      id, u.id, doc.title, doc.depth, JSON.stringify(doc), now(), now(),
    );
    return { id, revision: draftRevision(JSON.stringify(doc)), problems: checkStudyRefs(doc) };
  });

  app.put('/api/v1/studies/:id', { bodyLimit: 4 * 1024 * 1024 }, async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const row = ownRow(u, id);
    const expected = (req.body as { expected?: string })?.expected;
    if (expected !== undefined && expected !== draftRevision(row.draft)) {
      throw new HttpError(409, 'draft_changed', 'Another edit was saved. Review the newer draft before replacing it.');
    }
    const doc = parse(studySchema, (req.body as { study?: unknown })?.study) as StudyDoc;
    checkCover(doc, u.id);
    run('UPDATE studies SET title = ?, depth = ?, draft = ?, updated_at = ? WHERE id = ?', doc.title, doc.depth, JSON.stringify(doc), now(), id);
    return { ok: true, revision: draftRevision(JSON.stringify(doc)), problems: checkStudyRefs(doc) };
  });

  app.post('/api/v1/studies/:id/publish', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const { visibility, revision } = parse(z.object({
      visibility: z.enum(['private', 'public']),
      revision: z.string().length(64),
    }), req.body);
    const r = ownRow(u, id);
    if (draftRevision(r.draft) !== revision) {
      throw new HttpError(409, 'draft_changed', 'The draft changed after you saved. Reload and review the latest version before publishing.');
    }
    const doc = JSON.parse(r.draft) as StudyDoc;
    checkCover(doc, u.id);
    const problems = checkStudyRefs(doc);
    if (problems.length) throw new HttpError(400, 'bad_refs', 'Fix the Bible references first.', problems);
    if (!doc.sessions.length) throw bad('Add at least one session before publishing.');
    for (const [i, session] of doc.sessions.entries()) {
      if (!session.blocks.length) throw bad(`Add at least one step to session ${i + 1}.`);
      for (const [j, block] of session.blocks.entries()) {
        if (('prompt' in block && !block.prompt.trim()) || (block.type === 'teach' && !block.text.trim() && !block.media?.length)) {
          throw bad(`Add text to session ${i + 1}, step ${j + 1}.`);
        }
        if (block.type === 'check' && (!block.options[block.answer]?.trim() || block.options.some(o => !o.trim()))) {
          throw bad(`Complete the choices and select a valid answer in session ${i + 1}, step ${j + 1}.`);
        }
      }
    }
    // Shared studies go up straight away. Admins look them over on the review board and can take one down.
    const vis = visibility;
    const version = r.current_version + 1;
    tx(() => {
      run('INSERT INTO study_versions(study_id, version, data, published_at) VALUES(?, ?, ?, ?)', id, version, JSON.stringify(doc), now());
      // A new version needs a fresh look, so it shows as not yet reviewed.
      run("UPDATE studies SET status = 'published', current_version = ?, visibility = ?, review = 'draft', title = ?, updated_at = ? WHERE id = ?", version, vis, doc.title, now(), id);
    });
    if (vis === 'public') audit(req, 'study.published', { id, title: doc.title });
    return { version, visibility: vis };
  });

  app.post('/api/v1/studies/:id/visibility', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const { visibility } = parse(z.object({ visibility: z.enum(['private', 'public']) }), req.body);
    const r = ownRow(u, id);
    if (!r.current_version) throw bad('Publish the study first.');
    const vis = visibility;
    run('UPDATE studies SET visibility = ?, updated_at = ? WHERE id = ?', vis, now(), id);
    return { visibility: vis };
  });

  app.delete('/api/v1/studies/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const r = getRow(id);
    if (!r) throw notFound('That study');
    if (r.owner_id !== u.id && u.role !== 'admin') throw forbidden();
    run('DELETE FROM studies WHERE id = ?', id);
    if (r.owner_id !== u.id) audit(req, 'study.removed', { id, title: r.title });
    return { ok: true };
  });

  app.post('/api/v1/studies/:id/copy', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const s = loadStudy(u, id);
    const doc: StudyDoc = structuredClone(s.doc);
    // A member's copy must keep working if the original is made private.
    if (doc.cover && 'fileId' in doc.cover && s.summary.ownerId !== u.id) {
      const f = coverFile(s.summary.ownerId, doc.cover.fileId);
      if (f) doc.cover.fileId = (await storeFileFromBuffer(u.id, readFileSync(f.path), 'cover.webp', 'cover')).id;
      else delete doc.cover;
    }
    const original = s.summary.author;
    doc.credit = `Adapted from "${s.doc.title}" by ${original}`;
    doc.title = `${doc.title} (my copy)`;
    delete doc.id;
    delete doc.review;
    doc.author = { name: u.displayName, id: u.id };
    const newIdv = newId();
    run(
      'INSERT INTO studies(id, owner_id, title, depth, draft, copied_from, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)',
      newIdv, u.id, doc.title, doc.depth, JSON.stringify(doc), id, now(), now(),
    );
    return { id: newIdv };
  });

  app.get('/api/v1/studies/:id/export', async (req, reply) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const s = loadStudy(u, id, (req.query as { draft?: string }).draft === '1');
    const doc: StudyDoc = structuredClone(s.doc);
    const files: Record<string, Uint8Array> = {};
    if (doc.cover && 'fileId' in doc.cover) {
      const f = coverFile(s.summary.ownerId, doc.cover.fileId);
      if (f) files[`files/${doc.cover.fileId}.webp`] = readFileSync(f.path);
      else delete doc.cover;
    }
    for (const sess of doc.sessions) {
      for (const b of sess.blocks) {
        if (b.type !== 'teach' || !b.media) continue;
        for (const m of b.media) {
          const f = studyFile(m.fileId);
          // The same rule as downloading the file: someone else's private file never goes into an export.
          if (!f || (f.visibility === 'owner' && f.owner_id !== u.id)) continue;
          const ext = m.kind === 'pdf' ? 'pdf' : f.mime.split('/')[1] ?? 'bin';
          const name = `files/${m.fileId}.${ext}`;
          files[name] = readFileSync(f.path);
        }
      }
    }
    const manifest = { format: 1, kind: 'study-buddy-study', exportedAt: new Date().toISOString(), study: { ...doc, author: { name: s.summary.author } } };
    const zip = zipSync({ 'study.json': strToU8(JSON.stringify(manifest, null, 2)), ...files }, { level: 6 });
    const safe = doc.title.replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'study';
    reply.header('content-type', 'application/zip');
    reply.header('content-disposition', `attachment; filename="${safe}.sbstudy"`);
    return reply.send(Buffer.from(zip));
  });

  app.post('/api/v1/studies/import', async (req) => {
    const u = requireUser(req);
    const { fileId } = parse(z.object({ fileId: z.string() }), req.body);
    const f = one<{ path: string; owner_id: string; purpose: string }>('SELECT path, owner_id, purpose FROM files WHERE id = ?', fileId);
    if (!f || f.owner_id !== u.id || f.purpose !== 'import') throw notFound('That study file');
    const entries = unpackStudyFile(readFileSync(f.path));
    if (!entries['study.json']) throw bad('That file has no study inside it.');
    let manifest: { study?: unknown };
    try {
      manifest = JSON.parse(strFromU8(entries['study.json']));
    } catch {
      throw bad('The study inside that file is damaged.');
    }
    const doc = parse(studySchema, manifest.study) as StudyDoc;
    const problems = checkStudyRefs(doc);
    // File IDs in a bundle are only archive keys, never references to this server.
    if (doc.cover && 'fileId' in doc.cover) {
      const bytes = entries[`files/${doc.cover.fileId}.webp`];
      if (!bytes) delete doc.cover;
      else {
        try {
          doc.cover.fileId = (await storeFileFromBuffer(u.id, Buffer.from(bytes), 'cover.webp', 'cover')).id;
        } catch (e) {
          if (e instanceof HttpError && e.status === 413) throw e;
          delete doc.cover;
        }
      }
    }
    // Pictures and handouts come along, re-checked and re-encoded like any upload.
    for (const sess of doc.sessions) {
      for (const b of sess.blocks) {
        if (b.type !== 'teach' || !b.media) continue;
        const kept = [];
        for (const m of b.media) {
          const entry = Object.keys(entries).find((k) => k.startsWith(`files/${m.fileId}.`));
          if (!entry) continue;
          try {
            const stored = await storeFileFromBuffer(u.id, Buffer.from(entries[entry]), m.name, 'study');
            kept.push({ ...m, fileId: stored.id });
          } catch {
            /* a file that fails the checks is left out */
          }
        }
        b.media = kept;
      }
    }
    const original = (doc.author?.name ?? 'someone').slice(0, 80);
    doc.credit = doc.credit ?? `Imported from a study file by ${original}`;
    doc.author = { name: u.displayName, id: u.id };
    delete doc.review;
    const id = newId();
    run('INSERT INTO studies(id, owner_id, title, depth, draft, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?)', id, u.id, doc.title, doc.depth, JSON.stringify(doc), now(), now());
    run('DELETE FROM files WHERE id = ?', fileId);
    rmSync(f.path, { force: true });
    return { id, problems };
  });

  // ---------------------------------------------------------------- review badges (Draft or Reviewed)

  app.post('/api/v1/review/:kind/:id', async (req) => {
    const u = requireAdmin(req);
    const { kind, id } = req.params as { kind: 'study' | 'answer'; id: string };
    const { status } = parse(z.object({ status: z.enum(['draft', 'reviewed']) }), req.body);
    if (kind !== 'study' && kind !== 'answer') throw bad('Unknown kind');
    const row = kind === 'study' ? getRow(id) : null;
    if (row) {
      run('UPDATE studies SET review = ? WHERE id = ?', status, id);
    } else {
      const all = { ...reviews(), [`${kind}:${id}`]: { status, by: u.displayName, at: new Date().toISOString().slice(0, 10) } };
      saveSettings({ reviews: all } as Partial<ServerSettings>);
    }
    audit(req, `${kind}.review`, { id, status });
    return { ok: true };
  });
}

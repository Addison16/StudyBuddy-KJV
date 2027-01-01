// Resumable uploads using the tus protocol (core + creation + termination), and protected file downloads.
// A file travels in pieces and the server remembers how much has arrived, so a dropped connection or a
// closed app resumes from the same point.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { newId } from '@sb/shared';
import { requireUser } from '../auth';
import { paths } from '../config';
import { all, one, run } from '../db';
import { library } from '../library';
import { HttpError, forbidden, getSettings, notFound, now } from '../util';

const TUS = { 'Tus-Resumable': '1.0.0' };
const PURPOSES = ['note', 'study', 'avatar', 'import', 'cover'] as const;
type Purpose = (typeof PURPOSES)[number];

// Built-in handouts live in the image and never enter a user's upload quota.
// The same lookup is used for downloads and study exports, including copies.
export function studyFile(id: string) {
  const path = library.studyHandout(id);
  if (path) {
    if (!existsSync(path)) return undefined;
    return { path, name: id.slice('builtin-'.length), size: statSync(path).size, mime: 'application/pdf', visibility: 'builtin', owner_id: null };
  }
  return one<{ owner_id: string; purpose: Purpose; mime: string; path: string; name: string; visibility: string; size: number }>('SELECT * FROM files WHERE id = ?', id);
}

export function coverFile(ownerId: string | undefined, fileId: string) {
  const f = studyFile(fileId);
  return f && 'purpose' in f && f.purpose === 'cover' && f.owner_id === ownerId && existsSync(f.path) ? f : undefined;
}

// A cover stays private unless this very file is on the current, shared
// version of the owner's study. A draft edit never changes that version.
function sharedCover(studyId: string, ownerId: string, fileId: string) {
  return one(`SELECT 1 FROM studies s JOIN study_versions v ON v.study_id = s.id AND v.version = s.current_version
    WHERE s.id = ? AND s.owner_id = ? AND s.visibility = 'public' AND s.status = 'published'
    AND json_extract(v.data, '$.cover.fileId') = ?`, studyId, ownerId, fileId);
}

function checkStorage(ownerId: string, length: number) {
  const s = getSettings();
  if (length > s.uploadLimitMb * 1024 * 1024) {
    throw new HttpError(413, 'too_large', `That file is larger than this server's limit of ${s.uploadLimitMb} MB.`);
  }
  const limitMb = one<{ storage_limit_mb: number | null }>('SELECT storage_limit_mb FROM users WHERE id = ?', ownerId)?.storage_limit_mb ?? s.storageMb;
  const used = one<{ n: number }>('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE owner_id = ?', ownerId)?.n ?? 0;
  if (used + length > limitMb * 1024 * 1024) throw new HttpError(413, 'quota', `This would go past your storage allowance of ${limitMb} MB.`);
}

function sniff(buf: Buffer): 'jpeg' | 'png' | 'webp' | 'pdf' | 'zip' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return 'zip';
  return null;
}

/** Check a finished file by its contents (never its name), re-encode pictures, and store it under a random name. */
export async function storeFileFromBuffer(ownerId: string, buf: Buffer, name: string, purpose: Purpose, uploadId?: string) {
  const kind = sniff(buf);
  if (!kind) throw new HttpError(415, 'bad_type', 'That kind of file is not allowed. Use a JPEG, PNG or WebP picture, a PDF, or a study file.');
  if (kind === 'zip' && purpose !== 'import') throw new HttpError(415, 'bad_type', 'Study files can only be imported from the Studies page.');
  if (purpose === 'import' && kind !== 'zip') throw new HttpError(415, 'bad_type', 'That is not a study file.');
  if (purpose === 'avatar' && (kind === 'pdf' || kind === 'zip')) throw new HttpError(415, 'bad_type', 'A profile picture must be a picture.');
  if (purpose === 'cover' && kind === 'pdf') throw new HttpError(415, 'bad_type', 'Choose a JPEG, PNG or WebP picture for the cover.');
  let out: Buffer = buf;
  let mime = kind === 'pdf' ? 'application/pdf' : kind === 'zip' ? 'application/zip' : 'image/webp';
  if (kind === 'jpeg' || kind === 'png' || kind === 'webp') {
    // Re-encoding strips location data and anything hidden in the file.
    const size = purpose === 'avatar' ? 512 : purpose === 'cover' ? 1200 : 2400;
    out = await sharp(buf, { limitInputPixels: 80_000_000 }).rotate().resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    mime = 'image/webp';
  }
  // Covers can also arrive through Copy and adapt or a .sbstudy import.
  if (purpose === 'cover') checkStorage(ownerId, out.length);
  const id = newId();
  const dir = join(paths.uploads, id.slice(-2));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, id);
  writeFileSync(file, out);
  run(
    'INSERT INTO files(id, owner_id, upload_id, purpose, mime, size, name, path, visibility, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, ownerId, uploadId ?? null, purpose, mime, out.length, name.slice(0, 200), file, purpose === 'study' || purpose === 'avatar' ? 'members' : 'owner', now(),
  );
  return { id, mime, size: out.length };
}

function parseMetadata(h?: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of (h ?? '').split(',')) {
    const [k, v] = pair.trim().split(' ');
    if (k) out[k] = v ? Buffer.from(v, 'base64').toString('utf8') : '';
  }
  return out;
}

interface UploadRow {
  id: string;
  owner_id: string;
  length: number;
  offset: number;
  metadata: string;
  finished_at: number | null;
  file_id: string | null;
  error: string | null;
}

export async function uploadRoutes(app: FastifyInstance) {
  mkdirSync(paths.incoming, { recursive: true });
  app.addContentTypeParser('application/offset+octet-stream', (_req, _payload, done) => done(null));

  app.options('/api/v1/uploads', async (_req, reply) => {
    reply.headers({ ...TUS, 'Tus-Version': '1.0.0', 'Tus-Extension': 'creation,termination', 'Tus-Max-Size': String(getSettings().uploadLimitMb * 1024 * 1024) });
    return reply.code(204).send();
  });

  app.post('/api/v1/uploads', async (req, reply) => {
    const u = requireUser(req);
    const length = Number(req.headers['upload-length']);
    if (!Number.isFinite(length) || length <= 0) throw new HttpError(400, 'bad_length', 'The upload has no size.');
    const meta = parseMetadata(req.headers['upload-metadata'] as string | undefined);
    const purpose = (meta.purpose ?? 'note') as Purpose;
    if (!PURPOSES.includes(purpose)) throw new HttpError(400, 'bad_purpose', 'Unknown upload purpose.');
    checkStorage(u.id, length);
    const id = newId();
    run('INSERT INTO uploads(id, owner_id, length, offset, metadata, created_at) VALUES(?, ?, ?, 0, ?, ?)', id, u.id, length, JSON.stringify(meta), now());
    writeFileSync(join(paths.incoming, id), Buffer.alloc(0));
    reply.headers({ ...TUS, Location: `/api/v1/uploads/${id}` });
    return reply.code(201).send();
  });

  const getUpload = (req: { params: unknown }, userId: string) => {
    const { id } = req.params as { id: string };
    const up = one<UploadRow>('SELECT * FROM uploads WHERE id = ?', id);
    if (!up || up.owner_id !== userId) throw notFound('That upload');
    return up;
  };

  app.head('/api/v1/uploads/:id', async (req, reply) => {
    const u = requireUser(req);
    const up = getUpload(req, u.id);
    reply.headers({ ...TUS, 'Upload-Offset': String(up.offset), 'Upload-Length': String(up.length), 'Cache-Control': 'no-store' });
    return reply.code(200).send();
  });

  app.patch('/api/v1/uploads/:id', async (req, reply) => {
    const u = requireUser(req);
    const up = getUpload(req, u.id);
    if (req.headers['content-type'] !== 'application/offset+octet-stream') throw new HttpError(415, 'bad_type', 'Wrong content type for an upload piece.');
    const offset = Number(req.headers['upload-offset']);
    if (offset !== up.offset) throw new HttpError(409, 'offset', 'The upload offset does not match.');
    if (up.finished_at) {
      reply.headers({ ...TUS, 'Upload-Offset': String(up.offset) });
      return reply.code(204).send();
    }
    const file = join(paths.incoming, up.id);
    let received = 0;
    const tooBig = await new Promise<boolean>((resolve, reject) => {
      const ws = createWriteStream(file, { flags: 'a' });
      let over = false;
      req.raw.on('data', (chunk: Buffer) => {
        if (over) return;
        if (up.offset + received + chunk.length > up.length) {
          over = true;
          ws.end();
          return;
        }
        received += chunk.length;
        if (!ws.write(chunk)) {
          req.raw.pause();
          ws.once('drain', () => req.raw.resume());
        }
      });
      // A dropped connection still keeps what arrived, so the next attempt continues from there.
      req.raw.on('end', () => ws.end(() => resolve(over)));
      req.raw.on('aborted', () => ws.end(() => resolve(over)));
      req.raw.on('error', () => ws.end(() => resolve(over)));
      ws.on('error', reject);
    });
    const newOffset = Math.min(statSync(file).size, up.length);
    run('UPDATE uploads SET offset = ? WHERE id = ?', newOffset, up.id);
    if (tooBig) throw new HttpError(413, 'too_large', 'The upload is larger than it said it would be.');
    let fileId: string | null = null;
    if (newOffset === up.length) {
      const meta = JSON.parse(up.metadata ?? '{}') as Record<string, string>;
      try {
        const stored = await storeFileFromBuffer(u.id, readFileSync(file), meta.filename ?? 'file', (meta.purpose ?? 'note') as Purpose, up.id);
        fileId = stored.id;
        run('UPDATE uploads SET finished_at = ?, file_id = ? WHERE id = ?', now(), fileId, up.id);
      } catch (e) {
        const msg = e instanceof HttpError ? e.message : 'The file could not be processed.';
        run('UPDATE uploads SET finished_at = ?, error = ? WHERE id = ?', now(), msg, up.id);
      } finally {
        rmSync(file, { force: true });
      }
    }
    reply.headers({ ...TUS, 'Upload-Offset': String(newOffset), ...(fileId ? { 'Upload-File-Id': fileId } : {}) });
    return reply.code(204).send();
  });

  app.delete('/api/v1/uploads/:id', async (req, reply) => {
    const u = requireUser(req);
    const up = getUpload(req, u.id);
    rmSync(join(paths.incoming, up.id), { force: true });
    run('DELETE FROM uploads WHERE id = ?', up.id);
    reply.headers(TUS);
    return reply.code(204).send();
  });

  app.get('/api/v1/uploads/:id/result', async (req) => {
    const u = requireUser(req);
    const up = getUpload(req, u.id);
    if (!up.finished_at) return { finished: false, offset: up.offset, length: up.length };
    const f = up.file_id ? one<{ id: string; mime: string; size: number; name: string }>('SELECT id, mime, size, name FROM files WHERE id = ?', up.file_id) : undefined;
    return { finished: true, error: up.error, file: f ?? null };
  });

  app.get('/api/v1/files/:id', async (req, reply) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const f = studyFile(id);
    if (!f || !existsSync(f.path)) throw notFound('That file');
    const cover = 'purpose' in f && f.purpose === 'cover';
    if (f.visibility === 'owner' && f.owner_id !== u.id) {
      const { study } = req.query as { study?: string };
      if (!cover || typeof study !== 'string' || !sharedCover(study, f.owner_id, id)) throw forbidden();
    }
    const safeName = (f.name || 'file').replace(/[^\w. -]+/g, '_');
    reply.headers({
      'content-type': f.mime,
      'content-length': String(f.size),
      'x-content-type-options': 'nosniff',
      'cache-control': cover ? 'private, no-store' : f.visibility === 'builtin' ? 'private, no-cache' : 'private, max-age=31536000, immutable',
      'content-disposition': f.mime === 'application/pdf' ? `attachment; filename="${safeName.replace(/\.\w+$/, '')}.pdf"` : 'inline',
      'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    });
    return reply.send(createReadStream(f.path));
  });

  app.delete('/api/v1/files/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const f = one<{ owner_id: string; path: string }>('SELECT owner_id, path FROM files WHERE id = ?', id);
    if (!f) throw notFound('That file');
    if (f.owner_id !== u.id && u.role !== 'admin') throw forbidden();
    run('DELETE FROM files WHERE id = ?', id);
    rmSync(f.path, { force: true });
    return { ok: true };
  });
}

/** Unfinished pieces are cleared after seven days. */
export function pruneUploads() {
  const old = all<{ id: string }>('SELECT id FROM uploads WHERE finished_at IS NULL AND created_at < ?', now() - 7 * 24 * 60 * 60 * 1000);
  for (const u of old) {
    rmSync(join(paths.incoming, u.id), { force: true });
    run('DELETE FROM uploads WHERE id = ?', u.id);
  }
  run('DELETE FROM uploads WHERE finished_at IS NOT NULL AND finished_at < ?', now() - 30 * 24 * 60 * 60 * 1000);
}

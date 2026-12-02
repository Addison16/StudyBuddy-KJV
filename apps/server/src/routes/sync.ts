// Personal data travels between devices through one small change log per person.
import type { FastifyInstance } from 'fastify';
import type { ServerResponse } from 'node:http';
import { z } from 'zod';
import { COLLECTIONS, KEEP_BOTH, type SyncRecord } from '@sb/shared';
import { requireUser } from '../auth';
import { all, one, run, tx } from '../db';
import { now, parse } from '../util';

const listeners = new Map<string, Set<{ res: ServerResponse; session: string }>>();

export function nudge(userId: string, seq: number, exceptSession?: string) {
  for (const l of listeners.get(userId) ?? []) {
    if (l.session === exceptSession) continue;
    l.res.write(`event: change\ndata: ${JSON.stringify({ seq })}\n\n`);
  }
}

const MAX_RECORD = 256 * 1024;
const FIVE_MIN = 5 * 60 * 1000;

const changeSchema = z.object({
  collection: z.enum(COLLECTIONS),
  id: z.string().min(1).max(120),
  data: z.record(z.string(), z.unknown()).nullable(),
  deleted: z.boolean().optional(),
  baseVersion: z.number().int().min(0),
  updatedAt: z.number().int().positive(),
  changeId: z.string().min(1).max(60),
});

interface RecRow {
  data: string | null;
  deleted: number;
  version: number;
  updated_at: number;
  seq: number;
  last_change_id: string | null;
}

function nextSeq(userId: string): number {
  run('INSERT INTO user_seq(user_id, seq) VALUES(?, 1) ON CONFLICT(user_id) DO UPDATE SET seq = seq + 1', userId);
  return one<{ seq: number }>('SELECT seq FROM user_seq WHERE user_id = ?', userId)!.seq;
}

export function applyChange(userId: string, c: z.infer<typeof changeSchema>) {
  const existing = one<RecRow>('SELECT data, deleted, version, updated_at, seq, last_change_id FROM records WHERE user_id = ? AND collection = ? AND id = ?', userId, c.collection, c.id);
  // Edit times come from the device; one far in the future is replaced by the arrival time.
  const at = c.updatedAt > now() + FIVE_MIN ? now() : c.updatedAt;
  const incomingDeleted = !!c.deleted;
  const json = incomingDeleted ? null : JSON.stringify(c.data ?? {});
  if (json && json.length > MAX_RECORD) return { id: c.id, collection: c.collection, error: 'too_large' as const };

  if (!existing) {
    const seq = nextSeq(userId);
    run(
      'INSERT INTO records(user_id, collection, id, data, deleted, version, updated_at, seq, last_change_id) VALUES(?, ?, ?, ?, ?, 1, ?, ?, ?)',
      userId, c.collection, c.id, json, incomingDeleted ? 1 : 0, at, seq, c.changeId,
    );
    return { id: c.id, collection: c.collection, version: 1, seq };
  }
  // The same batch sent twice is applied once.
  if (existing.last_change_id === c.changeId) return { id: c.id, collection: c.collection, version: existing.version, seq: existing.seq };

  const stale = existing.version !== c.baseVersion;
  // A delete against an edit: the edit wins, so nothing typed is lost.
  if (incomingDeleted && stale && !existing.deleted) return { id: c.id, collection: c.collection, version: existing.version, seq: existing.seq, kept: true };

  let data = json;
  let deleted = incomingDeleted;
  let conflict = false;
  if (!incomingDeleted && !existing.deleted && stale) {
    if ((KEEP_BOTH as string[]).includes(c.collection)) {
      // Two versions: the newer becomes current and the other is kept beside it.
      const incomingNewer = at >= existing.updated_at;
      const newer = incomingNewer ? (c.data as Record<string, unknown>) : JSON.parse(existing.data ?? '{}');
      const older = incomingNewer ? JSON.parse(existing.data ?? '{}') : (c.data as Record<string, unknown>);
      delete older._conflict;
      data = JSON.stringify({ ...newer, _conflict: { data: older, updatedAt: incomingNewer ? existing.updated_at : at } });
      conflict = true;
    } else if (at < existing.updated_at) {
      // The later edit wins.
      return { id: c.id, collection: c.collection, version: existing.version, seq: existing.seq, kept: true };
    }
  }
  const version = existing.version + 1;
  const seq = nextSeq(userId);
  run(
    'UPDATE records SET data = ?, deleted = ?, version = ?, updated_at = ?, seq = ?, last_change_id = ? WHERE user_id = ? AND collection = ? AND id = ?',
    data, deleted ? 1 : 0, version, Math.max(at, existing.updated_at), seq, c.changeId, userId, c.collection, c.id,
  );
  return { id: c.id, collection: c.collection, version, seq, conflict };
}

export async function syncRoutes(app: FastifyInstance) {
  app.post('/api/v1/sync/push', { bodyLimit: 8 * 1024 * 1024 }, async (req) => {
    const u = requireUser(req);
    const body = parse(z.object({ changes: z.array(changeSchema).max(500) }), req.body);
    const results = tx(() => body.changes.map((c) => applyChange(u.id, c)));
    const seq = one<{ seq: number }>('SELECT seq FROM user_seq WHERE user_id = ?', u.id)?.seq ?? 0;
    if (body.changes.length) nudge(u.id, seq, u.sessionId);
    return { results, seq };
  });

  app.get('/api/v1/sync/pull', async (req) => {
    const u = requireUser(req);
    const q = req.query as { since?: string; limit?: string };
    const since = Number(q.since ?? 0) || 0;
    const limit = Math.min(Number(q.limit ?? 1000) || 1000, 2000);
    const st = one<{ seq: number; pruned_seq: number }>('SELECT seq, pruned_seq FROM user_seq WHERE user_id = ?', u.id);
    const head = st?.seq ?? 0;
    // A device that has seen more than the server holds was synced before a backup was restored.
    // It must start again from the beginning, and send back anything newer that it still has.
    if (since > head) return { changes: [], seq: 0, more: false, reset: 'restore' as const };
    // A device that was away so long that deletions it never saw have since been pruned
    // must also start again, and drop what the server no longer has.
    if (since > 0 && since < (st?.pruned_seq ?? 0)) return { changes: [], seq: 0, more: false, reset: 'expired' as const };
    const rows = all<{ collection: string; id: string; data: string | null; deleted: number; version: number; updated_at: number; seq: number }>(
      'SELECT collection, id, data, deleted, version, updated_at, seq FROM records WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ?',
      u.id, since, limit + 1,
    );
    const more = rows.length > limit;
    const page = rows.slice(0, limit);
    const changes: SyncRecord[] = page.map((r) => ({
      collection: r.collection as SyncRecord['collection'],
      id: r.id,
      data: r.data ? JSON.parse(r.data) : null,
      deleted: !!r.deleted,
      version: r.version,
      updatedAt: r.updated_at,
      seq: r.seq,
    }));
    return { changes, seq: more ? page[page.length - 1].seq : head, more };
  });

  app.get('/api/v1/sync/events', async (req, reply) => {
    const u = requireUser(req);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    res.write(`retry: 5000\nevent: hello\ndata: {}\n\n`);
    const entry = { res, session: u.sessionId };
    let set = listeners.get(u.id);
    if (!set) listeners.set(u.id, (set = new Set()));
    set.add(entry);
    const beat = setInterval(() => res.write(': keep-alive\n\n'), 25_000);
    req.raw.on('close', () => {
      clearInterval(beat);
      set!.delete(entry);
      if (!set!.size) listeners.delete(u.id);
    });
  });
}

/** Deleted-record markers older than 90 days are cleared; a device away longer does a full refresh. */
/** Deletion records are kept 90 days, then pruned. The newest pruned one is remembered per person. */
export function pruneTombstones(maxAgeMs = 90 * 24 * 60 * 60 * 1000) {
  const cutoff = now() - maxAgeMs;
  tx(() => {
    const pruned = all<{ user_id: string; seq: number }>('SELECT user_id, MAX(seq) AS seq FROM records WHERE deleted = 1 AND updated_at < ? GROUP BY user_id', cutoff);
    for (const p of pruned) run('UPDATE user_seq SET pruned_seq = MAX(pruned_seq, ?) WHERE user_id = ?', p.seq, p.user_id);
    run('DELETE FROM records WHERE deleted = 1 AND updated_at < ?', cutoff);
  });
}

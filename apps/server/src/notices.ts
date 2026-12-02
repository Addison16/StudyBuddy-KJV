// Short notes to one person from the server or an admin, such as why a study was taken down.
import type { FastifyInstance } from 'fastify';
import { newId } from '@sb/shared';
import { requireUser } from './auth';
import { all, run } from './db';
import { now } from './util';

export interface Notice {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  createdAt: number;
  readAt: number | null;
}

export function notify(userId: string, n: { kind: string; title: string; body: string; link?: string }) {
  run(
    'INSERT INTO notices(id, user_id, kind, title, body, link, created_at) VALUES(?, ?, ?, ?, ?, ?, ?)',
    newId(), userId, n.kind, n.title.slice(0, 200), n.body.slice(0, 2000), n.link ?? null, now(),
  );
}

export async function noticeRoutes(app: FastifyInstance) {
  // Unread notes, then the last few read ones.
  app.get('/api/v1/me/notices', async (req) => {
    const u = requireUser(req);
    const rows = all<{ id: string; kind: string; title: string; body: string; link: string | null; created_at: number; read_at: number | null }>(
      'SELECT * FROM notices WHERE user_id = ? ORDER BY (read_at IS NULL) DESC, created_at DESC LIMIT 30',
      u.id,
    );
    const notices: Notice[] = rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, createdAt: r.created_at, readAt: r.read_at }));
    return { notices, unread: notices.filter((n) => !n.readAt).length };
  });

  app.post('/api/v1/me/notices/:id/read', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    run('UPDATE notices SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL', now(), id, u.id);
    return { ok: true };
  });
}

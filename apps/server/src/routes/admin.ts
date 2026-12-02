import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAdmin } from '../auth';
import { paths } from '../config';
import { all, one, run } from '../db';
import { createBackup, listBackups } from '../backup';
import { createResetToken } from '../auth';
import { audit, bad, getSettings, notFound, now, parse, publicOrigin, saveSettings, token } from '../util';

function dirSize(dir: string): number {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    total += e.isDirectory() ? dirSize(p) : statSync(p).size;
  }
  return total;
}

export async function adminRoutes(app: FastifyInstance) {
  app.get('/api/v1/admin/settings', async (req) => {
    requireAdmin(req);
    const s = getSettings();
    return { settings: s, secure: req.protocol === 'https' || (process.env.PUBLIC_URL ?? '').startsWith('https://'), publicUrl: process.env.PUBLIC_URL ?? null };
  });

  app.patch('/api/v1/admin/settings', async (req) => {
    requireAdmin(req);
    const body = parse(
      z.object({
        serverName: z.string().trim().min(1).max(60).optional(),
        welcome: z.string().trim().max(400).optional(),
        joinMode: z.enum(['invite', 'open', 'approval']).optional(),
        publishApproval: z.boolean().optional(),
        uploadLimitMb: z.number().int().min(1).max(2048).optional(),
        storageMb: z.number().int().min(10).max(1_000_000).optional(),
        ai: z
          .object({
            mode: z.enum(['off', 'byok', 'shared']).optional(),
            dailyLimit: z.number().int().min(1).max(10000).optional(),
            defaultModel: z.string().max(200).nullable().optional(),
          })
          .optional(),
      }),
      req.body,
    );
    const { ai, ...rest } = body;
    saveSettings({ ...rest, ...(ai ? { ai: { ...getSettings().ai, ...ai } } : {}) });
    audit(req, 'settings.changed', body);
    return { settings: getSettings() };
  });

  // ---------------------------------------------------------------- people

  app.get('/api/v1/admin/users', async (req) => {
    requireAdmin(req);
    const users = all<Record<string, unknown>>(
      `SELECT u.id, u.username, u.email, u.display_name AS displayName, u.role, u.trusted, u.status, u.created_at AS createdAt, u.last_seen_at AS lastSeenAt,
              (SELECT COALESCE(SUM(size), 0) FROM files f WHERE f.owner_id = u.id) AS storage,
              (SELECT COUNT(*) FROM records r WHERE r.user_id = u.id AND r.deleted = 0) AS items
       FROM users u ORDER BY u.created_at`,
    );
    return { users: users.map((u) => ({ ...u, trusted: !!u.trusted })) };
  });

  app.patch('/api/v1/admin/users/:id', async (req) => {
    const me = requireAdmin(req);
    const { id } = req.params as { id: string };
    const body = parse(
      z.object({ role: z.enum(['admin', 'member']).optional(), trusted: z.boolean().optional(), status: z.enum(['active', 'disabled', 'pending']).optional() }),
      req.body,
    );
    const target = one<{ role: string; status: string; display_name: string }>('SELECT role, status, display_name FROM users WHERE id = ?', id);
    if (!target) throw notFound('That person');
    const admins = one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'")?.n ?? 0;
    const losingAdmin = target.role === 'admin' && ((body.role && body.role !== 'admin') || (body.status && body.status !== 'active'));
    if (losingAdmin && admins <= 1) throw bad('This server needs at least one admin.');
    if (id === me.id && body.status && body.status !== 'active') throw bad('You cannot switch off your own account.');
    if (body.role) run('UPDATE users SET role = ? WHERE id = ?', body.role, id);
    if (body.trusted !== undefined) run('UPDATE users SET trusted = ? WHERE id = ?', body.trusted ? 1 : 0, id);
    if (body.status) {
      run('UPDATE users SET status = ? WHERE id = ?', body.status, id);
      if (body.status !== 'active') run('DELETE FROM sessions WHERE user_id = ?', id);
    }
    audit(req, 'user.changed', { id, name: target.display_name, ...body });
    return { ok: true };
  });

  app.post('/api/v1/admin/users/:id/reset-link', async (req) => {
    requireAdmin(req);
    const { id } = req.params as { id: string };
    const target = one<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', id);
    if (!target) throw notFound('That person');
    const t = createResetToken(id, 48);
    audit(req, 'user.reset_link', { id, name: target.display_name });
    return { url: `${publicOrigin(req)}/reset/${t}`, expiresInHours: 48 };
  });

  app.delete('/api/v1/admin/users/:id', async (req) => {
    const me = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (id === me.id) throw bad('Delete your own account from your profile instead.');
    const target = one<{ display_name: string; role: string }>('SELECT display_name, role FROM users WHERE id = ?', id);
    if (!target) throw notFound('That person');
    run('DELETE FROM users WHERE id = ?', id);
    audit(req, 'user.deleted', { id, name: target.display_name });
    return { ok: true };
  });

  // ---------------------------------------------------------------- invites

  app.get('/api/v1/admin/invites', async (req) => {
    requireAdmin(req);
    const origin = publicOrigin(req);
    return {
      invites: all<Record<string, unknown>>('SELECT * FROM invites WHERE revoked = 0 ORDER BY created_at DESC').map((i) => ({
        code: i.code,
        url: `${origin}/join/${i.code}`,
        createdAt: i.created_at,
        expiresAt: i.expires_at,
        maxUses: i.max_uses,
        uses: i.uses,
        note: i.note,
        active: !(i.expires_at && (i.expires_at as number) < now()) && !(i.max_uses && (i.uses as number) >= (i.max_uses as number)),
      })),
    };
  });

  app.post('/api/v1/admin/invites', async (req) => {
    const me = requireAdmin(req);
    const body = parse(z.object({ days: z.number().int().min(1).max(365).nullable().optional(), maxUses: z.number().int().min(1).max(1000).nullable().optional(), note: z.string().max(120).optional() }), req.body);
    const code = token(12);
    const days = body.days === undefined ? 14 : body.days;
    run(
      'INSERT INTO invites(code, created_by, created_at, expires_at, max_uses, note) VALUES(?, ?, ?, ?, ?, ?)',
      code, me.id, now(), days ? now() + days * 24 * 60 * 60 * 1000 : null, body.maxUses ?? null, body.note ?? null,
    );
    audit(req, 'invite.created', { note: body.note ?? null, days, maxUses: body.maxUses ?? null });
    return { code, url: `${publicOrigin(req)}/join/${code}` };
  });

  app.delete('/api/v1/admin/invites/:code', async (req) => {
    requireAdmin(req);
    run('UPDATE invites SET revoked = 1 WHERE code = ?', (req.params as { code: string }).code);
    audit(req, 'invite.revoked');
    return { ok: true };
  });

  // ---------------------------------------------------------------- approvals

  app.get('/api/v1/admin/approvals', async (req) => {
    requireAdmin(req);
    const studies = all<Record<string, unknown>>(
      `SELECT s.id, s.title, s.depth, s.updated_at AS updatedAt, u.display_name AS author FROM studies s JOIN users u ON u.id = s.owner_id WHERE s.visibility = 'pending' ORDER BY s.updated_at`,
    );
    const people = all<Record<string, unknown>>("SELECT id, username, display_name AS displayName, email, created_at AS createdAt FROM users WHERE status = 'pending' ORDER BY created_at");
    return { studies, people };
  });

  app.post('/api/v1/admin/approvals/studies/:id', async (req) => {
    requireAdmin(req);
    const { id } = req.params as { id: string };
    const { approve } = parse(z.object({ approve: z.boolean() }), req.body);
    const s = one<{ title: string }>("SELECT title FROM studies WHERE id = ? AND visibility = 'pending'", id);
    if (!s) throw notFound('That study');
    run('UPDATE studies SET visibility = ?, updated_at = ? WHERE id = ?', approve ? 'public' : 'private', now(), id);
    audit(req, approve ? 'study.approved' : 'study.declined', { id, title: s.title });
    return { ok: true };
  });

  app.post('/api/v1/admin/approvals/people/:id', async (req) => {
    requireAdmin(req);
    const { id } = req.params as { id: string };
    const { approve } = parse(z.object({ approve: z.boolean() }), req.body);
    const u = one<{ display_name: string }>("SELECT display_name FROM users WHERE id = ? AND status = 'pending'", id);
    if (!u) throw notFound('That person');
    if (approve) run("UPDATE users SET status = 'active' WHERE id = ?", id);
    else run('DELETE FROM users WHERE id = ?', id);
    audit(req, approve ? 'user.approved' : 'user.declined', { id, name: u.display_name });
    return { ok: true };
  });

  // ---------------------------------------------------------------- storage, backups, AI use, activity

  app.get('/api/v1/admin/storage', async (req) => {
    requireAdmin(req);
    const db = existsSync(paths.db) ? statSync(paths.db).size : 0;
    return { database: db, uploads: dirSize(paths.uploads), backups: dirSize(paths.backups) };
  });

  app.get('/api/v1/admin/backups', async (req) => {
    requireAdmin(req);
    return { backups: listBackups() };
  });

  app.post('/api/v1/admin/backups', async (req) => {
    requireAdmin(req);
    const name = createBackup('manual');
    audit(req, 'backup.manual', { name });
    return { name };
  });

  app.get('/api/v1/admin/backups/:name', async (req, reply) => {
    requireAdmin(req);
    const name = basename((req.params as { name: string }).name);
    const file = join(paths.backups, name);
    if (!name.endsWith('.db') || !existsSync(file)) throw notFound('That backup');
    reply.header('content-type', 'application/octet-stream');
    reply.header('content-disposition', `attachment; filename="${name}"`);
    return reply.send(createReadStream(file));
  });

  app.get('/api/v1/admin/ai/usage', async (req) => {
    requireAdmin(req);
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    // How much each person used, never what they asked.
    return {
      usage: all(
        `SELECT u.display_name AS name, SUM(a.requests) AS requests, SUM(a.tokens_in) AS tokensIn, SUM(a.tokens_out) AS tokensOut
         FROM ai_usage a JOIN users u ON u.id = a.user_id WHERE a.day >= ? GROUP BY a.user_id ORDER BY requests DESC`,
        since,
      ),
    };
  });

  app.get('/api/v1/admin/audit', async (req) => {
    requireAdmin(req);
    const { before } = req.query as { before?: string };
    const rows = all<Record<string, unknown>>(
      'SELECT id, at, actor_name AS actor, action, detail FROM audit_log WHERE (? IS NULL OR id < ?) ORDER BY id DESC LIMIT 100',
      before ?? null, before ? Number(before) : null,
    );
    return { entries: rows.map((r) => ({ ...r, detail: r.detail ? JSON.parse(r.detail as string) : null })) };
  });
}

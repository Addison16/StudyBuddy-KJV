import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { newId } from '@sb/shared';
import { createResetToken, hashPassword, requireAdmin, temporaryPassword, validatePassword } from '../auth';
import { config, paths } from '../config';
import { all, one, run, tx } from '../db';
import { createBackup, listBackups } from '../backup';
import { notify } from '../notices';
import { audit, bad, getSettings, notFound, now, parse, publicOrigin, saveSettings, token } from '../util';
import { mailOn, sendMail } from '../mail';
import { displayName, email, username } from './account';
import { leaveOnDelete } from './group';

function dirSize(dir: string): number {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    total += e.isDirectory() ? dirSize(p) : statSync(p).size;
  }
  return total;
}

function reviewsOf(): Record<string, { status: 'draft' | 'reviewed' }> {
  return ((getSettings() as unknown as Record<string, unknown>).reviews as Record<string, { status: 'draft' | 'reviewed' }>) ?? {};
}

/** A study or answer that a member wrote, with its author. Built-in content cannot be taken down. */
function boardItem(kind: string, id: string): { title: string; ownerId: string | null } {
  if (kind === 'study') {
    const s = one<{ title: string; owner_id: string | null }>("SELECT title, owner_id FROM studies WHERE id = ? AND status = 'published'", id);
    if (!s) throw notFound('That study');
    return { title: s.title, ownerId: s.owner_id };
  }
  if (kind === 'answer') {
    const a = one<{ data: string; author_id: string | null }>('SELECT data, author_id FROM answers WHERE id = ?', id);
    if (!a) throw notFound('That answer');
    return { title: (JSON.parse(a.data) as { question: string }).question, ownerId: a.author_id };
  }
  throw bad('Unknown kind');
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
        uploadLimitMb: z.number().int().min(1).max(2048).optional(),
        storageMb: z.number().int().min(10).max(1_000_000).optional(),
        levels: z.object({ enabled: z.boolean() }).optional(),
        together: z.object({ enabled: z.boolean() }).optional(),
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
      `SELECT u.id, u.username, u.email, u.display_name AS displayName, u.role, u.trusted, u.status, u.must_change_password AS mustChangePassword,
              u.created_at AS createdAt, u.last_seen_at AS lastSeenAt,
              (SELECT COALESCE(SUM(size), 0) FROM files f WHERE f.owner_id = u.id) AS storage,
              (SELECT COUNT(*) FROM records r WHERE r.user_id = u.id AND r.deleted = 0) AS items
       FROM users u ORDER BY u.created_at`,
    );
    return { users: users.map((u) => ({ ...u, trusted: !!u.trusted, mustChangePassword: !!u.mustChangePassword })) };
  });

  app.patch('/api/v1/admin/users/:id', async (req) => {
    const me = requireAdmin(req);
    const { id } = req.params as { id: string };
    const body = parse(
      z.object({
        role: z.enum(['admin', 'member']).optional(),
        trusted: z.boolean().optional(),
        status: z.enum(['active', 'disabled', 'pending']).optional(),
        displayName: displayName.optional(),
        username: username.optional(),
        email: email.nullable(),
      }),
      req.body,
    );
    const target = one<{ role: string; status: string; display_name: string }>('SELECT role, status, display_name FROM users WHERE id = ?', id);
    if (!target) throw notFound('That person');
    if (body.username && one('SELECT 1 FROM users WHERE username = ? AND id != ?', body.username, id)) throw bad('That username is taken. Try another.');
    if (body.email && one('SELECT 1 FROM users WHERE email = ? AND id != ?', body.email, id)) throw bad('That email is already used by another account.');
    const admins = one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'")?.n ?? 0;
    const losingAdmin = target.role === 'admin' && ((body.role && body.role !== 'admin') || (body.status && body.status !== 'active'));
    if (losingAdmin && admins <= 1) throw bad('This server needs at least one admin.');
    if (id === me.id && body.status && body.status !== 'active') throw bad('You cannot switch off your own account.');
    if (body.displayName) run('UPDATE users SET display_name = ? WHERE id = ?', body.displayName, id);
    if (body.username) run('UPDATE users SET username = ? WHERE id = ?', body.username, id);
    if (body.email !== undefined) run('UPDATE users SET email = ? WHERE id = ?', body.email ?? null, id);
    if (body.role) run('UPDATE users SET role = ? WHERE id = ?', body.role, id);
    if (body.trusted !== undefined) run('UPDATE users SET trusted = ? WHERE id = ?', body.trusted ? 1 : 0, id);
    if (body.status) {
      run('UPDATE users SET status = ? WHERE id = ?', body.status, id);
      if (body.status !== 'active') run('DELETE FROM sessions WHERE user_id = ?', id);
    }
    audit(req, 'user.changed', { id, name: target.display_name, ...body });
    return { ok: true };
  });

  // An admin adds a person directly. They sign in with a temporary password and choose their own.
  app.post('/api/v1/admin/users', async (req) => {
    requireAdmin(req);
    const body = parse(z.object({ displayName, username, email: email.nullable(), role: z.enum(['admin', 'member']).optional() }), req.body);
    if (one('SELECT 1 FROM users WHERE username = ?', body.username)) throw bad('That username is taken. Try another.');
    if (body.email && one('SELECT 1 FROM users WHERE email = ?', body.email)) throw bad('That email is already used by another account.');
    const password = temporaryPassword();
    const id = newId();
    run(
      "INSERT INTO users(id, username, email, display_name, password_hash, role, status, must_change_password, created_at) VALUES(?, ?, ?, ?, ?, ?, 'active', 1, ?)",
      id, body.username, body.email ?? null, body.displayName, await hashPassword(password), body.role ?? 'member', now(),
    );
    audit(req, 'user.created', { id, name: body.displayName, role: body.role ?? 'member' });
    return { id, password };
  });

  // Set a temporary password. The person is signed out everywhere and must choose a new one when they next sign in.
  app.post('/api/v1/admin/users/:id/password', async (req) => {
    const me = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (id === me.id) throw bad('Change your own password in Settings instead.');
    const body = parse(z.object({ password: z.string().optional() }), req.body ?? {});
    const target = one<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', id);
    if (!target) throw notFound('That person');
    const password = body.password?.trim() || temporaryPassword();
    validatePassword(password);
    const hashStr = await hashPassword(password);
    tx(() => {
      run('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', hashStr, id);
      run('DELETE FROM sessions WHERE user_id = ?', id);
    });
    audit(req, 'user.password_reset', { id, name: target.display_name });
    return { password };
  });

  app.post('/api/v1/admin/users/:id/reset-link', async (req) => {
    requireAdmin(req);
    const { id } = req.params as { id: string };
    const target = one<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', id);
    if (!target) throw notFound('That person');
    const body = parse(z.object({ send: z.boolean().optional() }), req.body ?? {});
    const who = one<{ email: string | null }>('SELECT email FROM users WHERE id = ?', id);
    if (body.send && (!mailOn() || !who?.email)) throw bad(mailOn() ? 'That person has no email address.' : 'This server does not send email.');
    const t = createResetToken(id, 48);
    const url = `${publicOrigin(req)}/reset/${t}`;
    if (body.send) {
      await sendMail({
        to: who!.email!,
        subject: 'Choose a new Study Buddy password',
        text: `Hello ${target.display_name},\n\nYour admin sent you a link to choose a new password. It works for 48 hours, once:\n${url}`,
      }).catch((e: Error) => {
        throw bad(`The email could not be sent: ${e.message}`);
      });
    }
    audit(req, body.send ? 'user.reset_link_emailed' : 'user.reset_link', { id, name: target.display_name });
    return { url, expiresInHours: 48, sent: !!body.send };
  });

  app.delete('/api/v1/admin/users/:id', async (req) => {
    const me = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (id === me.id) throw bad('Delete your own account from your profile instead.');
    const target = one<{ display_name: string; role: string }>('SELECT display_name, role FROM users WHERE id = ?', id);
    if (!target) throw notFound('That person');
    leaveOnDelete(id);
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

  /** Emails an invite link to someone. */
  app.post('/api/v1/admin/invites/:code/send', async (req) => {
    const me = requireAdmin(req);
    const { code } = req.params as { code: string };
    const body = parse(z.object({ to: z.string().trim().email().max(200), message: z.string().trim().max(600).optional() }), req.body);
    if (!mailOn()) throw bad('This server does not send email.');
    const inv = one<{ code: string }>('SELECT code FROM invites WHERE code = ? AND revoked = 0', code);
    if (!inv) throw notFound('That invite');
    const s = getSettings();
    await sendMail({
      to: body.to,
      subject: `${me.displayName} invited you to ${s.serverName}`,
      text: `${me.displayName} invited you to read and study the Bible together on ${s.serverName}.${body.message ? `\n\n${body.message}` : ''}\n\nMake your account here:\n${publicOrigin(req)}/join/${code}`,
    }).catch((e: Error) => {
      throw bad(`The email could not be sent: ${e.message}`);
    });
    audit(req, 'invite.emailed', { code });
    return { ok: true };
  });

  /** Sends a test email to the admin's own address. */
  app.post('/api/v1/admin/email/test', async (req) => {
    const me = requireAdmin(req);
    if (!mailOn()) throw bad('Email is off. Set SMTP_URL (and SMTP_FROM) in the server environment to turn it on.');
    const row = one<{ email: string | null }>('SELECT email FROM users WHERE id = ?', me.id);
    if (!row?.email) throw bad('Add an email address to your own account first, in Settings.');
    await sendMail({ to: row.email, subject: 'Study Buddy test email', text: 'Email works on this server.' }).catch((e: Error) => {
      throw bad(`The email could not be sent: ${e.message}`);
    });
    return { ok: true, to: row.email };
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
    const people = all<Record<string, unknown>>("SELECT id, username, display_name AS displayName, email, created_at AS createdAt FROM users WHERE status = 'pending' ORDER BY created_at");
    return { people };
  });

  // ---------------------------------------------------------------- review board: teaching people have shared

  app.get('/api/v1/admin/board', async (req) => {
    requireAdmin(req);
    const studies = all<{ id: string; title: string; depth: number; visibility: string; review: string; takedown: string | null; updated_at: number; current_version: number; owner_id: string; author: string | null }>(
      `SELECT s.id, s.title, s.depth, s.visibility, s.review, s.takedown, s.updated_at, s.current_version, s.owner_id, u.display_name AS author
       FROM studies s LEFT JOIN users u ON u.id = s.owner_id
       WHERE s.status = 'published' AND (s.visibility = 'public' OR s.takedown IS NOT NULL)`,
    );
    const rv = reviewsOf();
    const answers = all<{ id: string; data: string; published: number; takedown: string | null; updated_at: number; author_id: string | null; author: string | null }>(
      'SELECT a.id, a.data, a.published, a.takedown, a.updated_at, a.author_id, u.display_name AS author FROM answers a LEFT JOIN users u ON u.id = a.author_id',
    );
    const items = [
      ...studies.map((s) => ({
        kind: 'study' as const, id: s.id, title: s.title, author: s.author ?? 'A member', authorId: s.owner_id,
        live: s.visibility === 'public', review: s.review, version: s.current_version,
        updatedAt: s.updated_at, takedown: s.takedown ? JSON.parse(s.takedown) : null,
      })),
      ...answers.map((a) => ({
        kind: 'answer' as const, id: a.id, title: (JSON.parse(a.data) as { question: string }).question, author: a.author ?? 'A member', authorId: a.author_id,
        live: !!a.published, review: rv[`answer:${a.id}`]?.status ?? 'draft', version: null,
        updatedAt: a.updated_at, takedown: a.takedown ? JSON.parse(a.takedown) : null,
      })),
    ];
    // Live and not yet looked at first, then live and reviewed, then what was taken down. Newest first within each.
    const rank = (i: (typeof items)[number]) => (i.live ? (i.review === 'reviewed' ? 1 : 0) : 2);
    items.sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
    return { items };
  });

  app.post('/api/v1/admin/board/:kind/:id/takedown', async (req) => {
    const me = requireAdmin(req);
    const { kind, id } = req.params as { kind: string; id: string };
    const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Give the author a short reason.').max(1000) }), req.body);
    const item = boardItem(kind, id);
    const takedown = JSON.stringify({ reason, by: me.displayName, at: now() });
    if (kind === 'study') run("UPDATE studies SET visibility = 'private', takedown = ? WHERE id = ?", takedown, id);
    else run('UPDATE answers SET published = 0, takedown = ? WHERE id = ?', takedown, id);
    if (item.ownerId && item.ownerId !== me.id) {
      notify(item.ownerId, {
        kind: 'takedown',
        title: `${kind === 'study' ? 'Your study' : 'Your answer'} "${item.title}" was taken down`,
        body: `${me.displayName} made it private, so only you can see it now. Their reason: ${reason}\n\nYou can change it and share it again.`,
        link: kind === 'study' ? `/studies/${id}` : `/answers/${id}`,
      });
    }
    audit(req, `${kind}.taken_down`, { id, title: item.title, reason });
    return { ok: true };
  });

  app.post('/api/v1/admin/board/:kind/:id/restore', async (req) => {
    const me = requireAdmin(req);
    const { kind, id } = req.params as { kind: string; id: string };
    const item = boardItem(kind, id);
    if (kind === 'study') run("UPDATE studies SET visibility = 'public', takedown = NULL WHERE id = ?", id);
    else run('UPDATE answers SET published = 1, takedown = NULL WHERE id = ?', id);
    if (item.ownerId && item.ownerId !== me.id) {
      notify(item.ownerId, {
        kind: 'restored',
        title: `${kind === 'study' ? 'Your study' : 'Your answer'} "${item.title}" is back up`,
        body: `${me.displayName} put it back, so everyone on the server can see it again.`,
        link: kind === 'study' ? `/studies/${id}` : `/answers/${id}`,
      });
    }
    audit(req, `${kind}.restored`, { id, title: item.title });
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
    return { backups: listBackups(), keepDays: config.backupKeepDays, hour: config.backupHour };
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

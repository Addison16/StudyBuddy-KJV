// First-run setup, sign-in, joining, password resets and the signed-in person's own profile.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { newId } from '@sb/shared';
import {
  checkPassword, createResetToken, endSession, hashPassword, publicUser, requireUser, startSession, validatePassword,
} from '../auth';
import { all, one, run, tx } from '../db';
import { config } from '../config';
import { createProvider, aiStatusFor } from '../ai/providers';
import { HttpError, audit, bad, getSettings, now, parse, publicOrigin, saveSettings, sha256, userCount } from '../util';
import { checkStopToken, mailOn, reminderPrefs, sendMail, setReminderPrefs } from '../mail';
import { leaveOnDelete } from './group';
import { enabledEditions } from '../onlineBibles';

export const username = z.string().trim().min(3).max(32).regex(/^[A-Za-z0-9._-]+$/, 'use letters, numbers, dots, dashes or underscores');
export const displayName = z.string().trim().min(1).max(60);
export const email = z.string().trim().email().max(200).optional().or(z.literal('').transform(() => undefined));

const loginLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

export function publicSettings() {
  const s = getSettings();
  return { serverName: s.serverName, welcome: s.welcome, joinMode: s.joinMode, version: config.version, levels: s.levels.enabled, together: s.levels.enabled && s.together.enabled, email: mailOn() };
}

export async function accountRoutes(app: FastifyInstance) {
  app.get('/api/v1/setup/status', async () => ({ needsSetup: userCount() === 0, ...publicSettings() }));

  app.post('/api/v1/setup', loginLimit, async (req, reply) => {
    const body = parse(
      z.object({
        admin: z.object({ username, displayName, email, password: z.string() }),
        serverName: z.string().trim().min(1).max(60),
        welcome: z.string().trim().max(400).optional(),
        joinMode: z.enum(['invite', 'open', 'approval']),
        ai: z
          .object({
            mode: z.enum(['off', 'byok', 'shared']),
            dailyLimit: z.number().int().min(1).max(1000).optional(),
            provider: z
              .object({ kind: z.string(), apiKey: z.string().optional(), baseUrl: z.string().optional(), model: z.string().optional() })
              .optional(),
          })
          .optional(),
      }),
      req.body,
    );
    validatePassword(body.admin.password);
    if (userCount() > 0) throw new HttpError(409, 'already_setup', 'This server is already set up. Please sign in.');
    const hashStr = await hashPassword(body.admin.password);
    const id = newId();
    tx(() => {
      if (userCount() > 0) throw new HttpError(409, 'already_setup', 'This server is already set up.');
      run(
        'INSERT INTO users(id, username, email, display_name, password_hash, role, trusted, status, created_at) VALUES(?, ?, ?, ?, ?, ?, 1, ?, ?)',
        id, body.admin.username, body.admin.email ?? null, body.admin.displayName, hashStr, 'admin', 'active', now(),
      );
      saveSettings({
        serverName: body.serverName,
        welcome: body.welcome || getSettings().welcome,
        joinMode: body.joinMode,
        setupAt: now(),
      });
    });
    const sid = startSession(req, reply, id);
    req.user = { id, username: body.admin.username, displayName: body.admin.displayName, email: body.admin.email ?? null, role: 'admin', trusted: true, status: 'active', avatarFileId: null, mustChangePassword: false, sessionId: sid };
    if (body.ai && body.ai.mode !== 'off') {
      let sharedProviderId: string | null = null;
      let aiWarning: string | undefined;
      if (body.ai.provider?.kind) {
        // The account is already made, so a key problem is reported but does not undo the setup.
        try {
          const p = await createProvider({ scope: 'server', userId: null, ...body.ai.provider });
          sharedProviderId = p.id;
        } catch (e) {
          aiWarning = `The AI key could not be saved: ${(e as Error).message} You can add it later under Admin, AI.`;
        }
      }
      saveSettings({ ai: { mode: body.ai.mode, dailyLimit: body.ai.dailyLimit ?? 30, sharedProviderId, defaultModel: body.ai.provider?.model ?? null } });
      if (aiWarning) {
        audit(req, 'setup.completed', { serverName: body.serverName, joinMode: body.joinMode });
        return { user: publicUser(req.user), warning: aiWarning };
      }
    }
    audit(req, 'setup.completed', { serverName: body.serverName, joinMode: body.joinMode });
    return { user: publicUser(req.user) };
  });

  app.post('/api/v1/auth/login', loginLimit, async (req, reply) => {
    const body = parse(z.object({ login: z.string().trim().min(1).max(200), password: z.string().min(1).max(256) }), req.body);
    const row = one<Record<string, unknown>>('SELECT * FROM users WHERE username = ? OR email = ?', body.login, body.login);
    const ok = await checkPassword(row?.password_hash as string | undefined, body.password);
    if (!row || !ok) throw new HttpError(401, 'bad_login', 'That username or password is not right.');
    if (row.status === 'pending') throw new HttpError(403, 'pending', 'Your account is waiting for the admin to approve it.');
    if (row.status !== 'active') throw new HttpError(403, 'disabled', 'This account is switched off. Please speak to your admin.');
    startSession(req, reply, row.id as string);
    return { user: publicUser(row) };
  });

  app.post('/api/v1/auth/logout', async (req, reply) => {
    endSession(req, reply);
    return { ok: true };
  });

  app.get('/api/v1/auth/me', async (req) => {
    const u = requireUser(req);
    return { user: publicUser(u), server: { ...publicSettings(), onlineEditions: enabledEditions() }, ai: aiStatusFor(u) };
  });

  app.get('/api/v1/auth/invite/:code', async (req) => {
    const { code } = req.params as { code: string };
    const inv = validInvite(code);
    return { valid: !!inv, ...publicSettings() };
  });

  app.post('/api/v1/auth/register', loginLimit, async (req, reply) => {
    const body = parse(z.object({ invite: z.string().optional(), username, displayName, email, password: z.string() }), req.body);
    validatePassword(body.password);
    const s = getSettings();
    if (userCount() === 0) throw new HttpError(409, 'needs_setup', 'This server has not been set up yet.');
    const inv = body.invite ? validInvite(body.invite) : null;
    if (body.invite && !inv) throw new HttpError(400, 'bad_invite', 'That invite link has expired or been used up. Ask for a new one.');
    if (!inv && s.joinMode === 'invite') throw new HttpError(403, 'invite_only', 'This server is invite only. Ask the admin for an invite link.');
    if (one('SELECT 1 FROM users WHERE username = ?', body.username)) throw bad('That username is taken. Try another.');
    if (body.email && one('SELECT 1 FROM users WHERE email = ?', body.email)) throw bad('That email is already used by another account.');
    const status = inv || s.joinMode === 'open' ? 'active' : 'pending';
    const id = newId();
    const hashStr = await hashPassword(body.password);
    tx(() => {
      run(
        'INSERT INTO users(id, username, email, display_name, password_hash, role, status, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)',
        id, body.username, body.email ?? null, body.displayName, hashStr, 'member', status, now(),
      );
      if (inv) run('UPDATE invites SET uses = uses + 1 WHERE code = ?', inv.code);
    });
    run('INSERT INTO audit_log(at, actor_id, actor_name, action, detail) VALUES(?, ?, ?, ?, ?)', now(), id, body.displayName, 'user.joined', JSON.stringify({ invite: inv?.code ?? null, status }));
    if (status !== 'active') return { pending: true };
    startSession(req, reply, id);
    const row = one<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', id)!;
    return { user: publicUser(row) };
  });

  // Forgotten password: a reset link by email. The answer is the same whether or not the account exists, so
  // it cannot be used to find out who has an account here.
  app.post('/api/v1/auth/forgot', { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (req) => {
    const body = parse(z.object({ login: z.string().trim().min(1).max(200) }), req.body);
    const done = { ok: true, message: 'If that account has an email address, a reset link is on its way. It works for 2 hours.' };
    if (!mailOn()) throw new HttpError(400, 'no_email', 'This server does not send email. Ask your admin for a reset link.');
    const u = one<{ id: string; email: string | null; display_name: string; status: string }>(
      'SELECT id, email, display_name, status FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE', body.login, body.login,
    );
    if (!u?.email || u.status !== 'active') return done;
    const t = createResetToken(u.id, 2);
    // Sent without waiting, so the answer takes as long whether or not the account exists. The link
    // is built from PUBLIC_URL (email is off without it), never from this request's Host header.
    void sendMail({
      to: u.email,
      subject: 'Reset your Study Buddy password',
      text: `Hello ${u.display_name},\n\nSomeone asked to reset the password for your account. If it was you, choose a new password here (the link works for 2 hours, once):\n${config.publicUrl}/reset/${t}\n\nIf it was not you, you can ignore this email. Your password has not changed.`,
    }).catch((e) => req.log.warn(e, 'reset email failed'));
    run('INSERT INTO audit_log(at, actor_id, actor_name, action, detail) VALUES(?, ?, ?, ?, ?)', now(), u.id, u.display_name, 'user.reset_emailed', '{}');
    return done;
  });

  // ---------------------------------------------------------------- reading reminders by email

  app.get('/api/v1/me/reminders', async (req) => {
    const u = requireUser(req);
    return { ...reminderPrefs(u.id), available: mailOn(), hasEmail: !!one<{ email: string | null }>('SELECT email FROM users WHERE id = ?', u.id)?.email };
  });

  app.put('/api/v1/me/reminders', async (req) => {
    const u = requireUser(req);
    const body = parse(z.object({ on: z.boolean(), hour: z.number().int().min(0).max(23), tz: z.string().max(64) }), req.body);
    let tz = body.tz;
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
    } catch {
      tz = 'UTC';
    }
    if (body.on && !mailOn()) throw bad('This server does not send email.');
    if (body.on && !one<{ email: string | null }>('SELECT email FROM users WHERE id = ?', u.id)?.email) throw bad('Add your email address first.');
    setReminderPrefs(u.id, { on: body.on, hour: body.hour, tz });
    return reminderPrefs(u.id);
  });

  /** The link at the foot of every reminder: turns them off with no sign-in. */
  app.get('/api/v1/email/stop', async (req, reply) => {
    const q = req.query as { u?: string; t?: string };
    const ok = !!q.u && !!q.t && checkStopToken(q.u, q.t);
    if (ok) setReminderPrefs(q.u!, { ...reminderPrefs(q.u!), on: false });
    reply.header('content-type', 'text/html; charset=utf-8');
    return reply.send(
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Reminders</title><body style="font:18px/1.5 Georgia,serif;max-width:32em;margin:15vh auto;padding:0 20px;color:#2a2320;background:#faf6ee"><p>${ok ? 'Reading reminders are off. You can turn them on again in Settings.' : 'That link is not valid. You can turn reminders off in Settings.'}</p><p><a href="/settings" style="color:#7b2d26">Open Study Buddy</a></p>`,
    );
  });

  app.get('/api/v1/auth/reset/:token', async (req) => {
    const { token } = req.params as { token: string };
    const r = one<{ username: string }>(
      'SELECT u.username FROM password_resets p JOIN users u ON u.id = p.user_id WHERE p.token_hash = ? AND p.used_at IS NULL AND p.expires_at > ?',
      sha256(token), now(),
    );
    return { valid: !!r, username: r?.username ?? null, ...publicSettings() };
  });

  app.post('/api/v1/auth/reset', loginLimit, async (req, reply) => {
    const body = parse(z.object({ token: z.string().min(10), password: z.string() }), req.body);
    validatePassword(body.password);
    const r = one<{ user_id: string }>('SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?', sha256(body.token), now());
    if (!r) throw new HttpError(400, 'bad_reset', 'That reset link has expired or was already used.');
    const hashStr = await hashPassword(body.password);
    tx(() => {
      run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', hashStr, r.user_id);
      run('UPDATE password_resets SET used_at = ? WHERE token_hash = ?', now(), sha256(body.token));
      run('DELETE FROM sessions WHERE user_id = ?', r.user_id);
    });
    startSession(req, reply, r.user_id);
    const row = one<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', r.user_id)!;
    return { user: publicUser(row) };
  });

  // ---------------------------------------------------------------- the signed-in person

  app.get('/api/v1/me', async (req) => {
    const u = requireUser(req);
    const sessions = all<Record<string, unknown>>('SELECT id, created_at, last_seen_at, user_agent, ip FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC', u.id);
    const storage = one<{ n: number }>('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE owner_id = ?', u.id)?.n ?? 0;
    return {
      user: publicUser(u),
      devices: sessions.map((s) => ({ id: s.id, createdAt: s.created_at, lastSeenAt: s.last_seen_at, userAgent: s.user_agent, current: s.id === u.sessionId })),
      storage: { used: storage, limitMb: getSettings().storageMb },
    };
  });

  app.patch('/api/v1/me', async (req) => {
    const u = requireUser(req);
    const body = parse(z.object({ displayName: displayName.optional(), email, avatarFileId: z.string().nullable().optional() }), req.body);
    if (body.email && one('SELECT 1 FROM users WHERE email = ? AND id != ?', body.email, u.id)) throw bad('That email is already used by another account.');
    if (body.displayName) run('UPDATE users SET display_name = ? WHERE id = ?', body.displayName, u.id);
    if (body.email !== undefined) run('UPDATE users SET email = ? WHERE id = ?', body.email ?? null, u.id);
    if (body.avatarFileId !== undefined) run('UPDATE users SET avatar_file_id = ? WHERE id = ?', body.avatarFileId, u.id);
    return { user: publicUser(one<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', u.id)!) };
  });

  app.post('/api/v1/me/password', loginLimit, async (req) => {
    const u = requireUser(req);
    // After an admin reset, the person has just signed in with the temporary password, so it is not asked for again.
    const body = parse(z.object({ current: z.string().optional(), next: z.string() }), req.body);
    validatePassword(body.next);
    const row = one<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', u.id)!;
    if (!u.mustChangePassword && !(await checkPassword(row.password_hash, body.current ?? ''))) throw new HttpError(400, 'bad_password', 'Your current password is not right.');
    if (u.mustChangePassword && (await checkPassword(row.password_hash, body.next))) throw bad('Choose a new password, not the temporary one.');
    run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', await hashPassword(body.next), u.id);
    run('DELETE FROM sessions WHERE user_id = ? AND id != ?', u.id, u.sessionId);
    if (u.mustChangePassword) audit(req, 'user.password_changed', { id: u.id, name: u.displayName });
    return { ok: true };
  });

  app.delete('/api/v1/me/sessions/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    run('DELETE FROM sessions WHERE id = ? AND user_id = ?', id, u.id);
    return { ok: true };
  });

  app.get('/api/v1/me/export', async (req, reply) => {
    const u = requireUser(req);
    const records = all<Record<string, unknown>>('SELECT collection, id, data, updated_at FROM records WHERE user_id = ? AND deleted = 0 ORDER BY collection, id', u.id);
    const studies = all<Record<string, unknown>>('SELECT id, draft, visibility, status, created_at, updated_at FROM studies WHERE owner_id = ?', u.id);
    const out = {
      exportedAt: new Date().toISOString(),
      server: getSettings().serverName,
      user: publicUser(u),
      records: records.map((r) => ({ collection: r.collection, id: r.id, updatedAt: r.updated_at, data: JSON.parse(r.data as string) })),
      studies: studies.map((s) => ({ id: s.id, visibility: s.visibility, status: s.status, study: JSON.parse(s.draft as string) })),
    };
    reply.header('content-type', 'application/json; charset=utf-8');
    reply.header('content-disposition', `attachment; filename="study-buddy-${u.username}-${new Date().toISOString().slice(0, 10)}.json"`);
    return JSON.stringify(out, null, 2);
  });

  app.delete('/api/v1/me', async (req, reply) => {
    const u = requireUser(req);
    const body = parse(z.object({ password: z.string() }), req.body);
    const row = one<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', u.id)!;
    if (!(await checkPassword(row.password_hash, body.password))) throw new HttpError(400, 'bad_password', 'That password is not right.');
    if (u.role === 'admin' && (one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'")?.n ?? 0) <= 1) {
      throw new HttpError(400, 'last_admin', 'You are the only admin. Make someone else an admin before you delete your account.');
    }
    audit(req, 'user.deleted_self', { username: u.username });
    leaveOnDelete(u.id);
    run('DELETE FROM users WHERE id = ?', u.id);
    reply.clearCookie('sb_session', { path: '/' });
    return { ok: true };
  });
}

export function validInvite(code: string) {
  const inv = one<{ code: string; expires_at: number | null; max_uses: number | null; uses: number; revoked: number }>(
    'SELECT * FROM invites WHERE code = ?',
    code,
  );
  if (!inv || inv.revoked) return null;
  if (inv.expires_at && inv.expires_at < now()) return null;
  if (inv.max_uses && inv.uses >= inv.max_uses) return null;
  return inv;
}

export { createResetToken };

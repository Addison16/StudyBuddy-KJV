import { hash, verify } from '@node-rs/argon2';
import { randomInt } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { newId } from '@sb/shared';
import { one, run } from './db';
import { HttpError, now, sha256, token } from './util';

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  role: 'admin' | 'member';
  trusted: boolean;
  status: string;
  avatarFileId: string | null;
  /** An admin set this password, so it must be changed before anything else. */
  mustChangePassword: boolean;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

export const COOKIE = 'sb_session';
const DAY = 24 * 60 * 60 * 1000;

// OWASP's minimum for Argon2id: 19 MiB of memory, two passes, one thread.
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (pw: string) => hash(pw, ARGON);
export async function checkPassword(hashStr: string | null | undefined, pw: string): Promise<boolean> {
  if (!hashStr) {
    // Spend the same time on unknown accounts so timing does not reveal whether one exists.
    await hash(pw, ARGON);
    return false;
  }
  try {
    return await verify(hashStr, pw);
  } catch {
    return false;
  }
}

export function validatePassword(pw: string) {
  if (pw.length < 8) throw new HttpError(400, 'weak_password', 'Use at least 8 characters for your password.');
  if (pw.length > 256) throw new HttpError(400, 'weak_password', 'That password is too long.');
}

export function userRowToSession(r: Record<string, unknown>, sessionId: string): SessionUser {
  return {
    id: r.id as string,
    username: r.username as string,
    displayName: r.display_name as string,
    email: (r.email as string) ?? null,
    role: r.role as 'admin' | 'member',
    trusted: !!r.trusted,
    status: r.status as string,
    avatarFileId: (r.avatar_file_id as string) ?? null,
    mustChangePassword: !!r.must_change_password,
    sessionId,
  };
}

export function publicUser(u: SessionUser | Record<string, unknown>) {
  const s = 'displayName' in u ? (u as SessionUser) : userRowToSession(u as Record<string, unknown>, '');
  return {
    id: s.id,
    username: s.username,
    displayName: s.displayName,
    email: s.email,
    role: s.role,
    trusted: s.trusted || s.role === 'admin',
    avatarFileId: s.avatarFileId,
    mustChangePassword: !!s.mustChangePassword,
  };
}

function isSecure(req: FastifyRequest) {
  return req.protocol === 'https' || (process.env.PUBLIC_URL ?? '').startsWith('https://');
}

export function startSession(req: FastifyRequest, reply: FastifyReply, userId: string) {
  const t = token(32);
  const id = newId();
  run(
    'INSERT INTO sessions(id, token_hash, user_id, created_at, last_seen_at, user_agent, ip) VALUES(?, ?, ?, ?, ?, ?, ?)',
    id, sha256(t), userId, now(), now(), String(req.headers['user-agent'] ?? '').slice(0, 300), req.ip,
  );
  run('UPDATE users SET last_seen_at = ? WHERE id = ?', now(), userId);
  reply.setCookie(COOKIE, t, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure(req),
    maxAge: 400 * 24 * 60 * 60,
  });
  return id;
}

export function endSession(req: FastifyRequest, reply: FastifyReply) {
  if (req.user) run('DELETE FROM sessions WHERE id = ?', req.user.sessionId);
  reply.clearCookie(COOKIE, { path: '/' });
}

const ALLOWED_BEFORE_NEW_PASSWORD = new Set(['/api/v1/auth/me', '/api/v1/auth/logout', '/api/v1/me/password', '/api/v1/setup/status']);

/** A temporary password that is easy to read out or type: four short words and a number. */
export function temporaryPassword(): string {
  const words = ['amber', 'anchor', 'apple', 'birch', 'bread', 'brook', 'candle', 'cedar', 'clay', 'cloud', 'coral', 'dove', 'ember', 'fern', 'field', 'flint', 'garden', 'grain', 'harbor', 'hill', 'honey', 'lamp', 'linen', 'maple', 'meadow', 'olive', 'orchard', 'pebble', 'pine', 'river', 'robin', 'salt', 'shore', 'stone', 'sparrow', 'spring', 'thistle', 'valley', 'willow', 'wren'];
  const pick = () => words[randomInt(words.length)];
  return `${pick()}-${pick()}-${pick()}-${pick()}-${randomInt(10, 100)}`;
}

export function registerAuth(app: FastifyInstance) {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    req.user = null;
    const t = req.cookies?.[COOKIE];
    if (!t) return;
    const row = one<Record<string, unknown>>(
      `SELECT u.*, s.id AS sid, s.last_seen_at AS s_seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
      sha256(t),
    );
    if (!row || row.status !== 'active') return;
    req.user = userRowToSession(row, row.sid as string);
    if (now() - (row.s_seen as number) > 10 * 60 * 1000) {
      run('UPDATE sessions SET last_seen_at = ? WHERE id = ?', now(), row.sid);
      run('UPDATE users SET last_seen_at = ? WHERE id = ?', now(), row.id);
    }
  });

  // Someone signed in with a password an admin set may only choose a new one (or sign out) until they do.
  app.addHook('onRequest', async (req) => {
    if (!req.user?.mustChangePassword || !req.url.startsWith('/api/')) return;
    if (ALLOWED_BEFORE_NEW_PASSWORD.has(req.url.split('?')[0])) return;
    throw new HttpError(403, 'password_change_required', 'Please choose a new password first.');
  });

  // Forged-request protection: every change must carry our header and, when the browser sends one, a same-site Origin.
  app.addHook('onRequest', async (req) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    if (!req.url.startsWith('/api/')) return;
    if (req.url.startsWith('/api/v1/ai/openrouter/callback')) return;
    if (req.headers['x-sb'] !== '1') throw new HttpError(403, 'csrf', 'This request is missing its safety header.');
    const origin = req.headers.origin;
    if (origin) {
      const host = req.headers['x-forwarded-host'] ?? req.headers.host;
      try {
        if (new URL(origin).host !== host) throw new HttpError(403, 'csrf', 'This request came from another site.');
      } catch (e) {
        if (e instanceof HttpError) throw e;
        throw new HttpError(403, 'csrf', 'This request came from another site.');
      }
    }
  });
}

export function requireUser(req: FastifyRequest): SessionUser {
  if (!req.user) throw new HttpError(401, 'signed_out', 'Please sign in.');
  return req.user;
}

export function requireAdmin(req: FastifyRequest): SessionUser {
  const u = requireUser(req);
  if (u.role !== 'admin') throw new HttpError(403, 'forbidden', 'Only an admin can do that.');
  return u;
}

export function createResetToken(userId: string, hours = 48): string {
  const t = token(24);
  run('INSERT INTO password_resets(token_hash, user_id, created_at, expires_at) VALUES(?, ?, ?, ?)', sha256(t), userId, now(), now() + hours * 60 * 60 * 1000);
  return t;
}

export const SESSION_DAY = DAY;

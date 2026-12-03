import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { paths } from './config';
import { all, one, run } from './db';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const bad = (message: string, details?: unknown) => new HttpError(400, 'invalid', message, details);
export const notFound = (what = 'That item') => new HttpError(404, 'not_found', `${what} was not found.`);
export const forbidden = (message = 'You do not have permission to do that.') => new HttpError(403, 'forbidden', message);

export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    throw bad(first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'The request was not valid.', r.error.issues);
  }
  return r.data;
}

export const now = () => Date.now();
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const token = (bytes = 32) => randomBytes(bytes).toString('base64url');

// ---------------------------------------------------------------- settings

export interface ServerSettings {
  serverName: string;
  welcome: string;
  joinMode: 'invite' | 'open' | 'approval';
  uploadLimitMb: number;
  storageMb: number;
  ai: {
    mode: 'off' | 'byok' | 'shared';
    dailyLimit: number;
    sharedProviderId: string | null;
    defaultModel: string | null;
  };
  /** Levels and achievements for everyone on this server. */
  levels: { enabled: boolean };
  /** The group page and its shared goal. Off until the admin turns it on. */
  together: TogetherSettings;
  setupAt?: number;
}

export interface TogetherGoal {
  id: string;
  /** What the group reads together: a list of USFM book ids. */
  books: string[];
  title: string;
  /** The first day that counts, and the day it should be done by, as YYYY-MM-DD. */
  start: string;
  end: string | null;
}
export interface TogetherSettings {
  enabled: boolean;
  goal: TogetherGoal | null;
}

export const DEFAULT_SETTINGS: ServerSettings = {
  serverName: 'Study Buddy',
  welcome: 'Welcome. Open the Bible, mark what speaks to you, and study at your own pace.',
  joinMode: 'invite',
  uploadLimitMb: 25,
  storageMb: 500,
  ai: { mode: 'off', dailyLimit: 30, sharedProviderId: null, defaultModel: null },
  levels: { enabled: true },
  together: { enabled: false, goal: null },
};

let settingsCache: ServerSettings | null = null;

export function getSettings(): ServerSettings {
  if (settingsCache) return settingsCache;
  const rows = all<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s = structuredClone(DEFAULT_SETTINGS) as ServerSettings & Record<string, unknown>;
  for (const r of rows) {
    const v = JSON.parse(r.value);
    if (r.key === 'ai') s.ai = { ...s.ai, ...v };
    else if (r.key === 'levels') s.levels = { ...s.levels, ...v };
    else if (r.key === 'together') s.together = { ...s.together, ...v };
    else (s as Record<string, unknown>)[r.key] = v;
  }
  settingsCache = s;
  return s;
}

export function saveSettings(patch: Partial<ServerSettings>) {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const value = k === 'ai' || k === 'levels' || k === 'together' ? { ...(getSettings()[k] as object), ...(v as object) } : v;
    run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, JSON.stringify(value));
  }
  settingsCache = null;
}

// ---------------------------------------------------------------- audit

export function audit(req: FastifyRequest | null, action: string, detail?: unknown) {
  const u = req?.user;
  run(
    'INSERT INTO audit_log(at, actor_id, actor_name, action, detail) VALUES(?, ?, ?, ?, ?)',
    now(),
    u?.id ?? null,
    u?.displayName ?? null,
    action,
    detail === undefined ? null : JSON.stringify(detail),
  );
}

// ---------------------------------------------------------------- secret + encryption

let secret: Buffer | null = null;

export function serverSecret(): Buffer {
  if (secret) return secret;
  if (!existsSync(paths.secret)) {
    writeFileSync(paths.secret, randomBytes(32).toString('hex'), { mode: 0o600 });
    try { chmodSync(paths.secret, 0o600); } catch { /* best effort on odd filesystems */ }
  }
  secret = Buffer.from(readFileSync(paths.secret, 'utf8').trim(), 'hex');
  if (secret.length !== 32) throw new Error('secret.key is damaged: it must hold 64 hex characters');
  return secret;
}

/** AES-256-GCM. The output is iv.tag.ciphertext in base64url. */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', serverSecret(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}

export function decrypt(box: string): string {
  const [iv, tag, enc] = box.split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', serverSecret(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export function publicOrigin(req: FastifyRequest): string {
  const fromEnv = process.env.PUBLIC_URL?.replace(/\/+$/, '');
  if (fromEnv) return fromEnv;
  return `${req.protocol}://${req.host}`;
}

export function userCount(): number {
  return (one<{ n: number }>('SELECT COUNT(*) AS n FROM users')?.n as number) ?? 0;
}

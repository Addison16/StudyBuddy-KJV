// Sign in with ChatGPT for a self-hosted installation. Only the authorization
// code travels via the local browser. OAuth tokens never enter the web client.
// https://developers.openai.com/siwc/token-sharing-open-source/sign-in
import { createHash, createPublicKey, randomUUID, verify, type JsonWebKey } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { newId } from '@sb/shared';
import { requireUser } from '../auth';
import { all, one, run, tx } from '../db';
import { homeAddress } from '../home';
import { decrypt, encrypt, getSettings, HttpError, now, parse, publicOrigin, sha256, token } from '../util';

const issuer = 'https://auth.openai.com';
export const resource = 'https://api.openai.com/v1';
const dynamic = 'dynamic_agent_client';
const permission = 'chatgpt.tokens.use.direct';
const scope = 'openid profile email offline_access resource.invoke ' + permission;
const prefix = '/api/v1/ai/chatgpt';
const ttl = 10 * 60_000;
const limit = { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } };
const expired = () => new HttpError(400, 'chatgpt_expired', 'This sign-in expired or belongs to a different session. Start again from AI help.');
const reconnect = () => new HttpError(409, 'chatgpt_reconnect', 'Please reconnect your ChatGPT account in AI help.');
const unavailable = () => new HttpError(502, 'chatgpt_unavailable', 'Study Buddy could not verify the connection with OpenAI. Try again later.');
const clientId = z.string().regex(/^[a-zA-Z0-9_-]{4,200}$/).refine(id => id !== dynamic);
const tokens = z.object({
  access_token: z.string().min(1), refresh_token: z.string().min(1).optional(),
  id_token: z.string().min(1).optional(), expires_in: z.number().positive(),
  token_type: z.string().regex(/^Bearer$/i), scope: z.string().optional(),
});
type Profile = { web?: boolean; client: string; sub: string; email?: string };
type Credentials = { reconnect?: boolean; access: string; refresh?: string; idToken: string; expires: number; scopes: string[] };
type Row = { id: string; user_id: string; profile: string; credentials: string | null; active: number; welcomed: number };
type Attempt = { verifier: string; nonce: string; redirect: string; account?: string; client: string };
const profile = (r: Row): Profile => JSON.parse(decrypt(r.profile));
const credentials = (r: Row): Credentials | null => r.credentials ? JSON.parse(decrypt(r.credentials)) : null;
const usable = (c: Credentials | null) => !!c && !c.reconnect && (c.expires > now() || !!c.refresh);
const permitted = (c: Credentials | null) => usable(c) && !!c?.scopes.includes(permission) && c.scopes.includes('resource.invoke');

// Only a registered public client approved for plan use can return directly
// to HTTPS. Dynamic registrations always use the device's loopback listener.
// Never derive a registered redirect from Host or a browser-supplied URL.
function webClient() {
  const client = clientId.safeParse(process.env.CHATGPT_PLAN_CLIENT_ID?.trim()).data;
  const origin = process.env.PUBLIC_URL?.replace(/\/+$/, '');
  const url = origin && URL.parse(origin);
  if (!client || !url || url.protocol !== 'https:' || origin !== url.origin) return;
  return { client, origin, redirect: origin + prefix + '/callback' };
}
const bound = (state: string, session: string) => sha256(JSON.stringify(['chatgpt', state, session]));

export function planUser(req: FastifyRequest) {
  const u = requireUser(req);
  if (getSettings().ai.mode === 'off') throw new HttpError(403, 'ai_off', 'AI help is switched off.');
  const origin = URL.parse(publicOrigin(req));
  if (!origin || !(origin.protocol === 'https:' || (origin.protocol === 'http:' && homeAddress(origin.hostname)))) {
    throw new HttpError(400, 'chatgpt_https', 'ChatGPT sign-in needs a secure HTTPS address when Study Buddy is opened from outside your home network.');
  }
  return u;
}

function getAccount(user: string, id: string) {
  const row = one<Row>('SELECT * FROM chatgpt_accounts WHERE id=? AND user_id=?', id, user);
  if (!row) throw reconnect();
  return row;
}
function activate(user: string, id: string) {
  run('UPDATE chatgpt_accounts SET active=0 WHERE user_id=?', user);
  run('UPDATE chatgpt_accounts SET active=1 WHERE user_id=? AND id=?', user, id);
}
function status(user: string) {
  return { userId: user, webOrigin: webClient()?.origin, accounts: all<Row>('SELECT * FROM chatgpt_accounts WHERE user_id=? ORDER BY rowid', user).map(row => {
    const c = credentials(row), p = profile(row);
    const enabled = permitted(c);
    return { id: row.id, label: (p.email || 'ChatGPT') + ' · ' + row.id.slice(-5),
      web: !!p.web, saved: !!c, active: !!row.active && enabled, connected: usable(c), enabled, welcome: !row.welcomed && enabled };
  }) };
}

async function authFetch(url: string, form?: Record<string, string>) {
  try {
    return await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15_000),
      ...(form ? { method: 'POST', body: new URLSearchParams(form) } : {}) });
  } catch { throw unavailable(); }
}
async function metadata() {
  const res = await authFetch(issuer + '/.well-known/openid-configuration');
  const doc = z.object({issuer: z.string(), jwks_uri: z.string(), revocation_endpoint: z.string().optional()}).safeParse(await res.json().catch(() => null)).data;
  if (!res.ok || doc?.issuer !== issuer || typeof doc.jwks_uri !== 'string' || URL.parse(doc.jwks_uri)?.origin !== issuer) throw unavailable();
  return doc;
}
async function verifyIdentity(jwt: string, client: string, nonce?: string): Promise<Profile> {
  const parts = jwt.split('.');
  if (parts.length !== 3) throw expired();
  const [h, p, sig] = parts;
  const keys = await authFetch((await metadata()).jwks_uri);
  if (!keys.ok) throw unavailable();
  const body = await keys.json().catch(() => null) as { keys: (JsonWebKey & { kid?: string })[] };
  try {
    const { alg, kid } = JSON.parse(Buffer.from(h, 'base64url').toString());
    if (alg !== 'RS256' || typeof kid !== 'string' || !kid) throw expired();
    const key = body.keys.find((j: JsonWebKey & { kid?: string }) => j.kid === kid && j.kty === 'RSA' &&
      (!j.use || j.use === 'sig') && (!j.alg || j.alg === alg));
    if (!key || !verify('RSA-SHA256', Buffer.from(h + '.' + p), createPublicKey({ format: 'jwk', key }), Buffer.from(sig, 'base64url'))) throw expired();
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== issuer || !audiences.includes(client) ||
        ((audiences.length > 1 || claims.azp != null) && claims.azp !== client) ||
        typeof claims.sub !== 'string' || !claims.sub || !Number.isFinite(claims.exp) || claims.exp * 1000 <= now() ||
        (claims.nbf != null && (!Number.isFinite(claims.nbf) || claims.nbf * 1000 > now())) ||
        (nonce !== undefined && claims.nonce !== nonce)) throw expired();
    return { client, sub: claims.sub, email: typeof claims.email === 'string' ? claims.email : undefined };
  } catch { throw expired(); }
}

async function grant(fields: Record<string, string>, prev?: Credentials) {
  const res = await authFetch(issuer + '/api/accounts/oauth/token', { ...fields, resource });
  if (res.status === 400 || res.status === 401) throw reconnect();
  if (!res.ok) throw unavailable();
  const r = tokens.safeParse(await res.json().catch(() => null));
  if (!r.success) throw unavailable();
  const t = r.data;
  const idToken = t.id_token ?? prev?.idToken;
  if (!idToken) throw expired();
  return { access: t.access_token, refresh: t.refresh_token ?? prev?.refresh, idToken,
    expires: now() + t.expires_in * 1000, scopes: t.scope?.split(/\s+/) ?? prev?.scopes ?? [] };
}

// Only one process owns this SQLite installation. Serialize refresh and
// disconnect for each registration so a rotated token cannot be used twice.
const locks = new Map<string, Promise<unknown>>();
async function exclusive<T>(id: string, task: () => Promise<T>): Promise<T> {
  const next = (locks.get(id) ?? Promise.resolve()).then(task, task);
  locks.set(id, next);
  try { return await next; } finally { if (locks.get(id) === next) locks.delete(id); }
}
// A late 401 from an older request must not disable a newer sign-in.
export function rejectPlanAccess(user: string, id: string, access: string) {
  const row = getAccount(user, id);
  const c = credentials(row);
  if (c && c.access === access) {
    run('UPDATE chatgpt_accounts SET active=0, credentials=? WHERE id=? AND user_id=? AND credentials=?',
      encrypt(JSON.stringify({ ...c, reconnect: true })), id, user, row.credentials);
  }
}
export function planAccess(user: string, id: string) {
  return exclusive(id, async () => {
    const row = getAccount(user, id);
    if (!row.active || getSettings().ai.mode === 'off') throw reconnect();
    let c = credentials(row);
    if (!c || !permitted(c)) throw reconnect();
    if (c.refresh && c.expires <= now() + 60_000) {
      const identity = profile(row);
      let next: Credentials;
      try {
        next = await grant({ grant_type: 'refresh_token', client_id: identity.client, refresh_token: c.refresh }, c);
        if (next.idToken !== c.idToken && (await verifyIdentity(next.idToken, identity.client)).sub !== identity.sub) throw reconnect();
      } catch (error) {
        if (error instanceof HttpError && error.code === 'chatgpt_reconnect') rejectPlanAccess(user, id, c.access);
        throw error;
      }
      const updated = run('UPDATE chatgpt_accounts SET credentials=? WHERE id=? AND user_id=? AND credentials=?',
        encrypt(JSON.stringify(next)), id, user, row.credentials);
      if (!updated.changes || !permitted(next) || !getAccount(user, id).active || getSettings().ai.mode === 'off') throw reconnect();
      c = next;
    }
    return c.access;
  });
}

async function revoke(row: Row) {
  const refresh = credentials(row)?.refresh;
  if (!refresh) return true;
  const { client } = profile(row);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const url = (await metadata()).revocation_endpoint;
      if (!url || URL.parse(url)?.origin !== issuer) return false;
      const res = await authFetch(url, { token: refresh, token_type_hint: 'refresh_token', client_id: client });
      if (res.status < 500) return res.ok;
    } catch { /* one retry, then remove the local credentials regardless */ }
    if (!attempt) await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}

export function chatgptAuth(app: FastifyInstance) {
  app.get(prefix, async req => status(planUser(req).id));
  app.post(prefix + '/start', limit, async req => {
    const u = planUser(req);
    const { account, port } = parse(z.object({ account: z.string().min(1).max(80).optional(),
      port: z.number().int().min(1).max(65535).optional() }).strict(), req.body);
    const existing = account ? getAccount(u.id, account) : undefined;
    const saved = existing && profile(existing);
    const web = port == null ? webClient() : undefined;
    if ((!web && !port) || (saved && (!!saved.web !== !!web || (web && saved.client !== web.client)))) {
      throw new HttpError(400, 'chatgpt_method', 'Use the original sign-in method for this account or add a new connection.');
    }
    const client = web?.client ?? saved?.client ?? dynamic;
    run('INSERT OR IGNORE INTO chatgpt_host(id,host) VALUES(1,?)', 'urn:uuid:' + randomUUID());
    const host = one<{ host: string }>('SELECT host FROM chatgpt_host WHERE id=1')!.host;
    const attempt: Attempt = { verifier: token(48), nonce: token(), redirect: web?.redirect ?? `http://127.0.0.1:${port}/auth/callback`, client, account };
    const state = token();
    run('DELETE FROM oauth_states WHERE created_at < ?', now() - ttl);
    run('INSERT INTO oauth_states VALUES(?,?,?,?,?)', bound(state, u.sessionId), u.id, encrypt(JSON.stringify(attempt)), 'chatgpt', now());
    const url = new URL(issuer + '/api/accounts/authorize');
    url.search = new URLSearchParams({ client_id: client, ext_agent_host_id: host, response_type: 'code',
      ...(client === dynamic ? { agent_name_hint: 'Study Buddy KJV' } : existing?.credentials && !permitted(credentials(existing)) ? { prompt: 'consent' } : {}),
      redirect_uri: attempt.redirect, scope, resource, state, nonce: attempt.nonce, code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url') }).toString();
    // Leave account selection to OpenAI. Do not expose a retained ID token
    // to JavaScript on another device during reauthorization.
    return { url: url.href };
  });
  async function finish(req: FastifyRequest, web = false) {
    const u = planUser(req);
    const b = parse(z.object({ state: z.string().length(43), code: z.string().min(1).max(4096).optional(),
      client_id: clientId.optional(), error: z.string().max(200).optional() }), web ? req.query : req.body);
    const row = one<{ verifier: string; created_at: number }>(
      "DELETE FROM oauth_states WHERE scope='chatgpt' AND state=? AND user_id=? RETURNING verifier,created_at", bound(b.state, u.sessionId), u.id);
    if (!row || now() - row.created_at >= ttl) throw expired();
    if (b.error != null || !b.code) throw new HttpError(400, 'chatgpt_cancel', 'ChatGPT sign-in was cancelled. Your existing connections are unchanged.');
    const attempt: Attempt = JSON.parse(decrypt(row.verifier));
    const registration = webClient();
    if (web ? !registration || attempt.redirect !== registration.redirect || attempt.client !== registration.client
        : !attempt.redirect.startsWith('http://127.0.0.1:')) throw expired();
    const client = attempt.client === dynamic ? b.client_id : attempt.client;
    if (!client || (b.client_id && client !== b.client_id)) throw expired();
    const id = attempt.account ?? newId();
    return exclusive(id, async () => {
      const old = attempt.account ? getAccount(u.id, id) : undefined;
      const c = await grant({ grant_type: 'authorization_code', code: b.code!, client_id: client,
        redirect_uri: attempt.redirect, code_verifier: attempt.verifier });
      const identity = await verifyIdentity(c.idToken, client, attempt.nonce);
      if (old && profile(old).sub !== identity.sub) throw expired();
      if (!one('SELECT 1 FROM sessions WHERE id=? AND user_id=?', u.sessionId, u.id) || getSettings().ai.mode === 'off') throw expired();
      tx(() => {
        const p = encrypt(JSON.stringify({ ...identity, web })), secret = encrypt(JSON.stringify(c));
        if (old) run('UPDATE chatgpt_accounts SET profile=?, credentials=? WHERE id=? AND user_id=?', p, secret, id, u.id);
        else run('INSERT INTO chatgpt_accounts(id,user_id,profile,credentials) VALUES(?,?,?,?)', id, u.id, p, secret);
        if (permitted(c)) activate(u.id, id);
        else run('UPDATE chatgpt_accounts SET active=0 WHERE id=?', id);
      });
      return { ...status(u.id), enabled: permitted(c) };
    });
  }
  app.post(prefix + '/finish', limit, req => finish(req));
  app.get(prefix + '/callback', limit, async (req, reply) => {
    if (!webClient()) return reply.code(404).send();
    reply.header('cache-control', 'no-store').header('referrer-policy', 'no-referrer');
    // Consume the code on the server. Only a fixed result reaches the app.
    let result: string;
    try {
      result = (await finish(req, true)).enabled ? 'connected' : 'permission';
    } catch (error) {
      result = error instanceof HttpError && error.code === 'chatgpt_cancel' ? 'cancelled' : 'retry';
    }
    return reply.redirect('/settings?tab=ai&chatgpt_status=' + result);
  });
  app.post(prefix + '/account', limit, async req => {
    const u = planUser(req);
    const { id, action } = parse(z.object({ id: z.string().min(1).max(80), action: z.enum(['select', 'disconnect', 'welcome']) }), req.body);
    return exclusive(id, async () => {
      const row = getAccount(u.id, id);
      let revoked = true;
      if (action === 'disconnect') {
        // The per-account lock blocks new requests until local removal completes.
        try { revoked = await revoke(row); } finally {
          run('UPDATE chatgpt_accounts SET active=0, credentials=NULL WHERE id=? AND user_id=?', id, u.id);
        }
      } else if (action === 'select') {
        if (!permitted(credentials(row))) throw reconnect();
        tx(() => activate(u.id, id));
      } else run('UPDATE chatgpt_accounts SET welcomed=1 WHERE id=? AND user_id=?', id, u.id);
      return { ...status(u.id), revoked };
    });
  });

  // Local desktop installations listen on this port already. For a remote
  // server the optional local helper performs this same browser redirect.
  app.get('/auth/callback', async (req, reply) => {
    if (req.hostname !== '127.0.0.1' || req.protocol !== 'http') return reply.code(404).send();
    reply.header('cache-control', 'no-store').header('referrer-policy', 'no-referrer');
    return reply.redirect('/settings?tab=ai#chatgpt=' + new URLSearchParams(req.query as Record<string, string>).toString());
  });
}

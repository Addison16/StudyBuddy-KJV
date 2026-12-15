import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireAdmin, requireUser } from '../auth';
import { one, run } from '../db';
import { audit, getSettings, HttpError, now, parse, publicOrigin, saveSettings, sha256, token } from '../util';
import { createProvider } from './providers';

// OpenRouter supports a single-use code for containers with no public callback.
// Keep the PKCE verifier on this server for both routes. A pasted code never enters a URL.
const ttl = 10 * 60 * 1000;
const startInput = z.object({ scope: z.enum(['user', 'server']).default('user') });
type Scope = z.infer<typeof startInput>['scope'];
type Flow = 'redirect' | 'code';
const back = (scope: Scope) => scope === 'server' ? '/admin?tab=ai' : '/settings?tab=ai';
const boundState = (state: string, flow: Flow, session: string) => sha256(JSON.stringify([state, flow, session]));
const prefix = '/api/v1/ai/openrouter';
const limit = { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } };

function begin(req: FastifyRequest, scope: Scope, flow: Flow, callback?: string) {
  const u = scope === 'server' ? requireAdmin(req) : requireUser(req);
  if (getSettings().ai.mode === 'off') throw new HttpError(400, 'ai_off', 'The admin has switched off AI help.');
  const state = token(32);
  const verifier = token(48);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  run('DELETE FROM oauth_states WHERE created_at < ?', now() - ttl);
  run('INSERT INTO oauth_states(state,user_id,verifier,scope,created_at) VALUES(?,?,?,?,?)',
    boundState(state, flow, u.sessionId), u.id, verifier, scope, now());
  const url = new URL('https://openrouter.ai/auth');
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('key_label', scope === 'server' ? 'Study Buddy shared' : 'Study Buddy personal');
  if (callback) {
    url.searchParams.set('callback_url', callback);
    url.searchParams.set('state', state);
  }
  return { state, url: url.href };
}

async function finish(req: FastifyRequest, flow: Flow, code?: string, state?: string) {
  const user = req.user;
  const invalid = { scope: 'user', result: 'session' } as const;
  if (!user || typeof state !== 'string' || state.length !== 43) return invalid;
  // Atomically consume the state, even on cancellation. Another account or flow cannot consume it.
  const pending = one<{ verifier: string; scope: Scope; created_at: number }>(
    'DELETE FROM oauth_states WHERE state=? AND user_id=? RETURNING verifier,scope,created_at',
    boundState(state, flow, user.sessionId), user.id,
  );
  if (!pending || (pending.scope === 'server' && user.role !== 'admin')) return invalid;
  const { scope } = pending;
  if (now() - pending.created_at >= ttl || getSettings().ai.mode === 'off') return { scope, result: 'session' };
  if (!code || typeof code !== 'string' || code.length > 1024) return { scope, result: 'cancelled' };
  try {
    const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: pending.verifier, code_challenge_method: 'S256' }),
    });
    if (!res.ok) return { scope, result: [400, 401, 403].includes(res.status) ? 'rejected' : 'unavailable' };
    const parsed = z.object({ key: z.string().trim().min(1) }).safeParse(await res.json());
    if (!parsed.success) return { scope, result: 'rejected' };
    const row = await createProvider({ scope, userId: user.id, kind: 'openrouter', apiKey: parsed.data.key, test: true });
    if (scope === 'server') {
      const s = getSettings().ai;
      saveSettings({ ai: { ...s, sharedProviderId: row.id, defaultModel: row.default_model } });
      audit(req, 'ai.server_provider_added', { kind: row.kind });
    }
    return { scope, result: 'connected' };
  } catch (error) {
    const result = error instanceof HttpError && error.code === 'provider_test_failed' ? 'validation' : 'unavailable';
    req.log.warn({ result }, 'OpenRouter connection failed');
    return { scope, result };
  }
}

export function openRouterRoutes(app: FastifyInstance) {
  app.get(`${prefix}/start`, limit, async (req, reply) => {
    requireUser(req);
    const { scope } = parse(startInput, req.query);
    if (scope === 'server') requireAdmin(req);
    const origin = URL.parse(publicOrigin(req));
    reply.header('cache-control', 'no-store');
    if (!origin || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash ||
      !(origin.protocol === 'https:' || (origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)))) {
      return reply.redirect(`${back(scope)}&openrouter=address`);
    }
    return reply.redirect(begin(req, scope, 'redirect', `${origin.origin}${prefix}/callback`).url);
  });
  app.get(`${prefix}/callback`, async (req, reply) => {
    reply.header('cache-control', 'no-store').header('referrer-policy', 'no-referrer');
    const { code, state } = req.query as { code?: string; state?: string };
    const { scope, result } = await finish(req, 'redirect', code, state);
    return reply.redirect(`${back(scope)}&openrouter=${result}`);
  });
  app.post(`${prefix}/code`, limit, async (req, reply) => {
    const { scope } = parse(startInput, req.body);
    reply.header('cache-control', 'no-store');
    return begin(req, scope, 'code');
  });
  app.post(`${prefix}/redeem`, limit, async (req, reply) => {
    requireUser(req);
    const input = parse(z.object({ code: z.string().trim().min(1).max(1024), state: z.string().length(43) }), req.body);
    reply.header('cache-control', 'no-store');
    return finish(req, 'code', input.code, input.state);
  });
}

import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'study-connection-'));
const app = Fastify();
const prefix = '/api/v1/ai/openrouter';
const network = vi.fn();
const request = (path: string, body?: object, session = 'reader') => app.inject({
  method: body ? 'POST' : 'GET', url: prefix + path, payload: body,
  headers: { cookie: `sb_session=${session}`, 'x-sb': '1' },
});
const start = async () => new URL((await request('/start')).headers.location!);
const getDb = () => import('../src/db');

beforeAll(async () => {
  vi.stubEnv('DATA_DIR', dir);
  const { openDb, run } = await getDb();
  openDb();
  const { registerAuth } = await import('../src/auth');
  const { HttpError, sha256, saveSettings, getSettings } = await import('../src/util');
  await app.register(cookie);
  registerAuth(app);
  app.setErrorHandler((err, _req, reply) => reply.code(err instanceof HttpError ? err.status : 500).send({ error: true }));
  await (await import('../src/routes/ai')).aiRoutes(app);
  for (const name of ['admin', 'reader']) {
    run('INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)',
      name, name, name, '', name === 'admin' ? 'admin' : 'member', Date.now());
    run('INSERT INTO sessions(id,token_hash,user_id,created_at,last_seen_at) VALUES (?,?,?,?,?)',
      name, sha256(name), name, Date.now(), Date.now());
  }
  saveSettings({ ai: { ...getSettings().ai, mode: 'byok' } });
  vi.stubGlobal('fetch', network);
});

beforeEach(() => {
  vi.stubEnv('PUBLIC_URL', 'https://study.example.org/');
  network.mockReset().mockImplementation(async (url: string | Request) => {
    switch (typeof url === 'string' ? url : url.url || String(url)) {
      case 'https://openrouter.ai/api/v1/auth/keys': return Response.json({ key: 'test-private-key' });
      case 'https://openrouter.ai/api/v1/key': return Response.json({ data: { label: 'test' } });
      case 'https://openrouter.ai/api/v1/models': return Response.json({ data: [{ id: 'demo', object: 'model' }] });
      default: throw new Error('Unexpected upstream request');
    }
  });
});

afterAll(async () => {
  await app.close();
  (await getDb()).closeDb();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it('uses a clean callback and session-bound state, consumes it once, and stores only an encrypted key', async () => {
  const url = await start();
  expect(url.origin).toBe('https://openrouter.ai');
  expect(url.searchParams.get('callback_url')).toBe('https://study.example.org/api/v1/ai/openrouter/callback');
  const path = `/callback?state=${url.searchParams.get('state')}&code=test`;
  expect((await request(path, undefined, 'admin')).headers.location).toMatch(/openrouter=session/);
  expect(network).not.toHaveBeenCalled();
  const done = await request(path);
  expect(done.headers.location).toBe('/settings?tab=ai&openrouter=connected');
  expect(done.headers['referrer-policy']).toBe('no-referrer');
  const exchange = JSON.parse(network.mock.calls[0][1].body);
  expect(createHash('sha256').update(exchange.code_verifier).digest('base64url')).toBe(url.searchParams.get('code_challenge'));
  expect((await request(path)).headers.location).toMatch(/openrouter=session/);
  expect(network).toHaveBeenCalledTimes(3);
  const { one } = await getDb();
  const row = one('SELECT user_id,scope,key_enc FROM ai_providers WHERE user_id=?', 'reader');
  expect(row).toMatchObject({ user_id: 'reader', scope: 'user' });
  expect(row?.key_enc).not.toContain('test-private-key');
});

it('offers a code without a callback, binds it to the original scope and honors admin rights', async () => {
  vi.stubEnv('PUBLIC_URL', 'http://192.168.1.20:8080');
  expect((await request('/start')).headers.location).toMatch(/openrouter=address/);
  expect((await request('/code', { scope: 'server' })).statusCode).toBe(403);
  expect((await request('/start?scope=unknown')).statusCode).toBe(400);
  const { state, url } = (await request('/code', { scope: 'server' }, 'admin')).json();
  expect(url).not.toContain('callback_url');
  expect(url).not.toContain(state);
  expect((await request(`/callback?state=${state}&code=test`, undefined, 'admin')).headers.location).toMatch(/openrouter=session/);
  expect((await request('/redeem', { code: 'test', state })).json().result).toBe('session');
  expect(network).not.toHaveBeenCalled();
  const success = await request('/redeem', { code: 'test', state }, 'admin');
  expect(success.json()).toEqual({ scope: 'server', result: 'connected' });
  expect((await request('/redeem', { code: 'test', state }, 'admin')).json().result).toBe('session');
});

it('handles expired codes and distinguishes rejection from service failure without disclosing secrets', async () => {
  const code = async () => (await request('/code', {})).json().state;
  const expired = await code();
  (await getDb()).run('UPDATE oauth_states SET created_at=0');
  expect((await request('/redeem', { code: 'test', state: expired })).json().result).toBe('session');
  expect(network).not.toHaveBeenCalled();
  network.mockResolvedValueOnce(new Response('private', { status: 403 }));
  expect((await request('/redeem', { code: 'test', state: await code() })).json()).toEqual({ scope: 'user', result: 'rejected' });
  network.mockRejectedValueOnce(new Error('private'));
  expect((await request('/redeem', { code: 'test', state: await code() })).json()).toEqual({ scope: 'user', result: 'unavailable' });
});

it('checks a pasted key at the authenticated endpoint before reading the public models', async () => {
  network.mockResolvedValueOnce(new Response('test-private-key', { status: 401 }));
  const r = await app.inject({ method: 'POST', url: '/api/v1/ai/providers',
    headers: { cookie: 'sb_session=reader', 'x-sb': '1' },
    payload: { kind: 'openrouter', apiKey: 'test-private-key' } });
  expect(r.statusCode).toBe(400);
  expect(r.body).not.toContain('test-private-key');
  expect(network).toHaveBeenCalledTimes(1);
  expect(network.mock.calls[0][0]).toBe('https://openrouter.ai/api/v1/key');
});

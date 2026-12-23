import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'study-plan-'));
const app = Fastify();
const db = () => import('../src/db');
const random = () => randomBytes(32).toString('base64url');
const session = random(), other = random(), secondSession = random();
const request = (path: string, body?: object, login = session) => app.inject({
  method: body ? 'POST' : 'GET', url: '/api/v1/ai' + path, payload: body,
  headers: { cookie: 'sb_session=' + login, 'x-sb': '1' },
});
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const issuer = 'https://auth.openai.com';
const client = 'oaiapp_' + random(), subject = random(), kid = random();
const access = random(), refresh = random(), rotated = random();
const encode = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const scopes = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
let auth: URLSearchParams;
let scope: string, lifetime: number, wrong: boolean, fail: boolean;
let calls: URLSearchParams[], inputs: Record<string, unknown>[];
const upstream = vi.fn(async (target: string | Request, init?: RequestInit) => {
  const url = typeof target === 'string' ? target : target.url || String(target);
  const headers = new Headers(init?.headers);
  const params = new URLSearchParams(String(init?.body));
  switch (url) {
    case issuer + '/.well-known/openid-configuration':
      return Response.json({ issuer, jwks_uri: issuer + '/keys', revocation_endpoint: issuer + '/revoke' });
    case issuer + '/keys':
      return Response.json({ keys: [{ ...publicKey.export({format:'jwk'}), kid, alg:'RS256', use:'sig' }] });
    case issuer + '/api/accounts/oauth/token': {
      calls.push(params);
      if (params.get('grant_type') === 'refresh_token') return Response.json({
        access_token: access, refresh_token: rotated, expires_in: 3600, token_type: 'Bearer',
      });
      const unsigned = encode({ alg: 'RS256', kid }) + '.' + encode({ sub: subject, email: 'tester@example.org',
        nonce: wrong ? random() : auth.get('nonce'), exp: Date.now() / 1000 + 600, aud: client, iss: issuer });
      return Response.json({ access_token: access, refresh_token: refresh, expires_in: lifetime, scope, token_type: 'Bearer',
        id_token: unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url') });
    }
    case issuer + '/revoke':
      calls.push(params);
      return Response.json({});
    case 'https://api.openai.com/v1/models':
      if (headers.get('authorization') !== 'Bearer ' + access) return new Response(null, { status: 401 });
      return Response.json({ models: [{ visibility:'hide', slug:'hidden', display_name:'Hidden' },
        { visibility:'list', slug:'test', display_name:'First' }] });
    case 'https://api.openai.com/v1/responses': {
      if (headers.get('authorization') !== 'Bearer ' + access) return new Response(null, { status: 401 });
      inputs.push(JSON.parse(String(init?.body)));
      if (fail) return Response.json({ error: { code: 'usage_limit_reached', message: access } }, { status: 429 });
      const events = [{ type:'response.output_text.delta', delta:'Read John 3:16.' },
        { type:'response.completed', response:{ usage:{input_tokens:12,output_tokens:5} } }];
      return new Response(events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join(''), { headers:{'content-type':'text/event-stream'} });
    }
    default: throw new Error('Unexpected network request');
  }
});
async function start(account?: string) {
  const result = await request('/chatgpt/start', { port: 1455, account });
  expect(result.statusCode).toBe(200);
  const url = new URL(result.json().url);
  expect(url.origin).toBe(issuer);
  auth = url.searchParams;
  return { client_id: client, state: auth.get('state'), code: random() };
}
async function connect() {
  const result = await request('/chatgpt/finish', await start());
  expect(result.statusCode).toBe(200);
  return result.json().accounts[0].id as string;
}
beforeAll(async () => {
  vi.stubEnv('DATA_DIR', dir);
  const { openDb, run } = await db();
  openDb();
  const { registerAuth } = await import('../src/auth');
  const { HttpError, sha256 } = await import('../src/util');
  (await import('../src/library')).loadLibrary();
  await app.register(cookie);
  registerAuth(app);
  app.setErrorHandler((e, _req, res) => res.code(e instanceof HttpError ? e.status : 500).send({ error: true }));
  await (await import('../src/routes/ai')).aiRoutes(app);
  for (const [login, user] of [[session, 'reader'], [secondSession,'reader'], [other,'other']]) {
    run('INSERT OR IGNORE INTO users(id,username,display_name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)', user,user,user,'','member',Date.now());
    run('INSERT INTO sessions(id,token_hash,user_id,created_at,last_seen_at) VALUES (?,?,?,?,?)', random(),sha256(login),user,Date.now(),Date.now());
  }
  vi.stubGlobal('fetch', upstream);
});
beforeEach(async () => {
  const { saveSettings, getSettings } = await import('../src/util');
  saveSettings({ ai: { ...getSettings().ai, mode: 'byok' } });
  (await db()).run('DELETE FROM chatgpt_accounts');
  vi.stubEnv('PUBLIC_URL','https://study.example.org');
  vi.stubEnv('CHATGPT_PLAN_CLIENT_ID', undefined);
  upstream.mockClear();
  scope = scopes;
  lifetime = 3600;
  wrong = fail = false;
  calls = [];
  inputs = [];
});
afterAll(async () => {
  await app.close();
  (await db()).closeDb();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(dir,{recursive:true,force:true});
});

it('binds PKCE and state to this session, encrypts the connection, and reuses the registered client', async () => {
  const grant = await start();
  expect(auth.get('redirect_uri')).toBe('http://127.0.0.1:1455/auth/callback');
  expect(auth.get('client_id')).toBe('dynamic_agent_client');
  const host = auth.get('ext_agent_host_id');
  for (const user of [other, secondSession]) expect((await request('/chatgpt/finish', grant,user)).statusCode).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  const done = await request('/chatgpt/finish',grant);
  expect(done.json().accounts[0]).toMatchObject({active:true,welcome:true,enabled:true});
  expect(calls[0].get('client_id')).toBe(client);
  expect(createHash('sha256').update(calls[0].get('code_verifier')!).digest('base64url')).toBe(auth.get('code_challenge'));
  expect((await request('/chatgpt/finish',grant)).statusCode).toBe(400);
  const row = (await db()).one('SELECT * FROM chatgpt_accounts')!;
  for (const secret of [refresh, access, subject, client]) {
    expect(JSON.stringify(row)).not.toContain(secret);
    expect(done.body).not.toContain(secret);
  }
  await request('/chatgpt/account',{id:row.id,action:'welcome'});
  const again = await start(String(row.id));
  expect(auth.get('client_id')).toBe(client);
  expect(auth.get('ext_agent_host_id')).toBe(host);
  expect(auth.has('agent_name_hint')).toBe(false);
  const reconnected = await request('/chatgpt/finish',{...again,client_id:undefined});
  expect(reconnected.json().accounts[0]).toMatchObject({active:true,welcome:false,id:row.id});
});

it('rejects a wrong nonce, expired grants and missing direct permission',async () => {
  wrong = true;
  expect((await request('/chatgpt/finish',await start())).statusCode).toBe(400);
  const expired = await start();
  (await db()).run('UPDATE oauth_states SET created_at=0');
  expect((await request('/chatgpt/finish',expired)).statusCode).toBe(400);
  wrong = false;
  scope = 'openid email resource.invoke';
  const id = await connect();
  expect((await request('/chatgpt')).json().accounts[0]).toMatchObject({active:false,enabled:false});
  expect((await request('/chatgpt/account',{id,action:'select'})).statusCode).toBe(409);
  expect((await request('/chatgpt/models?account='+id)).statusCode).toBe(409);
});

it('serializes renewal, filters the model list, revokes the latest token and stops after disconnect', async () => {
  lifetime = 10;
  const id = await connect();
  const url = '/chatgpt/models?account='+id;
  expect((await request(url,undefined,other)).statusCode).toBe(409);
  for (const res of await Promise.all([request(url),request(url)])) {
    expect(res.json()).toEqual({models:[{id:'test',name:'First'}]});
  }
  expect(calls).toHaveLength(2);
  expect(calls[1].get('refresh_token')).toBe(refresh);
  expect(calls[1].has('scope')).toBe(false);
  const disconnect = await request('/chatgpt/account',{id,action:'disconnect'});
  expect(disconnect.json().revoked).toBe(true);
  expect(calls[2].get('token')).toBe(rotated);
  expect((await request(url)).statusCode).toBe(409);
  expect((await db()).one('SELECT credentials FROM chatgpt_accounts')?.credentials).toBeNull();
});

it('streams with the selected KJV passage, keeps history separate and never falls back to a paid key', async () => {
  const id = await connect();
  const body = { chatgptAccount:id, model:'test', message:'Explain', context:{ref:'John 3:16'} };
  expect((await request('/chat',{...body,context:{includeNotes:true}})).statusCode).toBe(400);
  expect((await request('/chat',{...body,providerId:'other'})).statusCode).toBe(400);
  const res = await request('/chat',body);
  expect(res.body).toContain('event: done');
  expect(res.body).toContain('Read John 3:16');
  expect(inputs[0]).toMatchObject({model:'test',store:false,stream:true});
  expect(JSON.stringify(inputs[0].input)).toContain('For God so loved the world');
  expect((await request('/chats')).json().chats).toEqual([]);
  const [chat] = (await request('/chats?account='+id)).json().chats;
  expect((await request('/chats/'+chat.id,undefined,other)).statusCode).toBe(404);
  expect((await request('/chats/'+chat.id)).json().messages).toHaveLength(2);
  fail = true;
  const quota = await request('/chat',{...body,chatId:chat.id});
  expect(quota.body).toContain('chatgpt_limit');
  expect(quota.body).not.toContain(access);
  expect(inputs).toHaveLength(2);
  expect(inputs[1].input).toHaveLength(3);
});

it('only uses the fixed HTTPS return with a configured public plan client and the initiating session', async () => {
  const path = '/chatgpt/callback';
  expect((await request('/chatgpt/start', {})).statusCode).toBe(400);
  expect((await request(path)).statusCode).toBe(404);
  vi.stubEnv('CHATGPT_PLAN_CLIENT_ID', client);
  const origin = 'https://study.example.org';
  for (const bad of [undefined, 'http://localhost', origin + '/other', origin + '?query', 'https://name@study.example.org']) {
    vi.stubEnv('PUBLIC_URL', bad);
    expect((await request('/chatgpt/start', {})).statusCode).toBe(400);
  }
  vi.stubEnv('PUBLIC_URL', origin + '/');
  expect((await request('/chatgpt')).json().webOrigin).toBe(origin);
  expect((await request('/chatgpt/start', { redirect: origin })).statusCode).toBe(400);
  const begin = async () => {
    const result = await request('/chatgpt/start', {});
    auth = new URL(result.json().url).searchParams;
    expect(auth.get('client_id')).toBe(client);
    expect(auth.has('agent_name_hint')).toBe(false);
    expect(auth.get('redirect_uri')).toBe(origin + '/api/v1/ai' + path);
    return path + '?state=' + auth.get('state');
  };
  const back = '/settings?tab=ai&chatgpt_status=';
  const callback = await begin() + '&code=' + random();
  expect((await request(callback, undefined, other)).headers.location).toBe(back + 'retry');
  expect((await request(callback, undefined, secondSession)).headers.location).toBe(back + 'retry');
  expect(upstream).not.toHaveBeenCalled();
  const done = await request(callback);
  expect(done.headers.location).toBe(back + 'connected');
  expect(done.headers['cache-control']).toBe('no-store');
  expect(done.headers['referrer-policy']).toBe('no-referrer');
  expect(calls[0].get('redirect_uri')).toBe(auth.get('redirect_uri'));
  expect(createHash('sha256').update(calls[0].get('code_verifier')!).digest('base64url')).toBe(auth.get('code_challenge'));
  expect((await request(callback)).headers.location).toBe(back + 'retry');
  const [account] = (await request('/chatgpt')).json().accounts;
  expect(account).toMatchObject({active:true, web:true, connected:true, enabled:true});
  expect((await request('/chatgpt/start',{account:account.id,port:1234})).statusCode).toBe(400);
  expect((await request(await begin() + '&error=access_denied')).headers.location).toBe(back + 'cancelled');
  expect((await request(await begin() + '&code=x&client_id=another')).headers.location).toBe(back + 'retry');
  expect(calls).toHaveLength(1);
  scope = 'openid profile email';
  expect((await request(await begin() + '&code=' + random())).headers.location).toBe(back + 'permission');
  expect((await request('/chatgpt')).json().accounts[0].active).toBe(true);
});

it('keeps the browser and loopback completion paths separate', async () => {
  vi.stubEnv('CHATGPT_PLAN_CLIENT_ID', client);
  const local = await start();
  expect((await request('/chatgpt/callback?' + new URLSearchParams({ ...local, state: local.state! }))).headers.location).toContain('retry');
  const web = await request('/chatgpt/start', {});
  const state = new URL(web.json().url).searchParams.get('state');
  expect((await request('/chatgpt/finish', {state,code: random()})).statusCode).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
});

it('refuses a pending HTTPS approval if the registered address or client changed', async () => {
  for (const field of ['PUBLIC_URL', 'CHATGPT_PLAN_CLIENT_ID']) {
    vi.stubEnv('PUBLIC_URL', 'https://study.example.org');
    vi.stubEnv('CHATGPT_PLAN_CLIENT_ID', client);
    const begin = await request('/chatgpt/start', {});
    const state = new URL(begin.json().url).searchParams.get('state');
    vi.stubEnv(field, field === 'PUBLIC_URL' ? 'https://different.example.org' : 'oaiapp_changed');
    const result = await request('/chatgpt/callback?state=' + state + '&code=' + random());
    expect(result.headers.location).toBe('/settings?tab=ai&chatgpt_status=retry');
  }
  expect(upstream).not.toHaveBeenCalled();
  expect((await request('/chatgpt')).json()).toMatchObject({ userId: 'reader', accounts: [] });
});

it('preserves a reconnected plan when an older request fails late', async () => {
  const id = await connect();
  const { rejectPlanAccess } = await import('../src/ai/chatgpt-auth');
  rejectPlanAccess('reader', id, random());
  expect((await request('/chatgpt')).json().accounts[0]).toMatchObject({ active: true, connected: true });
  expect((await request('/chatgpt', undefined, other)).json()).toMatchObject({ userId: 'other', accounts: [] });
});

it('keeps the account available when renewal is temporarily unavailable', async () => {
  lifetime = 5;
  const id = await connect();
  const url = '/chatgpt/models?account=' + id;
  upstream.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect((await request(url)).statusCode).toBe(502);
  expect((await request('/chatgpt')).json().accounts[0]).toMatchObject({ active: true, enabled: true });
  expect((await request(url)).statusCode).toBe(200);
});

it('retires rejected sign-ins and allows an explicit reconnection', async () => {
  lifetime = 10;
  const id = await connect();
  const url = '/chatgpt/models?account=' + id;
  upstream.mockResolvedValueOnce(new Response(null, { status: 400 }));
  expect((await request(url)).statusCode).toBe(409);
  expect((await request('/chatgpt')).json().accounts[0]).toMatchObject({ active:false, connected:false, enabled:false });
  lifetime = 3600;
  expect((await request('/chatgpt/finish', await start(id))).json().accounts[0].active).toBe(true);
  upstream.mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect((await request(url)).statusCode).toBe(429);
  expect((await request('/chatgpt')).json().accounts[0].active).toBe(true);
  upstream.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect((await request(url)).statusCode).toBe(409);
  expect((await request('/chatgpt')).json().accounts[0].active).toBe(false);
});

it('honors admin policy, HTTPS and the local callback boundary', async () => {
  const callback = '/auth/callback?state=' + random() + '&code=' + random();
  expect((await app.inject({url:callback,headers:{host:'example.org'}})).statusCode).toBe(404);
  const local = await app.inject({url:callback,headers:{host:'127.0.0.1:8080'}});
  expect(local.headers.location).toMatch(/^\/settings\?tab=ai#chatgpt=/);
  expect(local.headers['cache-control']).toBe('no-store');
  for (const open of ['http://study.example.org', 'http://8.8.8.8', 'http://172.32.0.1', 'http://192.168.1.2.example.org', 'http://[2001:db8::1]']) {
    vi.stubEnv('PUBLIC_URL', open);
    expect((await request('/chatgpt/start',{port:1455})).statusCode, open).toBe(400);
  }
  for (const home of ['http://192.168.1.2:8080', 'http://10.0.0.5', 'http://100.101.1.1', 'http://tower:8080', 'http://tower.local', 'http://[fd00::1]']) {
    vi.stubEnv('PUBLIC_URL', home);
    expect((await request('/chatgpt')).statusCode, home).toBe(200);
  }
  const { saveSettings, getSettings } = await import('../src/util');
  saveSettings({ai:{...getSettings().ai,mode:'off'}});
  expect((await request('/chatgpt')).statusCode).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});

it('runs a second pass on the selected plan, reports it in history and keeps the raw attachment out of storage', async () => {
  const account = await connect();
  const attachment = { title: 'Local book', location: 'page 3', text: random() };
  const result = await request('/chat', {
    chatgptAccount: account, model: 'test', message: 'What is faith?',
    study: { depth: 'research', lens: 'dispensational', attachments: [attachment] },
  });
  expect(result.body).toContain('event: study');
  expect(result.body).toContain('"reviewed":true');
  expect(result.body.match(/Read John 3:16/g)).toHaveLength(1);
  expect(inputs).toHaveLength(2);
  expect(inputs[0].instructions).toContain('dispensational');
  expect(inputs[1].instructions).toContain('Independently check');
  expect(JSON.stringify(inputs[0].input)).toContain('Hebrews 11:1');
  expect(JSON.stringify(inputs[1].input)).toContain(attachment.text);
  const [chat] = (await request('/chats?account=' + account)).json().chats;
  const history = await request('/chats/' + chat.id);
  expect(history.body).not.toContain(attachment.text);
  expect(history.json().messages[1].meta.report.reviewed).toBe(true);
  await request('/chat', { chatgptAccount: account, chatId: chat.id, model: 'test', message: 'What is sin?' });
  expect(inputs).toHaveLength(3);
  expect(JSON.stringify(inputs[2])).not.toContain(attachment.text);
});

it('preloads local Ollama without tool calls and never streams or saves an unchecked draft', async () => {
  const { createProvider } = await import('../src/ai/providers');
  const row = await createProvider({ scope:'user', userId:'reader', model:'local', kind:'ollama', test:false });
  const replies = ['Draft only. Read John 3:16.', '[[KJV:John 11:35]] “Wrong wording” (John 3:16)'];
  for (const text of replies) upstream.mockImplementationOnce(async (_, init) => {
    inputs.push(JSON.parse(String(init?.body)));
    const chunk = { choices: [{ index: 0, delta: { content: text }, finish_reason: 'stop' }] };
    return new Response('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n', { headers: {'content-type':'text/event-stream'} });
  });
  const res = await request('/chat', { providerId: row.id, message: 'What is faith?', study: { depth: 'research' } });
  expect(inputs).toHaveLength(2);
  expect(inputs[0].tools).toBeUndefined();
  expect(JSON.stringify(inputs[0].messages)).toContain('Now faith is the substance');
  expect(JSON.stringify(inputs[1].messages)).toContain('For God so loved');
  expect(res.body).toContain('Jesus wept.');
  expect(res.body).toContain('withheld');
  expect(res.body).not.toContain('Wrong wording');
  expect(res.body).not.toContain('Draft only');
  const [chat] = (await request('/chats')).json().chats;
  const history = await request('/chats/' + chat.id);
  expect(history.body).not.toContain('Wrong wording');
  expect(history.body).not.toContain('Draft only');
});

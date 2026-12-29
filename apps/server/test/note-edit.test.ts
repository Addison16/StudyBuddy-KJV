import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'study-writing-'));
const app = Fastify();
const network = vi.fn();
let local: string, shared: string, claude: string;
const send = (data: object = {}, username = 'reader') => app.inject({
  method: 'POST', url: '/api/v1/ai/note-edit', headers: { cookie: 'sb_session=' + username, 'x-sb': '1' },
  payload: { providerId: local, mode: 'proofread', parts: ['i need patience.'], ...data },
});
const completion = (content: string, reason = 'stop') => Response.json({
  choices: [{ finish_reason: reason, message: { role: 'assistant', content } }],
  usage: { prompt_tokens: 50, completion_tokens: 10 },
});

beforeAll(async () => {
  vi.stubEnv('DATA_DIR', dir);
  const { openDb, run } = await import('../src/db');
  openDb();
  const { registerAuth } = await import('../src/auth');
  const { HttpError, sha256 } = await import('../src/util');
  await app.register(cookie);
  registerAuth(app);
  app.setErrorHandler((err, _req, reply) => reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  await (await import('../src/routes/ai')).aiRoutes(app);
  for (const name of ['reader', 'other']) {
    run('INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)',
      name, name, name, '', 'member', Date.now());
    run('INSERT INTO sessions(id,token_hash,user_id,created_at,last_seen_at) VALUES (?,?,?,?,?)',
      name, sha256(name), name, Date.now(), Date.now());
  }
  const { createProvider } = await import('../src/ai/providers');
  local = (await createProvider({ kind: 'ollama', scope: 'user', userId: 'reader', model: 'local' })).id;
  shared = (await createProvider({ kind: 'openai', scope: 'server', userId: null, apiKey: 'test', model: 'team' })).id;
  claude = (await createProvider({ kind: 'anthropic', scope: 'user', userId: 'reader', apiKey: 'test' })).id;
  vi.stubGlobal('fetch', network);
});

beforeEach(async () => {
  network.mockReset();
  const { saveSettings, getSettings } = await import('../src/util');
  saveSettings({ ai: { ...getSettings().ai, mode: 'shared', sharedProviderId: shared, dailyLimit: 1 } });
  (await import('../src/db')).run('DELETE FROM ai_usage');
});

afterAll(async () => {
  await app.close();
  (await import('../src/db')).closeDb();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it('sends a single editing prompt with no tools, lookup, conversation or other note data', async () => {
  network.mockResolvedValueOnce(completion('I need patience.'));
  const result = await send();
  expect(result.statusCode).toBe(200);
  expect(result.headers['cache-control']).toBe('no-store');
  expect(result.json()).toEqual({ parts: ['I need patience.'] });
  expect(network).toHaveBeenCalledTimes(1);
  const body = JSON.parse(network.mock.calls[0][1].body);
  expect(body.model).toBe('local');
  expect(body.tools).toBeUndefined();
  expect(body.messages).toEqual([
    { role: 'system', content: expect.stringContaining('Fix spelling') },
    { role: 'user', content: 'i need patience.' },
  ]);
  const { all } = await import('../src/db');
  expect(all('SELECT * FROM ai_chats')).toEqual([]);
  expect(all('SELECT * FROM ai_messages')).toEqual([]);
});

it('uses a separate rewrite instruction and preserves the order of formatted fragments', async () => {
  network.mockResolvedValueOnce(Response.json({ stop_reason: 'end_turn', usage: { input_tokens: 8, output_tokens: 8 },
    content: [{ type: 'text', text: '["I need to listen","more closely."]' }] }));
  const result = await send({ mode: 'rewrite', providerId: claude, parts: ['I have to listen', 'more carefully.'] });
  expect(result.json()).toEqual({ parts: ['I need to listen', 'more closely.'] });
  const body = JSON.parse(network.mock.calls[0][1].body);
  expect(body.system).toContain('own voice');
  expect(body.tools).toBeUndefined();
  expect(JSON.parse(body.messages[0].content)).toEqual(['I have to listen', 'more carefully.']);
});

it('requires an authorized connection and a bounded, explicit edit request', async () => {
  expect((await send({}, 'unknown')).statusCode).toBe(401);
  expect((await send({}, 'other')).statusCode).toBe(404);
  for (const bad of [{ mode: 'research' }, { parts: [] }, { parts: [' '] }, { parts: ['x'.repeat(6001)] },
    { parts: Array(81).fill('a') }, { parts: ['x'.repeat(3001), 'y'.repeat(3001)] },
    { providerId: undefined }, { chatgptAccount: 'also' }, { context: { includeNotes: true } }]) {
    expect((await send(bad)).statusCode).toBe(400);
  }
  const { saveSettings, getSettings } = await import('../src/util');
  saveSettings({ ai: { ...getSettings().ai, mode: 'off' } });
  expect((await send()).statusCode).toBe(400);
  expect(network).not.toHaveBeenCalled();
});

it('charges one use to the shared allowance and never switches connections automatically', async () => {
  network.mockResolvedValueOnce(completion('I need patience.'));
  expect((await send({ providerId: shared })).statusCode).toBe(200);
  expect((await send({ providerId: shared })).statusCode).toBe(429);
  expect(network).toHaveBeenCalledTimes(1);
});

it('rejects truncated responses and redacts upstream errors', async () => {
  network.mockResolvedValueOnce(completion('I need', 'length'));
  expect((await send()).statusCode).toBe(422);
  network.mockRejectedValueOnce(new Error('private provider details'));
  const failed = await send();
  expect(failed.statusCode).toBe(502);
  expect(failed.body).not.toContain('private');
  expect(network).toHaveBeenCalledTimes(2);
});

it('rejects lost fragments, changed references, quotations, numbers, negation and extra commentary', async () => {
  const { checkedParts } = await import('../src/ai/note-edit');
  for (const [original, response] of [
    [['First', 'second'], '["First"]'], [['First', 'second'], '["First", ""]'],
    [['Read John 3:16'], 'Read Luke 3:16'], [['In 3 days'], 'In 4 days'],
    [['I am not sure.'], 'I am sure.'], [['“Jesus wept.”'], '“Jesus cried.”'],
    [['How can I grow?'], 'I need to grow.'], [['Give thanks.'], 'Give thanks. Pray more.'],
    [['I can wait. I will call him.'], 'I will call him.'],
    [['my note'], ''], [['my note'], 'My note.\nPray today.'], [['i pray'], 'Here is your note: I pray.'],
  ] as [string[], string][]) expect(() => checkedParts(original, response)).toThrow();
  expect(checkedParts(['i dont know'], 'I don’t know.')).toEqual(['I don’t know.']);
});

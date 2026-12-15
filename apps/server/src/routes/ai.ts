import { chatgptAuth, planAccess, planUser, rejectPlanAccess } from '../ai/chatgpt-auth';
import { planChat, planError, planModels } from '../ai/chatgpt';
import { openRouterRoutes } from '../ai/openrouter';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { formatPassage, newId, parseRef } from '@sb/shared';
import { requireAdmin, requireUser } from '../auth';
import { all, one, run } from '../db';
import { library } from '../library';
import { runChat } from '../ai/gateway';
import { checkReferences } from '../ai/tools';
import {
  aiStatusFor, createProvider, listModels, pickProvider, publicProvider, recordUsage, resolve, usageToday, type ProviderRow,
} from '../ai/providers';
import { HttpError, audit, forbidden, getSettings, notFound, now, parse, saveSettings } from '../util';

export async function aiRoutes(app: FastifyInstance) {
  app.get('/api/v1/ai/status', async (req) => aiStatusFor(requireUser(req)));

  app.get('/api/v1/ai/providers', async (req) => {
    const u = requireUser(req);
    const own = all<ProviderRow>("SELECT * FROM ai_providers WHERE scope = 'user' AND user_id = ?", u.id).map(publicProvider);
    const server = u.role === 'admin' ? all<ProviderRow>("SELECT * FROM ai_providers WHERE scope = 'server'").map(publicProvider) : [];
    return { own, server, settings: u.role === 'admin' ? getSettings().ai : { mode: getSettings().ai.mode } };
  });

  app.post('/api/v1/ai/providers', async (req) => {
    const u = requireUser(req);
    const body = parse(
      z.object({
        scope: z.enum(['user', 'server']).default('user'),
        kind: z.string(),
        apiKey: z.string().max(500).optional(),
        baseUrl: z.string().max(300).optional(),
        model: z.string().max(200).optional(),
        label: z.string().max(60).optional(),
      }),
      req.body,
    );
    if (body.scope === 'server') requireAdmin(req);
    else if (getSettings().ai.mode === 'off') throw new HttpError(400, 'ai_off', 'The admin has switched AI help off on this server.');
    const row = await createProvider({ ...body, userId: u.id, test: true });
    if (body.scope === 'server') {
      const s = getSettings().ai;
      saveSettings({ ai: { ...s, sharedProviderId: row.id, mode: s.mode === 'off' ? 'shared' : s.mode, defaultModel: row.default_model } });
      audit(req, 'ai.server_provider_added', { kind: row.kind });
    }
    return { provider: publicProvider(row) };
  });

  app.patch('/api/v1/ai/providers/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ model: z.string().max(200) }), req.body);
    const p = one<ProviderRow>('SELECT * FROM ai_providers WHERE id = ?', id);
    if (!p) throw notFound('That AI connection');
    if (p.scope === 'user' && p.user_id !== u.id) throw forbidden();
    if (p.scope === 'server') requireAdmin(req);
    run('UPDATE ai_providers SET default_model = ? WHERE id = ?', body.model, id);
    return { ok: true };
  });

  app.delete('/api/v1/ai/providers/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const p = one<ProviderRow>('SELECT * FROM ai_providers WHERE id = ?', id);
    if (!p) throw notFound('That AI connection');
    if (p.scope === 'user' && p.user_id !== u.id) throw forbidden();
    if (p.scope === 'server') {
      requireAdmin(req);
      const s = getSettings().ai;
      if (s.sharedProviderId === id) saveSettings({ ai: { ...s, sharedProviderId: null } });
      audit(req, 'ai.server_provider_removed', { kind: p.kind });
    }
    run('DELETE FROM ai_providers WHERE id = ?', id);
    return { ok: true };
  });

  app.get('/api/v1/ai/models', async (req) => {
    const u = requireUser(req);
    const { provider } = req.query as { provider?: string };
    const row = provider ? one<ProviderRow>('SELECT * FROM ai_providers WHERE id = ?', provider) : undefined;
    let p;
    if (row && ((row.scope === 'user' && row.user_id === u.id) || (row.scope === 'server' && u.role === 'admin'))) p = resolve(row, row.scope === 'server');
    else p = pickProvider(u, provider);
    try {
      return { models: await listModels(p) };
    } catch (e) {
      throw new HttpError(502, 'provider_error', `The AI service did not answer: ${(e as Error).message}`);
    }
  });

  chatgptAuth(app);
  app.get('/api/v1/ai/chatgpt/models', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async req => {
    const u = planUser(req);
    const { account } = parse(z.object({ account: z.string().min(1).max(80) }), req.query);
    const access = await planAccess(u.id, account);
    try {
      return await planModels(access);
    } catch (error) {
      if (error instanceof HttpError && error.code === 'chatgpt_reconnect') rejectPlanAccess(u.id, account, access);
      throw error;
    }
  });

  // ---------------------------------------------------------------- chat

  app.get('/api/v1/ai/chats', async (req) => {
    const u = requireUser(req);
    const { account } = parse(z.object({ account: z.string().min(1).max(80).optional() }), req.query);
    return { chats: all('SELECT id, title, context, created_at AS createdAt, updated_at AS updatedAt FROM ai_chats WHERE user_id = ? AND chatgpt_id IS ? ORDER BY updated_at DESC LIMIT 100', u.id, account ?? null) };
  });

  app.get('/api/v1/ai/chats/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const chat = one('SELECT id, title, context, chatgpt_id AS account FROM ai_chats WHERE id = ? AND user_id = ?', id, u.id);
    if (!chat) throw notFound('That conversation');
    const messages = all<{ id: string; role: string; content: string; meta: string | null }>('SELECT id, role, content, meta FROM ai_messages WHERE chat_id = ? ORDER BY created_at, rowid', id);
    return { chat, messages: messages.map((m) => ({ ...m, meta: m.meta ? JSON.parse(m.meta) : null })) };
  });

  app.delete('/api/v1/ai/chats/:id', async (req) => {
    const u = requireUser(req);
    run('DELETE FROM ai_chats WHERE id = ? AND user_id = ?', (req.params as { id: string }).id, u.id);
    return { ok: true };
  });

  app.post('/api/v1/ai/chat', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = requireUser(req);
    const body = parse(
      z.object({
        chatId: z.string().optional(),
        providerId: z.string().optional(),
        chatgptAccount: z.string().trim().min(1).max(80).optional(),
        model: z.string().max(200).optional(),
        message: z.string().trim().min(1).max(8000),
        mode: z.enum(['chat', 'explain', 'word', 'notes', 'builder', 'practice']).default('chat'),
        context: z
          .object({
            ref: z.string().max(80).optional(),
            word: z.object({ text: z.string().max(80), strongs: z.string().max(10).optional() }).optional(),
            answerId: z.string().max(80).optional(),
            includeNotes: z.boolean().optional(),
          })
          .default({}),
      }),
      req.body,
    );
    const account = body.chatgptAccount;
    if (account && (body.providerId || body.context.includeNotes || body.mode === 'notes')) {
      throw new HttpError(400, 'chatgpt_input', 'Use one personal connection without private notes.');
    }
    const provider = account ? null : pickProvider(u, body.providerId);
    const access = account ? await planAccess(planUser(req).id, account) : null;
    const s = getSettings().ai;
    if (provider?.shared && u.role !== 'admin' && usageToday(u.id) >= s.dailyLimit) {
      throw new HttpError(429, 'ai_limit', `You have used today's ${s.dailyLimit} AI questions on the shared key. It resets tomorrow, or you can add your own key in Settings.`);
    }
    const model = body.model || (provider ? provider.row.default_model || s.defaultModel : undefined);
    if (!model) throw new HttpError(400, 'no_model', 'Choose a model for this AI connection in Settings.');

    // Context: the passage on screen, the tapped word, or the answer being practised.
    const ctxLines: string[] = [];
    if (body.context.ref) {
      const p = parseRef(body.context.ref);
      if (p) {
        const pt = library.passageText(formatPassage(p), 40);
        if (pt) ctxLines.push(`The person is reading ${pt.ref}:\n${pt.text}`);
      }
    }
    if (body.context.word) ctxLines.push(`They tapped the word "${body.context.word.text}"${body.context.word.strongs ? ` (Strong's ${body.context.word.strongs})` : ''}.`);
    if (body.context.answerId) {
      const a = library.content().answers.find((x) => x.id === body.context.answerId);
      if (a) ctxLines.push(`The question being practised: "${a.question}" (answer id ${a.id}).`);
    }

    // Conversation history
    let chatId = body.chatId;
    if (chatId && !one('SELECT 1 FROM ai_chats WHERE id=? AND user_id=? AND chatgpt_id IS ?', chatId, u.id, account ?? null)) {
      throw notFound('That conversation');
    }
    if (!chatId) {
      chatId = newId();
      run('INSERT INTO ai_chats(id, user_id, title, context, created_at, updated_at, chatgpt_id) VALUES(?, ?, ?, ?, ?, ?, ?)', chatId, u.id, body.message.slice(0, 80), JSON.stringify(body.context), now(), now(), account ?? null);
    }
    const prior = all<{ role: 'user' | 'assistant'; content: string }>('SELECT role, content FROM ai_messages WHERE chat_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 20', chatId).reverse();
    run('INSERT INTO ai_messages(id, chat_id, role, content, created_at) VALUES(?, ?, ?, ?, ?)', newId(), chatId, 'user', body.message, now());

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    const cancel = new AbortController();
    if (account) res.on('close', () => cancel.abort());
    send('start', { chatId, model, provider: provider?.row.label ?? 'ChatGPT' });
    try {
      const history = [...prior, { role: 'user' as const, content: body.message }];
      const context = ctxLines.join('\n\n');
      const handlers = { text: (d: string) => send('text', { d }), status: (message: string) => send('status', { message }) };
      const result = access ? await planChat(access, model, history, context, handlers, cancel.signal) : await runChat({
        provider: provider!,
        model, history, context,
        mode: body.mode,
        ctx: { userId: u.id, allowNotes: !!body.context.includeNotes || body.mode === 'notes' },
        handlers,
      });
      let text = result.text.trim();
      if (result.stop === 'refused' && !text) {
        text = 'The AI service declined to answer this one. Try asking in a different way, or look the passage up in the reader and its study panel.';
        send('text', { d: text });
      }
      if (result.stop === 'cut_off') send('status', { message: 'The reply was cut short because it reached its length limit.' });
      const refs = checkReferences(text);
      send('refs', { refs });
      const messageId = newId();
      run('INSERT INTO ai_messages(id, chat_id, role, content, meta, created_at) VALUES(?, ?, ?, ?, ?, ?)', messageId, chatId, 'assistant', text, JSON.stringify({ refs, model, stop: result.stop, tools: result.toolsUsed }), now());
      run('UPDATE ai_chats SET updated_at = ? WHERE id = ?', now(), chatId);
      if (provider) recordUsage(u.id, provider.shared, result.tokensIn, result.tokensOut);
      send('done', { chatId, messageId, stop: result.stop });
    } catch (e) {
      if (account) {
        const error = e instanceof HttpError ? e : planError();
        if (access && error.code === 'chatgpt_reconnect') rejectPlanAccess(u.id, account, access);
        if (!cancel.signal.aborted) send('error', { code: error.code, message: error.message });
        return;
      }
      const err = e as { status?: number; message?: string };
      req.log.warn({ err: err.message }, 'ai request failed');
      const msg =
        err.status === 401 ? 'The AI service did not accept the key. Check it in Settings.'
        : err.status === 429 ? 'The AI service is busy or the account is out of credit. Try again in a minute.'
        : err.status === 404 ? `The model "${model}" was not found. Choose another in Settings.`
        : `The AI service did not answer (${err.message ?? 'unknown error'}).`;
      send('error', { message: msg });
    } finally {
      res.end();
    }
  });

  openRouterRoutes(app);
}

import { chatgptAuth, planAccess, planUser, rejectPlanAccess } from '../ai/chatgpt-auth';
import { planChat, planError, planModels } from '../ai/chatgpt';
import { openRouterRoutes } from '../ai/openrouter';
import { editNote, noteEditSchema } from '../ai/note-edit';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { newId } from '@sb/shared';
import { requireAdmin, requireUser } from '../auth';
import { all, one, run } from '../db';
import { retrieve } from '../ai/retrieval';
import { appInstructions, answerStudy, studySchema } from '../ai/study';
import { renderAppLinks } from '../ai/library-aids';
import { MODE_HINTS, runChat } from '../ai/gateway';
import { checkReferences } from '../ai/tools';
import {
  aiStatusFor, checkSharedLimit, createProvider, listModels, pickProvider, publicProvider, recordUsage, resolve, type ProviderRow,
} from '../ai/providers';
import { HttpError, audit, forbidden, getSettings, notFound, now, parse, saveSettings } from '../util';

// Replies being written now. Closing the chat, the app or the phone does not stop one: it is finished and
// saved, and the chat shows it when it is opened again. Only Stop ends a reply early.
const running = new Map<string, AbortController>();
const REPLY_LIMIT = 10 * 60_000;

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
    const { account, provider } = parse(z.object({
      account: z.string().min(1).max(80).optional(), provider: z.string().min(1).max(80).optional(),
    }), req.query);
    // With a provider: its own chats, and older ones whose connection is unknown or was removed.
    return { chats: all(
      `SELECT id, title, context, provider_id AS provider, created_at AS createdAt, updated_at AS updatedAt FROM ai_chats
       WHERE user_id = ? AND chatgpt_id IS ? AND (? IS NULL OR provider_id = ? OR provider_id IS NULL OR provider_id NOT IN (SELECT id FROM ai_providers))
       ORDER BY updated_at DESC LIMIT 100`, u.id, account ?? null, provider ?? null, provider ?? null) };
  });

  app.get('/api/v1/ai/chats/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const chat = one('SELECT id, title, context, chatgpt_id AS account, provider_id AS provider FROM ai_chats WHERE id = ? AND user_id = ?', id, u.id);
    if (!chat) throw notFound('That conversation');
    const messages = all<{ id: string; role: string; content: string; meta: string | null }>('SELECT id, role, content, meta FROM ai_messages WHERE chat_id = ? ORDER BY created_at, rowid', id);
    return { chat, running: running.has(id), messages: messages.map((m) => ({ ...m, meta: m.meta ? JSON.parse(m.meta) : null })) };
  });

  app.delete('/api/v1/ai/chats/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    if (run('DELETE FROM ai_chats WHERE id = ? AND user_id = ?', id, u.id).changes) running.get(id)?.abort();
    return { ok: true };
  });

  app.post('/api/v1/ai/chats/:id/stop', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    if (!one('SELECT 1 FROM ai_chats WHERE id = ? AND user_id = ?', id, u.id)) throw notFound('That conversation');
    running.get(id)?.abort();
    return { ok: true };
  });

  // Writing help is a one-off edit. It never creates a chat or loads study material.
  app.post('/api/v1/ai/note-edit', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const user = requireUser(req);
    const body = parse(noteEditSchema, req.body);
    if (body.chatgptAccount) planUser(req);
    reply.header('Cache-Control', 'no-store');
    const cancel = new AbortController();
    const abort = () => cancel.abort();
    reply.raw.once('close', abort);
    try {
      return await editNote(user, body, AbortSignal.any([cancel.signal, AbortSignal.timeout(90_000)]));
    } finally {
      reply.raw.off('close', abort);
    }
  });

  app.post('/api/v1/ai/chat', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = requireUser(req);
    const body = parse(
      z.object({
        chatId: z.string().optional(),
        study: studySchema.optional(),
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
            page: z.string().max(300).optional(),
          })
          .default({}),
      }),
      req.body,
    );
    const account = body.chatgptAccount;
    if (account && body.providerId) {
      throw new HttpError(400, 'chatgpt_input', 'Use one connection for each question.');
    }
    const provider = account ? null : pickProvider(u, body.providerId);
    const access = account ? await planAccess(planUser(req).id, account) : null;
    const s = getSettings().ai;
    if (provider) checkSharedLimit(u, provider);
    const model = body.model || (provider ? provider.row.default_model || s.defaultModel : undefined);
    if (!model) throw new HttpError(400, 'no_model', 'Choose a model for this AI connection in Settings.');

    const { attachments, ...settings } = body.study ?? studySchema.parse({});
    const ctx = { userId: u.id, allowNotes: !!body.context.includeNotes || body.mode === 'notes', user: u };
    // Only the user's explicit selections reach the prompt. Never persist the
    // uploaded excerpt, a local correction or a hidden review draft as context.
    // Conversation history
    const { ref, word, answerId } = body.context;
    const savedFocus = JSON.stringify({ ref, word, answerId });
    let chatId = body.chatId;
    if (chatId) {
      const chat = one<{ provider_id: string | null }>('SELECT provider_id FROM ai_chats WHERE id = ? AND user_id = ? AND chatgpt_id IS ?', chatId, u.id, account ?? null);
      if (!chat) throw notFound('That conversation');
      if (running.has(chatId)) throw new HttpError(409, 'ai_busy', 'The last reply in this chat is still being written.');
      if (provider && chat.provider_id !== provider.row.id) {
        // One service never receives the chat held with another that is still connected.
        if (chat.provider_id && one('SELECT 1 FROM ai_providers WHERE id = ?', chat.provider_id)) throw notFound('That conversation');
        run('UPDATE ai_chats SET provider_id = ? WHERE id = ?', provider.row.id, chatId);
      }
      // Asking again after a failed or stopped reply replaces the unanswered question.
      const last = one<{ id: string; role: string; content: string }>('SELECT id, role, content FROM ai_messages WHERE chat_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', chatId);
      if (last?.role === 'user' && last.content === body.message) run('DELETE FROM ai_messages WHERE id = ?', last.id);
    } else {
      chatId = newId();
      run('INSERT INTO ai_chats(id, user_id, title, context, created_at, updated_at, chatgpt_id, provider_id) VALUES(?, ?, ?, ?, ?, ?, ?, ?)',
        chatId, u.id, body.message.slice(0, 80), savedFocus, now(), now(), account ?? null, provider?.row.id ?? null);
    }
    const prior = all<{ role: 'user' | 'assistant'; content: string }>('SELECT role, content FROM ai_messages WHERE chat_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 20', chatId).reverse();
    const questionId = newId();
    run('INSERT INTO ai_messages(id, chat_id, role, content, created_at) VALUES(?, ?, ?, ?, ?)', questionId, chatId, 'user', body.message, now());
    // A later turn may change or remove a passage. Never save page paths or sharing preferences here.
    run('UPDATE ai_chats SET updated_at = ?, context = ? WHERE id = ?', now(), savedFocus, chatId);
    const cancel = new AbortController();
    running.set(chatId, cancel);
    const limit = setTimeout(() => cancel.abort(), REPLY_LIMIT);

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    res.on('error', () => undefined);
    const send = (event: string, data: unknown) => {
      if (!res.destroyed && !res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    // Kept with the question, so a reader who left still learns why there is no reply.
    const fail = (message: string, code?: string) => {
      run('UPDATE ai_messages SET meta = ? WHERE id = ?', JSON.stringify({ error: message }), questionId);
      send('error', { code, message });
    };
    send('start', { chatId, model, provider: provider?.row.label ?? 'ChatGPT' });
    try {
      const history = [...prior, { role: 'user' as const, content: body.message }];
      const status = (message: string) => send('status', { message });
      const handlers = { text: () => {}, status };
      const lastQuestion = prior.findLast(m => m.role === 'user')?.content;
      const { context, report } = await retrieve(body.message, body.context, settings, ctx, attachments, lastQuestion);
      cancel.signal.throwIfAborted();
      const guide = appInstructions(ctx.allowNotes);
      const result = await answerStudy(context, report, (instructions, evidence, review) =>
        access ? planChat(access, model, history, evidence + '\n\nQuestion:', handlers, cancel.signal,
          [instructions, guide, MODE_HINTS[body.mode]].filter(Boolean).join('\n')) :
          runChat({ provider: provider!, model, history, context: evidence, mode: body.mode,
            ctx, handlers, instructions: instructions + '\n' + guide, review, signal: cancel.signal }),
        status, cancel.signal);
      const text = renderAppLinks(result.text, u).trim() || (result.stop === 'refused'
        ? 'The AI service declined to answer this one. Try asking in a different way, or look the passage up in the reader and its study panel.'
        : 'The AI service did not return an answer. Try a shorter question.');
      send('text', { d: text });
      send('study', { report });
      const refs = checkReferences(text);
      send('refs', { refs });
      const messageId = newId();
      run('INSERT INTO ai_messages(id, chat_id, role, content, meta, created_at) VALUES(?, ?, ?, ?, ?, ?)', messageId, chatId, 'assistant', text, JSON.stringify({ refs, report, model, stop: result.stop, tools: result.toolsUsed }), now());
      run('UPDATE ai_chats SET updated_at = ? WHERE id = ?', now(), chatId);
      if (provider) recordUsage(u.id, provider.shared, result.tokensIn, result.tokensOut);
      send('done', { chatId, messageId, stop: result.stop });
    } catch (e) {
      if (cancel.signal.aborted) return fail('This reply was stopped.', 'ai_stopped');
      if (account) {
        const error = e instanceof HttpError ? e : planError();
        if (access && error.code === 'chatgpt_reconnect') rejectPlanAccess(u.id, account, access);
        return fail(error.message, error.code);
      }
      const err = e as { status?: number; message?: string };
      req.log.warn({ err: err.message }, 'ai request failed');
      const msg =
        err.status === 401 ? 'The AI service did not accept the key. Check it in Settings.'
        : err.status === 429 ? 'The AI service is busy or the account is out of credit. Try again in a minute.'
        : err.status === 404 ? `The model "${model}" was not found. Choose another in Settings.`
        : `The AI service did not answer (${err.message ?? 'unknown error'}).`;
      fail(msg);
    } finally {
      clearTimeout(limit);
      running.delete(chatId);
      res.end();
    }
  });

  openRouterRoutes(app);
}

// Stored AI provider connections. Keys are encrypted at rest and never sent back to a browser.
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { AI_PROVIDER_KINDS, newId, type AiProviderKind } from '@sb/shared';
import type { SessionUser } from '../auth';
import { all, one, run } from '../db';
import { HttpError, bad, decrypt, encrypt, getSettings, now } from '../util';

export interface ProviderRow {
  id: string;
  scope: 'server' | 'user';
  user_id: string | null;
  kind: AiProviderKind;
  label: string;
  base_url: string | null;
  key_enc: string | null;
  key_last4: string | null;
  default_model: string | null;
  created_at: number;
}

export interface ResolvedProvider {
  row: ProviderRow;
  api: 'anthropic' | 'openai';
  baseUrl: string;
  apiKey: string;
  shared: boolean;
}

export const DEFAULT_MODELS: Partial<Record<AiProviderKind, string>> = {
  anthropic: 'claude-opus-5-5',
};

export function publicProvider(p: ProviderRow) {
  return {
    id: p.id,
    scope: p.scope,
    kind: p.kind,
    label: p.label,
    baseUrl: p.base_url,
    keyLast4: p.key_last4,
    defaultModel: p.default_model,
    createdAt: p.created_at,
  };
}

function kindInfo(kind: string) {
  const info = (AI_PROVIDER_KINDS as Record<string, (typeof AI_PROVIDER_KINDS)[AiProviderKind]>)[kind];
  if (!info) throw bad('That AI service is not one this app knows.');
  return info;
}

export function resolve(row: ProviderRow, shared: boolean): ResolvedProvider {
  const info = kindInfo(row.kind);
  return {
    row,
    api: info.api as 'anthropic' | 'openai',
    baseUrl: row.base_url || info.baseUrl,
    apiKey: row.key_enc ? decrypt(row.key_enc) : '',
    shared,
  };
}

/** Fetch the live model list from a provider. Nothing is hard-coded, so the list cannot go stale. */
export async function listModels(p: ResolvedProvider): Promise<{ id: string; name: string }[]> {
  if (p.api === 'anthropic') {
    const client = new Anthropic({ apiKey: p.apiKey, baseURL: p.baseUrl, timeout: 20_000, maxRetries: 1 });
    const out: { id: string; name: string }[] = [];
    for await (const m of client.models.list({ limit: 100 })) out.push({ id: m.id, name: m.display_name ?? m.id });
    return out;
  }
  const client = new OpenAI({ apiKey: p.apiKey || 'not-needed', baseURL: p.baseUrl, timeout: 20_000, maxRetries: 1 });
  const page = await client.models.list();
  const out: { id: string; name: string }[] = [];
  for await (const m of page) out.push({ id: m.id, name: (m as { name?: string }).name ?? m.id });
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export async function createProvider(input: {
  scope: 'server' | 'user';
  userId: string | null;
  kind: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  label?: string;
  test?: boolean;
}) {
  const info = kindInfo(input.kind);
  const apiKey = (input.apiKey ?? '').trim();
  if (info.needsKey && !apiKey) throw bad(`${info.label} needs an API key.`);
  let baseUrl = (input.baseUrl ?? '').trim().replace(/\/+$/, '') || null;
  if (input.kind === 'openrouter' && baseUrl) throw bad('OpenRouter uses its own API address.');
  if (input.kind === 'custom' && !baseUrl) throw bad('Enter the address of the service.');
  if (baseUrl && !/^https?:\/\//.test(baseUrl)) baseUrl = `http://${baseUrl}`;
  if (baseUrl && (input.kind === 'ollama' || input.kind === 'lmstudio') && !/\/v1$/.test(baseUrl)) baseUrl += '/v1';
  const row: ProviderRow = {
    id: newId(),
    scope: input.scope,
    user_id: input.scope === 'user' ? input.userId : null,
    kind: input.kind as AiProviderKind,
    label: input.label?.trim() || info.label,
    base_url: baseUrl,
    key_enc: apiKey ? encrypt(apiKey) : null,
    key_last4: apiKey ? apiKey.slice(-4) : null,
    default_model: input.model?.trim() || DEFAULT_MODELS[input.kind as AiProviderKind] || null,
    created_at: now(),
  };
  if (input.test) {
    try {
      if (input.kind === 'openrouter') {
        // The model directory is public. Check the key before trusting that list.
        const auth = await fetch('https://openrouter.ai/api/v1/key', {
          headers: { authorization: `Bearer ${apiKey}` }, redirect: 'error', signal: AbortSignal.timeout(12000),
        });
        if (!auth.ok) throw new Error([401, 403].includes(auth.status) ? 'key' : 'network');
      }
      const models = await listModels(resolve(row, false));
      if (!row.default_model && models.length) {
        const pick = models.find((m) => /claude-opus-5/.test(m.id)) ?? models.find((m) => /claude/.test(m.id)) ?? models[0];
        row.default_model = pick.id;
      }
    } catch (e) {
      if (input.kind === 'openrouter') throw new HttpError(400, 'provider_test_failed', (e as Error).message === 'key'
        ? 'OpenRouter did not accept the key. Check that it is active in OpenRouter settings.'
        : 'Could not verify the key or load models. Check the server connection to openrouter.ai and try again.');
      throw new HttpError(400, 'provider_test_failed', `Could not reach ${info.label}: ${(e as Error).message}`);
    }
  }
  run(
    'INSERT INTO ai_providers(id, scope, user_id, kind, label, base_url, key_enc, key_last4, default_model, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    row.id, row.scope, row.user_id, row.kind, row.label, row.base_url, row.key_enc, row.key_last4, row.default_model, row.created_at,
  );
  return row;
}

export function providersFor(u: SessionUser): { row: ProviderRow; shared: boolean }[] {
  const s = getSettings().ai;
  if (s.mode === 'off') return [];
  const own = all<ProviderRow>("SELECT * FROM ai_providers WHERE scope = 'user' AND user_id = ? ORDER BY created_at", u.id).map((row) => ({ row, shared: false }));
  const out = [...own];
  if (s.mode === 'shared' && s.sharedProviderId) {
    const shared = one<ProviderRow>("SELECT * FROM ai_providers WHERE id = ? AND scope = 'server'", s.sharedProviderId);
    if (shared) out.unshift({ row: shared, shared: true });
  }
  return out;
}

export function usageToday(userId: string): number {
  const day = new Date().toISOString().slice(0, 10);
  return one<{ requests: number }>('SELECT requests FROM ai_usage WHERE user_id = ? AND day = ? AND shared = 1', userId, day)?.requests ?? 0;
}

export function aiStatusFor(u: SessionUser) {
  const s = getSettings().ai;
  const providers = providersFor(u);
  return {
    mode: s.mode,
    enabled: s.mode !== 'off' && providers.length > 0,
    canAddOwn: s.mode !== 'off',
    providers: providers.map(({ row, shared }) => ({ ...publicProvider(row), shared })),
    dailyLimit: s.dailyLimit,
    usedToday: usageToday(u.id),
  };
}

export function pickProvider(u: SessionUser, providerId?: string): ResolvedProvider {
  const list = providersFor(u);
  if (!list.length) throw new HttpError(400, 'ai_off', 'AI help is not connected on this server.');
  const chosen = providerId ? list.find((p) => p.row.id === providerId) : list[0];
  if (!chosen) throw new HttpError(404, 'not_found', 'That AI connection was not found.');
  return resolve(chosen.row, chosen.shared);
}

export function checkSharedLimit(u: SessionUser, provider: ResolvedProvider) {
  const { dailyLimit } = getSettings().ai;
  if (provider.shared && u.role !== 'admin' && usageToday(u.id) >= dailyLimit) {
    throw new HttpError(429, 'ai_limit', `You have used today's ${dailyLimit} AI questions on the shared key. It resets tomorrow, or you can add your own key in Settings.`);
  }
}

export function recordUsage(userId: string, shared: boolean, tokensIn: number, tokensOut: number) {
  const day = new Date().toISOString().slice(0, 10);
  run(
    `INSERT INTO ai_usage(user_id, day, requests, tokens_in, tokens_out, shared) VALUES(?, ?, 1, ?, ?, ?)
     ON CONFLICT(user_id, day) DO UPDATE SET requests = requests + 1, tokens_in = tokens_in + excluded.tokens_in, tokens_out = tokens_out + excluded.tokens_out, shared = MAX(shared, excluded.shared)`,
    userId, day, tokensIn, tokensOut, shared ? 1 : 0,
  );
}

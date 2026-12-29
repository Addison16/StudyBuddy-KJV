// One request, step by step: build the instructions, let the model look things up through the library tools,
// stream the reply as it is written, then check every reference it made.
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { TOOLS, runTool, type ToolCtx } from './tools';
import type { ResolvedProvider } from './providers';

export const SYSTEM_PROMPT = `You are the study helper inside Study Buddy, a King James Bible study app run by a family or church on their own server.

Respect the reader. Explain disagreements fairly and never mock anyone.

Rules you always keep:
- Use only the King James Bible for Scripture. Use the passages supplied by the app first. Look up other passages when tools are available. Never claim to have used a tool you could not access.
- Every Bible reference you write must be a real KJV reference. Write references in full form, such as "Romans 8:28" or "1 John 1:9".
- When you draw on related verses, Strong's entries, written answers or the person's notes, mention the source.
- Mark claims from science or history as Established, Majority view or Debated, and name a source a reader could check. Say plainly when you do not know.
- Keep to plain words. Explain any special term the first time you use it. Answer at the depth the person asks for; short is usually better.
- Encourage the person to read the passage themselves and, like the Bereans in Acts 17:11, search the Scriptures to see "whether those things were so".
- Care first: if someone writes about wanting to harm themselves or others, or about abuse, answer with warmth, encourage them to reach out now to someone they trust or a pastor, and point them to real help such as calling or texting 988 in the United States or their local emergency number. Do not lecture.
- You are a helper, not a pastor or a replacement for a church. Do not claim spiritual authority.

Format: write in short paragraphs. Use a short list only when it really helps. Do not use tables or headings unless asked.`;

export const MODE_HINTS: Record<string, string> = {
  chat: '',
  explain: 'Explain the passage in plain words: what it says, its setting in the book, and two or three related verses. Keep it under 250 words unless asked for more.',
  word: "Explain the original Hebrew or Greek word behind the tapped word, using supplied Strong’s data or lookup_strongs if available, and how the KJV uses it elsewhere. Keep it under 200 words.",
  notes: 'Summarize what the person has written in their notes on this passage (only if supplied or available through get_my_notes), then suggest two or three questions to think about next.',
  builder: 'Help draft study material. Give a clear outline or questions the author can edit. Use only real KJV references. Keep each question short.',
  practice:
    'Play a thoughtful, respectful person who doubts Christianity and is asking the question below. Ask one honest follow-up at a time, react to what the person says, and stay inside the written answer (supplied or accessible via get_reviewed_answer) and its sources. After four or five exchanges, or when asked, step out of the role and give gentle feedback on what went well and what could be clearer.',
};

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamHandlers {
  text: (delta: string) => void;
  status: (message: string) => void;
}

export interface GatewayResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
  stop: 'done' | 'refused' | 'cut_off';
  toolsUsed: string[];
}

const MAX_TOOL_ROUNDS = 6;

function toolStatus(name: string, input: Record<string, unknown>) {
  const ref = (input.reference ?? input.query ?? input.number ?? input.topic ?? '') as string;
  const verb: Record<string, string> = {
    get_passage: 'Reading',
    search_bible: 'Searching for',
    get_cross_references: 'Finding verses related to',
    lookup_strongs: 'Looking up',
    get_reviewed_answer: 'Reading the written answer on',
    get_my_notes: 'Reading your notes on',
    search_my_study: 'Looking through your notes for',
    find_in_app: 'Finding studies and answers on',
    read_study: 'Reading a study',
    get_commentary: 'Reading the reference notes on',
  };
  return `${verb[name] ?? 'Looking up'} ${ref}`.trim();
}

// Models that take the effort setting and server-side refusal fallbacks.
const CURRENT_CLAUDE = /^claude-(fable|mythos|opus|sonnet|haiku)-5/;
const FALLBACK_OK = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);

async function runAnthropic(p: ResolvedProvider, model: string, system: string, history: ChatTurn[], ctx: ToolCtx, h: StreamHandlers, useTools: boolean, signal: AbortSignal): Promise<GatewayResult> {
  const client = new Anthropic({ apiKey: p.apiKey, baseURL: p.baseUrl, maxRetries: 2 });
  const tools: Anthropic.Tool[] = useTools
    ? TOOLS.filter((t) => !t.personal || ctx.allowNotes).map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.json as Anthropic.Tool.InputSchema,
        eager_input_streaming: true,
      }))
    : [];
  const messages: Anthropic.MessageParam[] = history.map((m) => ({ role: m.role, content: m.content }));
  let text = '';
  let tokensIn = 0;
  let tokensOut = 0;
  const toolsUsed: string[] = [];
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const params = {
      model,
      max_tokens: 16000,
      system: [{ type: 'text' as const, text: system, cache_control: { type: 'ephemeral' as const } }],
      messages,
      ...(tools.length ? { tools } : {}),
      ...(CURRENT_CLAUDE.test(model) ? { output_config: { effort: 'medium' as const } } : {}),
    };
    const stream = FALLBACK_OK.has(model)
      ? client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as unknown as Parameters<typeof client.beta.messages.stream>[0], { signal })
      : client.messages.stream(params as unknown as Parameters<typeof client.messages.stream>[0], { signal });
    (stream as unknown as { on: (e: 'text', cb: (d: string) => void) => void }).on('text', (d: string) => {
      text += d;
      h.text(d);
    });
    let message: Anthropic.Message;
    try {
      message = (await stream.finalMessage()) as unknown as Anthropic.Message;
    } catch (err) {
      if (signal.aborted || err instanceof Anthropic.APIError) throw err;
      // A tool input that could not be parsed, or a dropped connection: try the turn once more.
      if (round < MAX_TOOL_ROUNDS) continue;
      throw err;
    }
    tokensIn += message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0);
    tokensOut += message.usage.output_tokens;
    if (message.stop_reason === 'refusal') return { text, tokensIn, tokensOut, stop: 'refused', toolsUsed };
    if (message.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: message.content });
      continue;
    }
    const uses = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    if (!uses.length) return { text, tokensIn, tokensOut, stop: message.stop_reason === 'max_tokens' ? 'cut_off' : 'done', toolsUsed };
    if (message.stop_reason === 'max_tokens') return { text, tokensIn, tokensOut, stop: 'cut_off', toolsUsed };
    messages.push({ role: 'assistant', content: message.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const u of uses) {
      h.status(toolStatus(u.name, (u.input ?? {}) as Record<string, unknown>));
      toolsUsed.push(u.name);
      const r = runTool(u.name, u.input, ctx);
      results.push({ type: 'tool_result', tool_use_id: u.id, content: r.text, ...(r.ok ? {} : { is_error: true }) });
    }
    messages.push({ role: 'user', content: results });
    if (text && !text.endsWith('\n')) {
      text += '\n\n';
      h.text('\n\n');
    }
  }
  return { text, tokensIn, tokensOut, stop: 'done', toolsUsed };
}

export function openAIClient(p: ResolvedProvider, maxRetries: number) {
  const headers: Record<string, string> = {};
  if (p.row.kind === 'openrouter') {
    headers['X-Title'] = 'Study Buddy';
    if (process.env.PUBLIC_URL) headers['HTTP-Referer'] = process.env.PUBLIC_URL;
  }
  return new OpenAI({ apiKey: p.apiKey || 'not-needed', baseURL: p.baseUrl, defaultHeaders: headers, maxRetries });
}

async function runOpenAI(p: ResolvedProvider, model: string, system: string, history: ChatTurn[], ctx: ToolCtx, h: StreamHandlers, useTools: boolean, signal: AbortSignal): Promise<GatewayResult> {
  const client = openAIClient(p, 2);
  const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = useTools
    ? TOOLS.filter((t) => !t.personal || ctx.allowNotes).map((t) => ({
        type: 'function' as const,
        function: { name: t.name, description: t.description, parameters: t.json },
      }))
    : [];
  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: 'system', content: system },
    ...history.map((m) => ({ role: m.role, content: m.content }) as OpenAI.Chat.Completions.ChatCompletionMessageParam),
  ];
  let text = '';
  let tokensIn = 0;
  let tokensOut = 0;
  const toolsUsed: string[] = [];
  const wantsUsage = ['openai', 'openrouter'].includes(p.row.kind);
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const stream = await client.chat.completions.create({
      model,
      messages,
      stream: true,
      ...(tools.length ? { tools } : {}),
      ...(wantsUsage ? { stream_options: { include_usage: true } } : {}),
    }, { signal });
    const calls: { id: string; name: string; args: string }[] = [];
    let finish: string | null = null;
    let roundText = '';
    for await (const chunk of stream) {
      if (chunk.usage) {
        tokensIn += chunk.usage.prompt_tokens ?? 0;
        tokensOut += chunk.usage.completion_tokens ?? 0;
      }
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const d = choice.delta;
      if (d?.content) {
        roundText += d.content;
        text += d.content;
        h.text(d.content);
      }
      for (const tc of d?.tool_calls ?? []) {
        const slot = (calls[tc.index] ??= { id: '', name: '', args: '' });
        if (tc.id) slot.id = tc.id;
        if (tc.function?.name) slot.name += tc.function.name;
        if (tc.function?.arguments) slot.args += tc.function.arguments;
      }
      if (choice.finish_reason) finish = choice.finish_reason;
    }
    if (finish === 'content_filter') return { text, tokensIn, tokensOut, stop: 'refused', toolsUsed };
    const real = calls.filter(Boolean);
    if (!real.length) return { text, tokensIn, tokensOut, stop: finish === 'length' ? 'cut_off' : 'done', toolsUsed };
    messages.push({
      role: 'assistant',
      content: roundText || null,
      tool_calls: real.map((c, i) => ({ id: c.id || `call_${round}_${i}`, type: 'function' as const, function: { name: c.name, arguments: c.args || '{}' } })),
    });
    real.forEach((c, i) => {
      let input: Record<string, unknown> = {};
      try {
        input = JSON.parse(c.args || '{}');
      } catch {
        /* reported below as invalid input */
      }
      h.status(toolStatus(c.name, input));
      toolsUsed.push(c.name);
      const r = runTool(c.name, input, ctx);
      messages.push({ role: 'tool', tool_call_id: c.id || `call_${round}_${i}`, content: r.text });
    });
    if (text && !text.endsWith('\n')) {
      text += '\n\n';
      h.text('\n\n');
    }
  }
  return { text, tokensIn, tokensOut, stop: 'done', toolsUsed };
}

export async function runChat(opts: {
  provider: ResolvedProvider;
  model: string;
  history: ChatTurn[];
  context: string;
  mode: string;
  ctx: ToolCtx;
  handlers: StreamHandlers;
  instructions: string;
  review: boolean;
  signal: AbortSignal;
}): Promise<GatewayResult> {
  const { provider: p } = opts;
  // Local models often cannot call tools; for them the server looks the passage up first and places it in the request.
  const useTools = !opts.review && !['ollama', 'lmstudio', 'custom'].includes(p.row.kind);
  const hint = MODE_HINTS[opts.mode] ?? '';
  const history = opts.history.map((m) => ({ ...m }));
  const last = history[history.length - 1];
  if (last && last.role === 'user' && (opts.context || hint)) {
    last.content = [opts.context && `Context from the app:\n${opts.context}`, hint && `Task: ${hint}`, `Question: ${last.content}`]
      .filter(Boolean)
      .join('\n\n');
  }
  const run = p.api === 'anthropic' ? runAnthropic : runOpenAI;
  return run(p, opts.model, SYSTEM_PROMPT + '\n' + opts.instructions, history, opts.ctx, opts.handlers, useTools, opts.signal);
}

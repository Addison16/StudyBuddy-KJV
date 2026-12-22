// Local, opt-in model evaluation. Never uses an account, chat history, an API
// key, uploaded material or the answer key as prompt context.
import { defaultStudy, findRefs, type StudySettings } from '@sb/shared';
import { loadLibrary } from '../src/library';
import { retrieve } from '../src/ai/retrieval';
import { answerStudy } from '../src/ai/study';
import { runChat } from '../src/ai/gateway';
import { questions } from './questions';

loadLibrary();
const model = process.env.STUDY_MODEL;
const depth = process.env.STUDY_DEPTH ?? 'standard';
if (depth !== 'standard' && depth !== 'deep' && depth !== 'research') throw new Error('Unknown depth');
const settings: StudySettings = { ...defaultStudy, depth };
const ctx = { userId: 'benchmark', allowNotes: false };
const provider = {
  api: 'openai', baseUrl: process.env.STUDY_URL ?? 'http://127.0.0.1:11434/v1', apiKey: '', shared: false,
  row: { id: 'bench', kind: 'custom', label: 'Benchmark', scope: 'user', user_id: null,
    base_url: null, key_enc: null, key_last4: null, default_model: null, created_at: 0 },
} as const;
let retrieved = 0, cited = 0;
const cases = questions();
for (const { question, expected, id, category } of cases) {
  const { context, report } = await retrieve(question, {}, settings, ctx);
  const found = report.passages.includes(id);
  if (found) retrieved++;
  const signal = AbortSignal.timeout(300_000);
  const answer = model ? await answerStudy(context, report, (instructions, evidence, review) => runChat({
    provider, model, ctx, instructions, review, signal, mode: 'chat', context: evidence,
    history: [{ role: 'user', content: question }], handlers: { text() {}, status() {} },
  }), () => {}, signal) : undefined;
  const referenced = answer && findRefs(answer.text).some(r => r.passage && r.passage.start <= id && id <= r.passage.end);
  if (referenced) cited++;
  console.log(JSON.stringify({ model, depth, category, question, expected, found, referenced, answer: answer?.text, warnings: report.warnings }));
}
console.error(`${retrieved}/${cases.length} expected passages retrieved.`,
  model ? `${cited} answers cite the target. Grade meaning separately.` : 'No model called.');

// After approval OpenAI sends the browser to 127.0.0.1 on the reader's own device.
// Nothing listens there when Study Buddy runs on a home server, so the reader
// pastes that address instead. The server checks the single-use state and code.
export type ChatgptReturn = { state: string; code?: string; client_id?: string; error?: string };

export function readReturn(pasted: string): ChatgptReturn | null {
  const text = pasted.trim().replace(/^<|>$/g, '');
  // Some browsers hide or drop the http:// when the address is copied.
  const url = URL.parse(/^https?:\/\//i.test(text) ? text : 'http://' + text);
  if (!url || url.hostname !== '127.0.0.1' || url.pathname !== '/auth/callback') return null;
  const field = (name: string) => url.searchParams.get(name) || undefined;
  const state = field('state'), code = field('code'), error = field('error');
  if (!state || (!code && !error)) return null;
  return { state, code, error, client_id: field('client_id') };
}

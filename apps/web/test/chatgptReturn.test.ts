import { expect, it } from 'vitest';
import { readReturn } from '../src/lib/chatgptReturn';

const address = 'http://127.0.0.1:1455/auth/callback?code=abc%2B1&state=xyz&client_id=oaiapp_1&scope=openid';

it('reads the address OpenAI returns to, however it was copied', () => {
  const found = { state: 'xyz', code: 'abc+1', client_id: 'oaiapp_1', error: undefined };
  for (const text of [address, '  ' + address + '\n', address.slice(7), '<' + address + '>']) expect(readReturn(text)).toEqual(found);
  expect(readReturn('127.0.0.1:1455/auth/callback?error=access_denied&state=xyz')).toMatchObject({ error: 'access_denied', state: 'xyz' });
});

it('refuses anything else', () => {
  for (const text of ['', 'hello', 'https://chatgpt.com', 'https://auth.openai.com/api/accounts/authorize?state=xyz&code=1',
    'http://127.0.0.1:1455/auth/callback', 'http://127.0.0.1:1455/other?state=xyz&code=1', 'http://127.0.0.1.example.org/auth/callback?state=xyz&code=1']) {
    expect(readReturn(text), text).toBeNull();
  }
});

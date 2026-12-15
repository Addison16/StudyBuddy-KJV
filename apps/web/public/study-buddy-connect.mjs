// One-time browser callback for self-hosted Study Buddy. Requires Node.js 22+.
// Run on the computer with the browser. No dependencies, files or credentials.
// Only forwards the short-lived, PKCE-bound callback to the HTTPS site you enter.
import { createServer } from 'node:http';
import { createInterface } from 'node:readline/promises';

let address = process.argv[2];
if (!address) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  address = await prompt.question('Paste the HTTPS address of your own Study Buddy server and press Enter\n');
  prompt.close();
}
const site = URL.parse(address.trim());
if (!site || site.protocol !== 'https:' || site.username || site.password) {
  console.error('Use the HTTPS address you normally visit to read your Bible.');
  process.exit(1);
}
console.log('Returning to ' + site.origin + '. Continue only if this is your own Study Buddy server.');
const listener = createServer((req, res) => {
  const callback = new URL(req.url, 'http://127.0.0.1');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:' + listener.address().port ||
      callback.pathname !== '/auth/callback' || !callback.searchParams.has('state') ||
      !(callback.searchParams.has('code') || callback.searchParams.has('error'))) {
    res.writeHead(404).end();
    return;
  }
  const params = new URLSearchParams();
  for (const field of ['state', 'code', 'client_id', 'error']) {
    if (callback.searchParams.has(field)) params.set(field, callback.searchParams.get(field));
  }
  res.writeHead(302, { Location: site.origin + '/settings?tab=ai#chatgpt=' + params.toString(), Connection: 'close' }).end();
  listener.close();
  console.log('Return to Study Buddy in your browser to check connection status. You can close this window.');
});
listener.listen(0, '127.0.0.1', () => {
  console.log('\nOpen this link on this computer in the browser where you signed in to Study Buddy\n');
  console.log(site.origin + '/settings?tab=ai&chatgpt_port=' + listener.address().port);
  console.log('\nSelect Continue with ChatGPT. Keep this window open until you return. The link expires in ten minutes.');
});
setTimeout(() => listener.close(), 600000).unref();

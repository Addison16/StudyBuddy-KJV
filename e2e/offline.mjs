// Checks that Study Buddy installs and works offline when served over HTTPS through a proxy,
// the way a phone reaches it through Caddy.
//
//   pnpm build && DATA_DIR=$(mktemp -d) pnpm start      # in one terminal
//   export SMOKE_USER="test$(openssl rand -hex 6)" SMOKE_PASSWORD="$(openssl rand -hex 24)"
//   node e2e/smoke.mjs && node e2e/offline.mjs           # in another (the smoke test sets up an account)
//
// It needs Playwright with Chromium and openssl. It starts its own HTTPS proxy with a throwaway
// certificate at https://127.0.0.1:8443, pointed at BASE_URL, and runs a phone-sized Chromium
// against it. (Set OFFLINE_HOST to a name that resolves to this machine to test a real host name;
// some sandboxes block Chromium's TLS to anything but a bare loopback address.) Steps:
//   1. Chrome finds nothing stopping it from installing the app (manifest, icons, service worker).
//   2. With the network cut, the app reloads, opens a chapter, and searches.
//   3. A note written offline says "Offline, kept here", and reaches the server once back online.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import https from 'node:https';
import http from 'node:http';

const BASE = new URL(process.env.BASE_URL || 'http://localhost:8080');
const { SMOKE_USER: USER, SMOKE_PASSWORD: PASSWORD } = process.env;
if (!USER || !PASSWORD) throw new Error('Use the same SMOKE_USER and SMOKE_PASSWORD as the setup run. See the example at the top of this file.');
const HOST = process.env.OFFLINE_HOST || '127.0.0.1';
const PORT = 8443;
const ORIGIN = `https://${HOST}:${PORT}`;

// A throwaway certificate.
const dir = mkdtempSync(join(tmpdir(), 'sb-offline-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', `/CN=${HOST}`,
  '-addext', `subjectAltName=${/^[\d.]+$/.test(HOST) ? 'IP' : 'DNS'}:${HOST}`, '-keyout', join(dir, 'key.pem'), '-out', join(dir, 'cert.pem')], { stdio: 'ignore' });

// The proxy passes everything through, as Caddy does, and adds the forwarded headers.
const proxy = https.createServer({ key: readFileSync(join(dir, 'key.pem')), cert: readFileSync(join(dir, 'cert.pem')) }, (req, res) => {
  const up = http.request({ host: BASE.hostname, port: BASE.port || 80, path: req.url, method: req.method,
    headers: { ...req.headers, 'x-forwarded-proto': 'https', 'x-forwarded-host': `${HOST}:${PORT}` } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on('error', () => { res.writeHead(502); res.end(); });
  req.pipe(up);
});
await new Promise((r) => proxy.listen(PORT, '127.0.0.1', r));

const browser = await chromium.launch({ args: ['--ignore-certificate-errors', '--no-proxy-server'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const step = async (name, fn) => {
  process.stdout.write(`- ${name} ... `);
  await fn();
  console.log('ok');
};
const go = (path) => page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
const note = `Written offline ${Date.now()}`;
const exits = ['Close', 'Escape', 'Backdrop', 'Navigate'];
const expected = [note, ...exits.map(exit => `${exit} ${note}`)];

try {
  await step('signs in over HTTPS', async () => {
    await page.goto(ORIGIN);
    await page.fill('input[autocomplete=username]', USER);
    await page.fill('input[autocomplete=current-password]', PASSWORD);
    await page.click('button:has-text("Sign in")');
    await page.waitForSelector('nav,button:has-text("Skip")');
    if (await page.getByRole('button', { name: 'Skip', exact: true }).count()) await page.click('button:has-text("Skip")');
    await page.waitForSelector('nav >> text=Read');
    if (!(await page.evaluate(() => window.isSecureContext))) throw new Error('The page is not a secure context');
  });

  await step('phone setup shares only the settings link and prefers an approved HTTPS return', async () => {
    const tab = await ctx.newPage();
    try {
      await tab.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' });
        Object.defineProperty(navigator, 'share', { value: async ({ url }) => { window.sharedSetup = url; } });
      });
      await tab.route('**/api/v1/auth/me', async route => {
        const response = await route.fetch();
        const data = await response.json();
        await route.fulfill({ response, json: { ...data, ai: { ...data.ai, mode: 'byok', enabled: true } } });
      });
      let webOrigin;
      await tab.route('**/api/v1/ai/chatgpt', route => route.fulfill({ json: { accounts: [], webOrigin } }));
      const settings = ORIGIN + '/settings?tab=ai';
      await tab.goto(settings + '&extra=omit');
      await tab.getByText('Other ways to connect', { exact: true }).click();
      await tab.getByRole('button', { name: 'Share setup link' }).click();
      if (await tab.evaluate(() => window.sharedSetup) !== settings) throw new Error('Unexpected setup link');
      if (await tab.locator('.plan-steps').isVisible()) throw new Error('Computer commands shown on phone');
      await tab.getByText('How to enable direct sign-in on this site').click();
      await tab.getByText(ORIGIN + '/api/v1/ai/chatgpt/callback', { exact: true }).waitFor();
      webOrigin = ORIGIN;
      await tab.reload();
      await tab.getByRole('button', { name: 'Continue with ChatGPT' }).waitFor();
      if (await tab.locator('.plan-setup').count()) throw new Error('Helper appeared on a configured site');
    } finally {
      await tab.close();
    }
  });

  await step('ChatGPT connects by pasting the return address, even after a reload', async () => {
    const tab = await ctx.newPage();
    try {
      // OpenAI's page and the token exchange are stand-ins; server tests cover the exchange.
      await ctx.route('https://auth.openai.com/**', route => route.fulfill({ contentType: 'text/html', body: 'Approve' }));
      await tab.route('**/api/v1/auth/me', async route => {
        const response = await route.fetch();
        const data = await response.json();
        await route.fulfill({ response, json: { ...data, ai: { ...data.ai, mode: 'byok', enabled: true } } });
      });
      const connected = { id: 'one', label: 'Reader', active: true, connected: true, enabled: true, welcome: false };
      let accounts = [], sent;
      await tab.route('**/api/v1/ai/chatgpt', route => route.fulfill({ json: { accounts } }));
      await tab.route('**/api/v1/ai/chatgpt/start', route => route.fulfill({ json: { url: 'https://auth.openai.com/api/accounts/authorize?state=abc' } }));
      await tab.route('**/api/v1/ai/chatgpt/finish', route => {
        sent = route.request().postDataJSON();
        accounts = [connected];
        return route.fulfill({ json: { accounts, enabled: true } });
      });
      await tab.goto(ORIGIN + '/settings?tab=ai');
      const [approval] = await Promise.all([ctx.waitForEvent('page'), tab.getByRole('button', { name: 'Continue with ChatGPT' }).click()]);
      await approval.waitForURL('https://auth.openai.com/**');
      await approval.close();
      await tab.reload();
      const box = tab.getByLabel('Address of the last page');
      await box.fill('https://chatgpt.com/');
      await tab.getByText('That is not the return address').waitFor();
      if (sent) throw new Error('A wrong address was sent to the server');
      await box.fill('http://127.0.0.1:1455/auth/callback?code=one&state=abc&client_id=oaiapp_test');
      await tab.getByText('Active on your devices').waitFor();
      if (sent?.state !== 'abc' || sent.code !== 'one' || sent.client_id !== 'oaiapp_test') throw new Error('The return address was not passed on');
      if (await box.count()) throw new Error('The paste box stayed open');
    } finally {
      await tab.close();
      await ctx.unroute('https://auth.openai.com/**');
    }
  });

  await step('the service worker takes over and the Bible is kept on the device', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    // The first visit is not controlled by the worker yet; a reload is, as on a phone.
    await page.reload();
    await page.waitForSelector('nav >> text=Read');
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await go('/texts/14022002');
    await page.waitForSelector('.ot-source [lang="syr"]');
    await go('/studies/apocrypha/1-enoch/1');
    await page.waitForSelector('.wr-reading');
    await go('/map');
    await page.waitForSelector('.place-map .pm-place');
    await go('/timeline?view=adams&spot=wall');
    await page.waitForSelector('.adams-image canvas');
    await page.waitForFunction(async () => {
      const chart = await caches.open('sb-adams');
      return (await chart.keys()).some(k => /\/1[56]\/.+\.jpeg$/.test(k.url));
    });
    await go('/read/john/1');
    await page.waitForSelector('article.scripture #v1');
  });

  await step('Chrome finds nothing stopping an install', async () => {
    const cdp = await ctx.newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    if (installabilityErrors.length) throw new Error(installabilityErrors.map((e) => e.errorId).join(', '));
    const { url, errors: manifestErrors } = await cdp.send('Page.getAppManifest');
    if (!url || manifestErrors.length) throw new Error(`Manifest problems: ${JSON.stringify(manifestErrors)}`);
  });

  await step('with the network cut, the app reloads and opens a chapter', async () => {
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('nav >> text=Read');
    await go('/read/romans/8');
    // The previous chapter, John 1, also has a verse 28 while the route changes.
    const verse = page.getByRole('article', { name: 'Romans chapter 8' }).locator('#v28');
    await verse.waitFor();
    await page.locator('.chapter-date').filter({ hasText: 'Letter · About AD 58' }).waitFor();
    const t = await verse.textContent();
    if (!t?.includes('all things work together for good')) throw new Error(`Romans 8:28 reads "${t}"`);
  });

  await step('even the online editions have offline translation histories', async () => {
    await page.click('.edition-btn');
    const picker = page.locator('.bible-picker');
    await picker.getByRole('button', { name: 'Online', exact: true }).click();
    await picker.getByRole('button', { name: 'About Legacy Standard Bible' }).click();
    const history = page.getByRole('dialog', { name: /Translation history/ });
    await history.getByText(/Yahweh/).waitFor();
    await page.keyboard.press('Escape');
    await history.waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'detached' });
  });

  await step('ancient texts and English study translations open offline', async () => {
    await go('/texts/14022002');
    await page.waitForSelector('.ot-source [lang="syr"]');
    await page.locator('.ot-source').getByText(/twenty-two years old/).first().waitFor();
    await page.locator('.ot-source').getByText(/Forty and two years old/).waitFor();
  });

  await step('the church tree, era labels and date search work on a phone offline', async () => {
    await go('/timeline');
    await page.getByRole('link', { name: 'Churches', exact: true }).click();
    await page.locator('.era-guide summary').click();
    await page.getByText('Anno Domini', { exact: true }).waitFor();
    await page.getByText('4 BC = 4 BCE', { exact: true }).waitFor();
    await page.locator('.era-guide summary').click();
    const search = page.getByRole('searchbox', { name: 'Search church history' });
    await search.pressSequentially('Lutheran');
    await page.locator('.church-view [role="status"]').filter({ hasText: '1 match' }).waitFor();
    await page.locator('.church-tree .church-entry').filter({ hasText: 'Lutheran churches' }).click();
    const reading = page.locator('.church-reading');
    await reading.getByRole('heading', { name: 'Lutheran churches' }).waitFor();
    await reading.getByRole('link', { name: 'Protestant Reformation', exact: true }).click();
    await reading.getByRole('heading', { name: 'Protestant Reformation' }).waitFor();
    await page.getByRole('link', { name: 'By date', exact: true }).click();
    await page.locator('.church-dates').waitFor();
    await search.fill('380');
    await page.locator('.church-view [role="status"]').filter({ hasText: '1 match' }).waitFor();
    await page.locator('.church-dates .church-entry').filter({ hasText: 'AD 380' }).click();
    await reading.getByText(/Edict of Thessalonica/).waitFor();
    await reading.getByRole('link', { name: 'Romans 1:7', exact: true }).waitFor();
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) {
      throw new Error('Church history overflows the phone screen');
    }
    await page.locator('.church-view').getByRole('button', { name: 'Clear', exact: true }).click();
    await page.locator('.church-dates .church-entry').filter({ hasText: 'Jesus and the apostles' }).waitFor();
    if (await search.inputValue()) throw new Error('Clear left a church search in place');
  });

  await step('world religions, sources and KJV disagreements are available offline', async () => {
    await go('/timeline?view=religions');
    const panel = page.locator('.faith-view');
    await panel.getByRole('heading', { name: 'Islam', exact: true }).waitFor();
    await panel.getByRole('link', { name: /Was Jesus crucified/ }).click();
    await panel.getByRole('heading', { name: 'What history can establish' }).waitFor();
    await panel.locator('blockquote').filter({ hasText: 'Christ died for our sins' }).waitFor();
    await panel.locator('a[href^="https://quran.com/"]').first().waitFor();
    await panel.getByRole('link', { name: '1 Corinthians 15:1-8', exact: true }).waitFor();
    await panel.getByRole('combobox', { name: 'Choose a comparison' }).selectOption('servant');
    await panel.getByRole('heading', { name: /suffering servant/ }).waitFor();
    await panel.getByRole('link', { name: 'By date', exact: true }).click();
    await panel.getByRole('searchbox').fill('622 CE');
    await panel.getByRole('status').filter({ hasText: '1 milestone' }).waitFor();
    await panel.getByText('AD 622', { exact: true }).waitFor();
    await go('/timeline?view=church&branch=catholic');
    await page.locator('.church-reading').getByRole('link', { name: /Why we disagree/ }).click();
    await panel.getByRole('heading', { name: /every bishop of Rome/ }).waitFor();
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) {
      throw new Error('The comparison is wider than the phone');
    }
  });

  await step('the Bible places map opens offline', async () => {
    await go('/map?b=GEN&c=12');
    await page.waitForSelector('.place-map .pm-place');
  });

  await step('family and document indexes open offline on first use', async () => {
    await go('/timeline?view=family&person=682');
    await page.waitForSelector('.kin-root:has-text("Jacob")');
    await go('/timeline?view=family&line=population');
    await page.waitForSelector('.pop-totals:has-text("0.469%")');
    await page.getByLabel('Starting group').selectOption('8');
    await page.waitForSelector('.pop-totals:has-text("0.462%")');
    await page.getByLabel('Compare with').selectOption('records');
    await page.waitForSelector('.pop-totals:has-text("1.626%")');
    await page.waitForSelector('.pop-records:has-text("1.758%")');
    await page.getByLabel('Inspect annual world growth').press('End');
    await page.waitForSelector('.pop-records:has-text("0.877%")');
    await page.getByLabel('Compare with').selectOption('recent');
    await page.waitForSelector('.pop-totals:has-text("0.839%")');
    await go('/timeline?view=documents&q=Nebuchadnezzar');
    await page.waitForSelector('a[href*="/art/collection/search/321524"]');
    await go('/timeline?view=documents&q=comet');
    await page.getByRole('link', { name: 'Read the full answer' }).click();
    await page.locator('.answer-part blockquote').filter({ hasText: 'stood over where the young child was' }).waitFor();
  });

  await step('return to the Great Wall on Adams’ chart offline', async () => {
    await go('/timeline?view=adams&spot=wall');
    await page.locator('.adams-context h2', { hasText: 'Great Wall of China' }).waitFor();
    await page.waitForSelector('.adams-image canvas');
    await page.waitForSelector('.adams-loading', { state: 'detached' });
    await page.waitForFunction(() => {
      const el = document.querySelector('.adams-image canvas');
      const data = el.getContext('2d').getImageData(el.width/2-20, el.height/2-20, 40, 40).data;
      return new Set(data).size > 15;
    });
  });

  await step('the study-only shelf and KJV comparison work offline', async () => {
    await go('/studies/apocrypha/1-enoch');
    await page.waitForSelector('.wr-excerpt:has-text("And behold!")');
    await page.locator('.wr-kjv summary').first().click();
    await page.waitForSelector('.wr-kjv p:has-text("Enoch")');
    await go('/studies/apocrypha/2-enoch/22?v=9');
    await page.waitForSelector('.wr-highlight:has-text("Michael did thus")');
    await go('/studies/apocrypha/3-enoch');
    await page.waitForSelector('.wr-excerpt:has-text("I am Enoch, the son of Jared")');
    await go('/studies/apocrypha/3-enoch/48D');
    await page.waitForSelector('.wr-reading p:last-child:has-text("Ended and finished")');
    await go('/studies/apocrypha/rest-of-esther/16');
    await page.waitForSelector('.wr-reading p:last-child:has-text("24")');
  });

  await step('compare Jehovah’s Witness teachings and open the linked KJV study offline', async () => {
    await go('/answers');
    await page.getByRole('searchbox', { name: 'Find a question' }).fill("Jehovah's Witnesses");
    await page.getByRole('heading', { name: 'Comparing beliefs' }).waitFor();
    await page.locator('a[href="/answers/jehovahs-witnesses-thomas"]').click();
    await page.locator('blockquote.pinned').filter({ hasText: 'My Lord and my God' }).waitFor();
    await page.getByRole('heading', { name: 'Why we disagree' }).waitFor();
    await page.locator('a[href="https://www.jw.org/en/library/bible/study-bible/books/john/20/"]').waitFor();
    await page.locator('a[href$="sD394RalU1k&t=2071s"]').waitFor();
    await page.locator('a[href="/studies/jehovahs-witnesses"]').click();
    await page.getByRole('heading', { name: 'Related answers and sources' }).waitFor();
    await page.locator('a[href="/answers/jehovahs-witnesses-spirit"]').click();
    await page.locator('blockquote.pinned').filter({ hasText: 'lie to the Holy Ghost' }).waitFor();
    await go('/studies?q=JW');
    await page.locator('a.study-overview[href="/studies/jehovahs-witnesses"]').click();
    await page.locator('.outline a[href$="/session/1"]').click();
    await page.locator('.passage').filter({ hasText: 'the firstborn of every creature' }).waitFor();
  });

  await step('open a Dinx objection, check its source and practise an answer offline', async () => {
    await go('/studies?q=Dinx');
    await page.locator('a.study-overview[href="/studies/questions-christians-hear"]').waitFor();
    await page.locator('a.study-overview[href="/studies/does-jesus-have-to-be-god"]').click();
    await page.locator('a[href="/answers/son-and-hour"]').click();
    await page.locator('blockquote.pinned').filter({ hasText: 'neither the Son, but the Father' }).waitFor();
    await page.locator('a[href="/studies/does-jesus-have-to-be-god/session/2"]').click();
    await page.locator('.passage').filter({ hasText: 'neither the Son, but the Father' }).waitFor();
    const sources = page.getByRole('complementary', { name: 'Answer and sources' });
    await sources.locator('a[href$="hRNK6ypze2U&t=94s"]').waitFor();
    await sources.getByRole('link', { name: 'Practice answering' }).click();
    await page.getByRole('textbox', { name: 'Your answer' }).fill('Jesus grew in wisdom. Read Luke 2:52.');
    // An award can arrive after leaving practice. Tap Next or Continue for each
    // card, including when the next card immediately replaces its button.
    const award = page.locator('.cel-overlay .cel-go');
    await page.addLocatorHandler(award, () => award.click(), { noWaitAfter: true });
    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await page.getByRole('heading', { name: 'A gentle way to say it' }).waitFor();
  });

  await step('all study cover presets load offline', async () => {
    await go('/studies/meet-jesus');
    await page.getByRole('button', { name: 'Edit cover' }).click();
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.cover-presets img')];
      return new Set(images.map(i => i.src)).size === 12 && images.every(i => i.naturalWidth);
    });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.cover-editor', { state: 'detached' });
  });

  await step('Gene Kim comparisons and all five included PDFs work on first use offline', async () => {
    const kim = '/studies/jehovah-and-yhwh';
    const baal = '/studies/yahweh-and-baal';
    await go(kim);
    await page.locator('a[href="' + baal + '"]').click();
    await page.getByRole('heading', { name: 'Was Yahweh a Canaanite storm god?', exact: true }).waitFor();
    await page.locator('summary').filter({ hasText: 'Study documents' }).click();
    await page.waitForFunction(() => document.querySelectorAll('details a[data-handout][href^="blob:"]').length === 5);
    // Save through Chromium's own download path. The app does not allow fetch() of blob URLs.
    for (const link of await page.locator('details a[data-handout]').all()) {
      await link.evaluate(a => { a.download = 'offline.pdf'; });
      const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
      const bytes = readFileSync(await file.path());
      if (bytes.toString('ascii', 0, 5) !== '%PDF-') throw new Error('Missing offline study PDF');
      await file.delete();
    }
    await page.locator('a[href="' + kim + '"]').click();
    await page.getByRole('heading', { name: 'Jehovah and the desert-god claim', exact: true }).waitFor();
    await go(kim + '/session/6');
    const next = page.locator('.player-foot').getByRole('button', { name: 'Next', exact: true });
    for (let i = 0; i < 6; i++) await next.click();
    const toSoleb = page.locator('.block a[href="' + baal + '/session/4"]');
    await toSoleb.click();
    await page.getByRole('heading', { name: 'What did the Egyptians record at Soleb?' }).waitFor();
    for (let i = 0; i < 5; i++) await next.click();
    await page.locator('.block a[data-handout="builtin-kennedy-soleb"][href^="blob:"]').waitFor();
    await page.locator('.block a[href="' + kim + '/session/6"]').click();
    await toSoleb.waitFor(); // Returning restores the step without overwriting the other study.
  });

  await step('search works offline', async () => {
    await go('/search?q=living%20water');
    await page.waitForSelector('text=John 4:10');
  });

  await step('a note written offline is kept on the device', async () => {
    await go('/read/romans/8');
    await page.waitForSelector('#v28');
    await page.click('#v28');
    await page.waitForSelector('.tools');
    await page.click('.tools >> text=Note');
    await page.waitForSelector('.pinned');
    await page.click('.ProseMirror');
    await page.keyboard.type(note);
    await page.locator('.sheet').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.pinned', { state: 'detached' });
    await page.waitForSelector('text=Offline, kept here');
  });

  await step('dismiss the offline editor before autosave, then reopen the exact note', async () => {
    for (const [i, exit] of exits.entries()) {
      await go('/read/romans/8');
      await page.click(`#v${i + 1}`);
      await page.locator('.tools').getByRole('button', { name: /^(New n|N)ote$/ }).click();
      await page.click('.ProseMirror[contenteditable=true]');
      await page.keyboard.insertText(expected[i + 1]);
      if (exit === 'Navigate') await go('/me/notes');
      if (exit === 'Escape') await page.keyboard.press('Escape');
      if (exit === 'Close') await page.click('.sheet-head button');
      if (exit === 'Backdrop') await page.locator('.scrim').click({ position: { x: 3, y: 3 } });
      await page.waitForSelector('.pinned', { state: 'detached' });
      await go('/me/notes');
      await page.getByText(expected[i + 1], { exact: true }).waitFor();
    }
    await page.reload();
    await page.getByText(expected[1], { exact: true }).click();
    await page.locator('.ProseMirror').getByText(expected[1], { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pinned', { state: 'detached' });
  });

  await step('back online, all offline notes reach the server', async () => {
    await ctx.setOffline(false);
    await page.evaluate(() => dispatchEvent(new Event('online')));
    // A second device (a fresh browser) signs in and must see the note.
    const other = await browser.newContext({ ignoreHTTPSErrors: true });
    const p2 = await other.newPage();
    p2.setDefaultTimeout(30000);
    const login = await p2.request.post(`${ORIGIN}/api/v1/auth/login`, { data: { login: USER, password: PASSWORD }, headers: { 'x-sb': '1' } });
    if (!login.ok()) throw new Error(`The second device could not sign in (${login.status()})`);
    let seen = false;
    for (let i = 0; i < 15 && !seen; i++) {
      await page.waitForTimeout(1000);
      const pull = await p2.request.get(`${ORIGIN}/api/v1/sync/pull?since=0&limit=2000`, { headers: { 'x-sb': '1' } });
      const changes = (await pull.json()).changes;
      seen = expected.every(text => changes.some(c => c.collection === 'notes' && c.data?.text === text));
    }
    await other.close();
    if (!seen) throw new Error('Some notes did not reach the server within 15 seconds');
  });

  if (errors.length) throw new Error(`The page threw errors:\n${errors.join('\n')}`);
  console.log('Offline test passed.');
} catch (e) {
  console.log('FAILED');
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await browser.close();
  proxy.closeAllConnections();
  proxy.close();
  // The service worker's open event stream can keep the proxy's sockets alive; nothing is left to wait for.
  process.exit(process.exitCode ?? 0);
}

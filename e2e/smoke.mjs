// A quick end-to-end check of a running Study Buddy server, in a real browser.
//
//   pnpm build && DATA_DIR=$(mktemp -d) pnpm start      # in one terminal
//   node e2e/smoke.mjs                                  # in another
//
// It needs Playwright with Chromium (npm i -g playwright && npx playwright install chromium),
// which is not a project dependency. Set BASE_URL to test another address.
// On a fresh data folder it walks through first-run setup. On a set-up server, set
// SMOKE_USER and SMOKE_PASSWORD to an account it can sign in with.
// It fails if any step times out or the page throws an error.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const USER = process.env.SMOKE_USER || 'smoke';
const PASSWORD = process.env.SMOKE_PASSWORD || 'smoke test password';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(20000);

const step = async (name, fn) => {
  process.stdout.write(`- ${name} ... `);
  await fn();
  console.log('ok');
};

try {
  await page.goto(BASE);
  const first = await Promise.race([
    page.waitForSelector('text=Welcome to Study Buddy').then(() => true),
    page.waitForSelector('input[autocomplete=current-password]').then(() => false),
  ]);

  if (first) {
    await step('first-run setup', async () => {
      await page.fill('input[autocomplete=name]', 'Smoke Test');
      await page.fill('input[autocomplete=username]', USER);
      await page.fill('input[autocomplete=new-password]', PASSWORD);
      await page.click('text=Continue');
      await page.fill('input[placeholder*="Grace"]', 'Smoke test server');
      await page.click('text=Continue');
      await page.click('text=Continue');
      await page.click('text=Finish setup');
      await page.click('text=Skip');
    });
  } else {
    await step('sign in', async () => {
      await page.fill('input[autocomplete=username]', USER);
      await page.fill('input[autocomplete=current-password]', PASSWORD);
      await page.click('button:has-text("Sign in")');
    });
  }
  await page.waitForSelector('nav >> text=Read');

  await step('reader opens John 3', async () => {
    await page.goto(`${BASE}/read/john/3`);
    await page.waitForSelector('article.scripture #v16');
    const text = await page.textContent('#v16');
    if (!text?.includes('For God so loved the world')) throw new Error(`John 3:16 reads "${text}"`);
  });

  await step('highlight and note on a verse', async () => {
    await page.click('#v16');
    await page.waitForSelector('.tools');
    await page.click('button[aria-label^="Sun highlighter"]');
    await page.click('.tools >> text=Note');
    await page.waitForSelector('.pinned');
    await page.click('.ProseMirror');
    await page.keyboard.type('Smoke test note.');
    await page.locator('.sheet').getByRole('button', { name: 'Done', exact: true }).click();
    // The sheet closes once the note is saved on this device.
    await page.waitForSelector('.pinned', { state: 'detached' });
  });

  await step('note shows in My Study', async () => {
    await page.goto(`${BASE}/me/notes`);
    await page.waitForSelector('text=Smoke test note.');
  });

  await step('a study session runs to the end', async () => {
    await page.goto(`${BASE}/studies/meet-jesus/session/1`);
    await page.waitForSelector('.passage');
    for (let i = 0; i < 20; i++) {
      const next = await page.$('button:has-text("Next")');
      if (!next) break;
      await next.click();
      await page.waitForTimeout(250);
    }
    await page.click('button:has-text("Finish session")');
    await page.waitForSelector('text=Session 1 done');
  });

  await step('an answer page opens', async () => {
    await page.goto(`${BASE}/answers/resurrection`);
    await page.waitForSelector('text=The evidence');
  });

  await step('search finds a phrase', async () => {
    await page.goto(`${BASE}/search?q=living%20water`);
    await page.waitForSelector('text=John 4:10');
  });

  if (errors.length) throw new Error(`The page threw errors:\n${errors.join('\n')}`);
  console.log('Smoke test passed.');
} catch (e) {
  console.log('FAILED');
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await browser.close();
}

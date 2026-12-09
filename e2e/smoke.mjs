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
// Move inside the app the way a person does, so nothing reloads.
const go = (path) => page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
// Read a chapter: scroll to its end and stay until the line after the chapter appears.
async function readChapter(path) {
  await go(path);
  await page.waitForSelector('article.scripture');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForSelector('.read-line', { timeout: 60000 });
}
// Close any celebration cards that are showing.
async function closeCards() {
  for (let i = 0; i < 10 && (await page.$('.cel-go')); i++) {
    await page.click('.cel-go');
    await page.waitForTimeout(200);
  }
}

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
      await page.fill('input[autocomplete=new-password]:not([data-confirm-password])', PASSWORD);
      // A typo in the second box shows a warning and keeps setup on the first step.
      await page.fill('input[data-confirm-password]', PASSWORD + 'x');
      await page.waitForSelector('.pw-check.bad');
      await page.click('text=Continue');
      await page.waitForTimeout(300);
      if (!(await page.$('text=Step 1 of 4'))) throw new Error('setup went on with two different passwords');
      await page.fill('input[data-confirm-password]', PASSWORD);
      await page.waitForSelector('.pw-check.good');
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

  await step('reading counts, from the first chapter to the first level', async () => {
    // Short psalms keep the reading floor (one second for every ten words) to a few seconds each.
    await go('/read/psalms/117');
    await page.waitForSelector('article.scripture');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForSelector('text=Psalm 117 read.', { timeout: 60000 });
    await page.click('.first-question >> text=Yes');
    for (const ch of [23, 100, 134]) {
      await readChapter(`/read/psalms/${ch}`);
      if (await page.$('.cel')) throw new Error(`A card covered Psalm ${ch}`);
    }
    const line = await page.textContent('.read-line');
    if (!line?.includes('Level 2')) throw new Error(`After four psalms the line reads "${line}"`);
    // Cards wait until the chapter is left, then the level card comes after the seals.
    await go('/');
    await page.waitForSelector('.cel');
    let sawLevel = false;
    for (let i = 0; i < 10 && (await page.$('.cel')); i++) {
      if ((await page.textContent('.cel'))?.includes('Level 2')) sawLevel = true;
      await page.click('.cel-go');
      await page.waitForTimeout(200);
    }
    if (!sawLevel) throw new Error('No level card appeared');
    await page.waitForSelector('.tree-card >> text=Level 2');
  });

  await step('a practice round runs to the end', async () => {
    await go('/practice/words');
    for (let q = 0; q < 5; q++) {
      await page.waitForSelector('.answer:not([disabled])');
      await page.click('.answer >> nth=0');
      await page.waitForSelector('.explain');
      await page.click('button:has-text("Next question"), button:has-text("See how you did")');
    }
    await page.waitForSelector('text=Play another round');
    // The first round earns a seal, and its card shows on the results, not over a question.
    await page.waitForSelector('.cel', { timeout: 5000 });
    await closeCards();
  });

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

  await step('highlight a few words inside a verse', async () => {
    // Select "only begotten Son" in John 3:16, the way a drag or a long press does.
    await page.evaluate(() => {
      const el = document.querySelector('#v16');
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let n, pos = 0;
      while ((n = walk.nextNode())) { nodes.push([n, pos]); pos += n.textContent.length; }
      const full = nodes.map(([x]) => x.textContent).join('');
      const at = (k) => { for (let j = nodes.length - 1; j >= 0; j--) if (nodes[j][1] <= k) return [nodes[j][0], k - nodes[j][1]]; };
      const i = full.indexOf('only begotten Son');
      // Start and stop mid-word: the app widens the pick to whole words.
      const [a, x] = at(i + 1), [b, y] = at(i + 15);
      const r = document.createRange(); r.setStart(a, x); r.setEnd(b, y);
      getSelection().removeAllRanges(); getSelection().addRange(r);
    });
    await page.waitForSelector('.selection-bar');
    await page.click('.selection-bar button[aria-label="Leaf highlighter"]');
    await page.waitForSelector('#v16 mark.part.hl-leaf');
    const marked = await page.$$eval('#v16 mark.part', (m) => m.map((x) => x.textContent).join(''));
    if (marked !== 'only begotten Son') throw new Error(`Marked "${marked}"`);
  });

  await step('compare two Bibles, then stop', async () => {
    await page.click('.edition-btn');
    await page.selectOption('select[aria-labelledby="bp-compare"]', 'kjv-cambridge');
    await page.click('.bible-picker >> text=Done');
    await page.waitForSelector('.scripture.compare .compare-row', { timeout: 60000 });
    await page.waitForSelector('.compare-head >> text=/verses differ|reads the same/');
    // The words marked above still show while comparing, and more can be marked there.
    const kept = await page.$$eval('#v16 mark.part.hl-leaf', (m) => m.map((x) => x.textContent).join(''));
    if (kept !== 'only begotten Son') throw new Error(`Comparing shows "${kept}" marked`);
    await page.evaluate(() => {
      const el = document.querySelector('#v16 .compare-a .verse');
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let n, pos = 0;
      while ((n = walk.nextNode())) { nodes.push([n, pos]); pos += n.textContent.length; }
      const full = nodes.map(([x]) => x.textContent).join('');
      const at = (k) => { for (let j = nodes.length - 1; j >= 0; j--) if (nodes[j][1] <= k) return [nodes[j][0], k - nodes[j][1]]; };
      const i = full.indexOf('everlasting');
      const [a, x] = at(i), [b, y] = at(i + 11);
      const r = document.createRange(); r.setStart(a, x); r.setEnd(b, y);
      getSelection().removeAllRanges(); getSelection().addRange(r);
    });
    await page.waitForSelector('.selection-bar');
    await page.click('.selection-bar button[aria-label="Sky highlighter"]');
    await page.waitForSelector('#v16 mark.part.hl-sky >> text=everlasting');
    await page.click('text=Stop comparing');
    await page.waitForSelector('#v16 mark.part.hl-sky >> text=everlasting');
    await page.waitForSelector('article.scripture:not(.compare) #v16');
  });

  await step('read another translation, where it leaves a verse out, then back to the KJV', async () => {
    await closeCards();
    await page.click('.edition-btn');
    await page.click('.bible-picker [role=radio]:has-text("Berean Standard Bible")');
    await page.waitForSelector('.edition-card >> text=Public domain');
    await closeCards();
    await page.click('.bible-picker >> text=Done');
    await go('/read/acts/8');
    await page.waitForSelector('#v37 .verse-missing >> text=The BSB leaves this verse out.', { timeout: 60000 });
    await page.waitForSelector('#v36 >> text=/Look, here is water/');
    await go('/read/psalms/51');
    await closeCards();
    await page.click('.edition-btn');
    await page.click('.bible-picker [role=radio]:has-text("Douay-Rheims Bible")');
    await closeCards();
    await page.click('.bible-picker >> text=Done');
    await page.waitForSelector('#v1 .vnum-own >> text=50:3', { timeout: 60000 });
    await page.waitForSelector('.numbering-note');
    await closeCards();
    await page.click('.edition-btn');
    await page.click('.bible-picker [role=radio]:has-text("King James Version")');
    await closeCards();
    await page.click('.bible-picker >> text=Done');
    await go('/read/john/3');
    await page.waitForSelector('article.scripture.ed-kjv #v16');
  });

  await step('make a picture of a verse', async () => {
    await page.click('#v16');
    await page.waitForSelector('.tools');
    await page.click('.tools >> text=Picture');
    await page.waitForSelector('.vp-frame canvas.ready');
    const size = await page.$eval('.vp-frame canvas', (c) => [c.width, c.height].join('x'));
    if (size !== '1080x1080') throw new Error(`picture is ${size}`);
    await page.keyboard.press('Escape');
  });

  await step('find a place on the Bible map', async () => {
    await page.goto(`${BASE}/map?b=GEN&c=12`);
    await page.waitForSelector('.place-map svg .pm-place');
    await page.fill('input[aria-label="Find a place by name"]', 'bethel');
    await page.click('[aria-label="Places found"] button:has-text("Beth-el")');
    await page.waitForSelector('.place-card >> text=Genesis 28:19');
    await page.goto(`${BASE}/read/john/3`);
    await page.waitForSelector('#v16');
  });

  await step('add a prayer from a verse and mark it answered', async () => {
    await page.click('#v16');
    await page.waitForSelector('.tools');
    await page.click('.tools >> text=Pray');
    await page.waitForSelector('.prayer-editor');
    // Leaving the chapter can bring a seal's card; close it first.
    await page.waitForTimeout(600);
    await closeCards();
    if ((await page.inputValue('.prayer-editor input.input')) !== 'John 3:16') throw new Error('The verse was not filled in');
    await page.fill('.prayer-editor textarea', 'Smoke test prayer.');
    await page.click('.prayer-editor button[type=submit]');
    await page.click('.prayer >> text=I prayed today');
    await page.waitForSelector('.prayer >> text=Prayed today');
    await page.click('.prayer >> button:has-text("Answered")');
    await page.click('.prayer >> text=Mark answered');
    await page.waitForSelector('.prayer.is-answered >> text=Smoke test prayer.');
    await page.goto(`${BASE}/read/john/3`);
    await page.waitForSelector('article.scripture #v16');
  });

  await step('note shows in My Study', async () => {
    await page.goto(`${BASE}/me/notes`);
    await page.waitForSelector('text=Smoke test note.');
  });

  await step('a study session runs to the end', async () => {
    await page.goto(`${BASE}/studies/meet-jesus/session/1`);
    await page.waitForSelector('.passage');
    await closeCards();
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

  await step('the timeline opens at a chapter\'s event', async () => {
    await page.goto(`${BASE}/read/exodus/14`);
    await page.click('.on-timeline a');
    await page.waitForSelector('.tl-event.on >> text=1491 BC');
    await page.waitForSelector('.tl-event >> text=4004 BC');
  });

  await step('export my study as a document', async () => {
    await page.goto(`${BASE}/export`);
    await page.waitForSelector('.export-doc >> text=Highlights');
    await page.waitForSelector('.export-doc >> text=For God so loved');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Download (Markdown)')]);
    const path = await dl.path();
    const md = (await import('node:fs')).readFileSync(path, 'utf8');
    if (!md.startsWith('# ') || !md.includes('## Notes')) throw new Error(`export reads: ${md.slice(0, 200)}`);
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

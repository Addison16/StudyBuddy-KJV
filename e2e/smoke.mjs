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
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const USER = process.env.SMOKE_USER || 'test' + randomBytes(6).toString('hex');
const PASSWORD = process.env.SMOKE_PASSWORD || randomBytes(24).toString('hex');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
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
// An offscreen verse is still "visible" to Playwright. Measure the start of the
// verse without clicking it or letting the test scroll it into view.
async function expectVerseInView(n) {
  await page.waitForFunction(n => {
    const number = document.querySelector(`#v${n} :is(.vnum, .chapter-num)`);
    if (!number) return false;
    const rect = number.getBoundingClientRect();
    const top = Math.max(...['.topbar', '.reader-tools'].map(s => document.querySelector(s).getBoundingClientRect().bottom));
    const tabs = document.querySelector('.tabbar').getBoundingClientRect();
    return rect.top >= top && rect.bottom < (tabs.top > 0 ? tabs.top : innerHeight);
  }, n, { timeout: 5000 });
}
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

const longReply = 'Read the whole chapter and compare the surrounding verses.\n\n'.repeat(40);
async function startFreshChat(tab, input) {
  const start = tab.getByRole('button', { name: 'New chat', exact: true });
  const history = tab.getByRole('button', { name: 'Chat history', exact: true });
  await input.fill('Unsent follow-up');
  const log = tab.locator('.chat-log');
  if (!await log.evaluate(el => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop > el.clientHeight;
  })) throw new Error('The test chat should be several screens long');
  // Allow the sheet to slide in. A Playwright click would scroll a missing control into view.
  for (const control of [start, history, tab.locator('.study-toggle'), input]) {
    await tab.waitForFunction(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }, await control.elementHandle(), { timeout: 3000 });
  }
  if ((await start.innerText()).trim() !== 'New chat') throw new Error('Missing visible New chat label');
  await start.click();
  await tab.locator('.msg').first().waitFor({ state: 'detached' });
  if (!await input.evaluate(el => !el.value && document.activeElement === el))
    throw new Error('New chat should focus an empty question box');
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

  await step('account sheet holds focus and pauses chapter shortcuts', async () => {
    const opener = page.getByRole('button', { name: 'Your account' });
    await opener.click();
    await page.waitForSelector('[role=dialog]:focus-within');
    for (const key of ['Shift+Tab', 'Tab', 'Tab', 'ArrowRight']) {
      await page.keyboard.press(key);
      if (!await page.locator('[role=dialog]:focus-within').count()) throw new Error(`Focus escaped on ${key}`);
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role=dialog]', { state: 'detached' });
    if (!page.url().endsWith('/read/john/3') || !await opener.evaluate(el => document.activeElement === el)) {
      throw new Error('The chapter changed or focus did not return to the account button');
    }
  });

  await step('study tools follow the last verse picked, even after closing the toolbar', async () => {
    const sheet = page.locator('.sheet');
    const close = async () => {
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
    };
    const openReference = async (ref) => {
      const peek = page.locator('.bar-peek');
      if (await peek.isVisible()) await peek.click();
      await page.click('.reader-dock .all-tools');
      await page.locator('.add-menu').getByText('Reference', { exact: true }).click();
      await sheet.getByRole('heading', { name: ref, exact: true }).waitFor();
    };

    await page.click('#v1');
    await page.click('#v16');
    await page.locator('.tools').getByRole('button', { name: 'Reference for John 3:16' }).click();
    await sheet.getByRole('heading', { name: 'John 3:16', exact: true }).waitFor();
    await sheet.getByRole('tab', { name: 'Words' }).click();
    await sheet.getByText('Words in John 3:16.').waitFor();
    await sheet.getByRole('tab', { name: 'Notes' }).click();
    await sheet.getByRole('heading', { name: 'Notes on John 3:16' }).waitFor();
    await close();

    await page.click('[aria-label="Close tools"]');
    await page.waitForSelector('.tools', { state: 'detached' });
    await openReference('John 3:16');
    await close();

    await page.goto(`${BASE}/read/john/3/4`);
    await page.waitForSelector('#v4');
    await openReference('John 3:4');
    await close();
    await page.goto(`${BASE}/read/john/3`);
    await page.waitForSelector('#v16');
  });

  await step('the mouse wheel scrolls reference text in the sheet and the desktop sidebar', async () => {
    const checkScroll = async (selector) => {
      const panel = page.locator(selector);
      // Hover can scroll a note into view by itself. Measure only the wheel movement after it.
      await panel.locator('.ref-note .prose p').first().hover();
      const { top, chapter } = await panel.evaluate(el => ({ top: el.scrollTop, chapter: window.scrollY }));
      await page.mouse.wheel(0, 250);
      await page.waitForFunction(({ selector, top }) => document.querySelector(selector)?.scrollTop > top, { selector, top });
      if (await page.evaluate(() => window.scrollY) !== chapter) throw new Error('Scrolling a note moved the chapter');
    };
    const size = page.viewportSize();
    await go('/settings');
    await page.getByRole('button', { name: 'Full', exact: true }).click();
    await go('/read/john/3/16');
    await page.click('#v16');
    await page.locator('.tools [aria-label^="Reference for"]').click();
    await page.locator('.sheet select[aria-describedby="notes-source-about"]').selectOption('ruckman');
    await checkScroll('.sheet > .sheet-body');
    await page.setViewportSize({ width: 1366, height: 768 });
    await checkScroll('.side-panel');
    await page.locator('.side-panel select[aria-describedby="notes-source-about"]').selectOption('kjv1611');
    await go('/settings');
    await page.getByRole('button', { name: 'Simple', exact: true }).click();
    await page.setViewportSize(size);
    await go('/read/john/3');
    await page.waitForSelector('#v16');
  });

  await step('Ruckman guides link to the page and video, and the index opens the requested verse', async () => {
    await page.click('#v16');
    await page.locator('.tools [aria-label^="Reference for"]').click();
    const sheet = page.locator('.sheet');
    const picker = sheet.locator('select[aria-describedby="notes-source-about"]');
    await picker.selectOption('ruckman');
    await sheet.getByText(/like-minded believers.*Check every teaching against the KJV/).waitFor();
    await sheet.locator('.ref-source').getByText(/Study Buddy wrote the notes/).waitFor();
    if ((await sheet.locator('.ref-source').innerText()).includes('links by Dr. Peter'))
      throw new Error('Study Buddy notes are attributed to the teacher');
    await sheet.locator('a[href*="07-July-2022.pdf"][href$="#page=2"]').waitFor();
    await sheet.locator('a[href*="VlP5Edvxv74&t=1003s"]').waitFor();
    if (await sheet.locator('.ref-note blockquote').count()) throw new Error('Editorial guides look like quotations');
    await sheet.getByText(/^Browse .* articles and .* videos$/).click();
    const search = sheet.getByRole('searchbox');
    await search.fill('John 3:16');
    await sheet.locator('details a[href="/read/john/3/16"]').first().waitFor();
    await search.fill('Ahaziah');
    await sheet.getByRole('link', { name: '2 Kings 8:26', exact: true }).click();
    await sheet.getByRole('heading', { name: '2 Kings 8:26', exact: true }).waitFor();
    await sheet.locator('a[href*="fmaUs_wCXMY&t=316s"]').waitFor();
    await sheet.locator('.ref-note .reflink', { hasText: '2 Chronicles 22:1-2' }).click();
    await sheet.getByRole('heading', { name: '2 Chronicles 22:1', exact: true }).waitFor();
    await sheet.getByText(/Neither states a twenty-year interval/).waitFor();
    await picker.selectOption('kjv1611');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role=dialog]', { state: 'detached' });
    await page.goto(`${BASE}/read/john/3`);
    await page.waitForSelector('#v16');
  });

  await step('copy only the selected verses and leave the text uncovered', async () => {
    await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
    await page.click('#v16');
    await page.waitForFunction(() => {
      const tray = document.querySelector('.tools');
      return tray && document.querySelector('#v16').getBoundingClientRect().bottom <= tray.getBoundingClientRect().top;
    });
    await page.click('#v18');
    await page.waitForSelector('.tools >> text=John 3:16, 18');
    await page.click('.tools >> text=Copy');
    await page.waitForSelector('.tools', { state: 'detached' });
    const text = await page.evaluate(() => navigator.clipboard.readText());
    if (!text.includes('For God so loved') || text.includes('For God sent not') ||
        !text.includes('He that believeth') || !text.endsWith('John 3:16, 18 KJV')) throw new Error(`Unexpected quotation ${text}`);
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
    await page.getByRole('button', { name: 'Compare', exact: true }).click();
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

  await step('keep Home and chapters on the same design', async () => {
    // Leaving John 3 can reveal awards earned by the earlier note and highlight steps.
    const celebration = page.locator('.cel-go');
    await page.addLocatorHandler(celebration, closeCards);
    const banner = el => ({
      image: getComputedStyle(el, '::before').backgroundImage,
      ink: getComputedStyle(el).color,
      heading: getComputedStyle(el.querySelector('h1,h2')).fontFamily,
    });
    const artworkByDesign = new Set();
    for (const design of ['nightfall', 'olive', 'daybreak', 'classic']) {
      await page.click('[aria-label="Reading appearance"]');
      await page.click(`.sheet .preview-${design}`);
      await page.waitForSelector(`html[data-design="${design}"]`);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
        throw new Error(`Horizontal overflow with ${design}`);
      await page.keyboard.press('Escape');
      await page.waitForSelector('.sheet', { state: 'detached' });
      const chapter = design === 'classic' ? null : await page.locator('.chapter-banner').evaluate(banner);
      await page.click('.navlink[href="/"]');
      const home = await page.locator('.reading-hero').evaluate(banner);
      if (chapter) {
        if (home.image === 'none' || home.image !== chapter.image || home.ink !== chapter.ink || home.heading !== chapter.heading)
          throw new Error(`Home no longer matches ${design}`);
        if (artworkByDesign.has(home.image)) throw new Error(`Unexpected repeated artwork for ${design}`);
        artworkByDesign.add(home.image);
      } else if (home.image !== 'none' || !await page.locator('.reading-hero > svg').isVisible()) {
        throw new Error('Classic Home lost its mountains');
      }
      await go('/read/john/3');
      await page.waitForSelector('article.scripture #v16');
    }
    await go('/settings?tab=appearance');
    await page.click('.preview-olive');
    const artwork = page.getByRole('checkbox', { name: 'Show banner artwork and study covers' });
    await artwork.uncheck();
    await go('/');
    if (await page.locator('.reading-hero').evaluate(el => getComputedStyle(el, '::before').content !== 'none'))
      throw new Error('Home artwork remained visible');
    await page.click('.reading-hero .btn');
    await page.waitForSelector('article.scripture');
    if (await page.locator('.chapter-banner').count()) throw new Error('Chapter artwork remained visible');
    await go('/studies');
    await page.waitForSelector('.study-card');
    if (await page.locator('.study-cover:visible').count()) throw new Error('Study covers remained visible');
    await go('/settings?tab=appearance');
    await artwork.check();
    await page.click('.preview-classic');
    await page.locator('[aria-label="Colors"]').getByRole('button', { name: 'Dark' }).click();
    await go('/settings');
    await page.waitForSelector('html[data-theme="night"] [aria-label="Theme"] button[aria-pressed="true"]:has-text("Night")');
    await page.getByRole('button', { name: 'Parchment', exact: true }).click();
    await go('/read/john/3');
    await page.waitForSelector('article.scripture #v16');
    await page.removeLocatorHandler(celebration);
  });

  await step('compare with original languages', async () => {
    await page.click('.original-link');
    await page.waitForSelector('#v16 [lang="grc"] .term[title="G25"]', { timeout: 60000 });
    await page.click('[aria-label="Swap texts"]');
    await page.waitForSelector('article.original-first');
    await page.click('[aria-label="Swap texts"]');
    await page.click('[aria-label="Side by side"]');
    await page.waitForSelector('article.parallel-columns');
    await go('/read/psalms/23');
    await page.waitForSelector('#v1 [lang="he"] .term[title="H3068"]', { timeout: 60000 });
    if (await page.getAttribute('#v1 .word-line', 'dir') !== 'rtl') throw new Error('Hebrew text must read right to left');
    await page.selectOption('[aria-label="Second text"]', 'ylt');
    await page.waitForSelector('#v1.differs .compare-b mark', { timeout: 60000 });
    await page.click('[aria-label="Stack verses"]');
    await page.waitForSelector('article.parallel-stacked');
    await page.click('[aria-label="Read one text"]');
    await page.click('[aria-label="Reading appearance"]');
    await page.click('.sheet [aria-label="Comparison layout"] button:has-text("Auto")');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await go('/read/john/3');
    await page.waitForSelector('article.scripture:not(.compare) #v16');
    await closeCards();
  });

  await step('separate 1611 studies, other writings and group discussion', async () => {
    await go('/studies');
    await page.waitForSelector('.wr-banner');
    await closeCards();
    await page.click('.wr-banner');
    await page.waitForSelector('.wr-entry');
    if (await page.locator('.wr-entry').count() !== 14) throw new Error('Incomplete 1611 contents');
    await page.click('.wr-tabs a:has-text("Other books")');
    await page.waitForSelector('.wr-entry strong:has-text("1 Enoch")');
    if (await page.locator('.wr-entry').count() !== 5) throw new Error('Mixed collections');
    await page.fill('.wr-search input', 'Enoch');
    await page.waitForSelector('.wr [role=status]:has-text("3 results")');
    await page.fill('.wr-search input', '3 Enoch 22b:2');
    await page.click('.wr a:has-text("Open 3 Enoch 22B:2")');
    await page.waitForSelector('.wr-highlight:has-text("seraph")', { timeout: 60000 });
    if (await page.locator('.wr-highlight').count() !== 2) throw new Error('Missing parallel reading');
    await page.click('[aria-label="Next chapter"]');
    await page.waitForSelector('h1:has-text("3 Enoch 22C")');
    await go('/studies/apocrypha?view=other');
    await page.click('.wr-tabs a:has-text("Group study")');
    await page.waitForSelector('.wr-intro h2:has-text("Practice a gracious answer")');
    await page.fill('.wr-search input', 'Sirach');
    await page.waitForSelector('.wr [role=status]:has-text("1 result")');
    await page.click('.wr-main-link:has-text("Ecclesiasticus")');
    await page.waitForSelector('.wr-excerpt:has-text("attonement")', { timeout: 60000 });
    await page.waitForSelector('.wr-response button:has-text("Reveal a KJV response")');
    if (await page.locator('.wr-response h2:has-text("A KJV response")').count()) throw new Error('Answer revealed early');
    await page.click('.wr-response button');
    await page.waitForSelector('.wr-response h2:has-text("A KJV response")');
    await page.click('.wr-primary a.btn');
    await page.waitForSelector('.wr-highlight:has-text("attonement")');
    await page.getByLabel('Chapter', { exact: true }).selectOption('4');
    await page.waitForSelector('h1:has-text("Ecclesiasticus 4")');
    await page.click('[aria-label="Previous chapter"]');
    await page.waitForSelector('h1:has-text("Ecclesiasticus 3")');
    await go('/studies/apocrypha?q=Tobit%2012%3A9');
    await page.click('.wr a:has-text("Open Tobit 12:9")');
    await page.waitForSelector('.wr-highlight:has-text("shall purge away all sinne")');
    await go('/read/john/3');
    await page.waitForSelector('article.scripture.ed-kjv #v16');
  });

  await step('preview Bible histories without changing editions or requesting an online passage', async () => {
    await go('/read/john/3');
    await page.waitForSelector('article.scripture.ed-kjv #v16');
    await closeCards();
    await page.click('.edition-btn');
    const picker = page.locator('.bible-picker');
    const history = page.getByRole('dialog', { name: /Translation history/ });
    const external = [];
    const watch = req => { if (req.url().includes('/bible/online/') || req.url().includes('biblegateway.com/passage/')) external.push(req.url()); };
    page.on('request', watch);
    const cambridge = picker.getByRole('button', { name: /About KJV – Cambridge/ });
    await cambridge.click();
    await history.getByText(/Cambridge printing/).waitFor();
    await page.keyboard.press('Escape');
    await history.waitFor({ state: 'detached' });
    if (!await cambridge.evaluate(b => b === document.activeElement)) throw new Error('The info button lost focus.');
    if (!await picker.locator('[role=radio][aria-checked=true]:has-text("King James Version")').count())
      throw new Error('History changed the selected Bible.');
    await picker.getByRole('button', { name: 'Online', exact: true }).click();
    await picker.getByRole('button', { name: 'About Legacy Standard Bible' }).click();
    await history.getByText(/Yahweh/).waitFor();
    if (!await history.locator('a[href^="https://lsbible.org/"]').count()) throw new Error('LSB source missing.');
    await history.getByRole('button', { name: 'Close' }).click();
    await history.waitFor({ state: 'detached' });
    await picker.getByRole('button', { name: 'About New American Standard Bible 1995' }).click();
    await history.getByText(/26th edition/).waitFor();
    await page.keyboard.press('Escape');
    await history.waitFor({ state: 'detached' });
    await picker.getByRole('button', { name: 'About New American Standard Bible 2020' }).click();
    await history.getByText(/James 1:2/).waitFor();
    await page.keyboard.press('Escape');
    await history.waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet', { state: 'detached' });
    page.off('request', watch);
    if (external.length || !page.url().endsWith('/read/john/3')) throw new Error('History started a request or moved the reader.');
  });

  await step('compare a selected verse online and keep the original reading place', async () => {
    await closeCards();
    await go('/read/2-chronicles/22/2');
    await page.waitForSelector('article.scripture.ed-kjv #v2');
    const requests = [];
    const reader = 'https://www.biblegateway.com/passage/**';
    await page.route(reader, route => {
      requests.push(new URL(route.request().url()));
      return route.fulfill({ contentType: 'text/html', body: '<p>External reading page</p>' });
    });
    await page.click('#v2');
    await page.getByRole('button', { name: 'Versions', exact: true }).click();
    const picker = page.locator('.bible-picker');
    await picker.locator('.choice-list .web-choice').first().waitFor();
    if (requests.length || await picker.locator('.choice-list .web-choice').count() !== 6) throw new Error('Online editions must wait for the reader.');
    await picker.locator('.choice-list .web-choice').filter({ hasText: 'NASB 1995' }).click();
    await page.frameLocator('.web-reader iframe').getByText('External reading page').waitFor();
    if (requests[0].searchParams.get('search') !== '2 Chronicles 22:2' || requests[0].searchParams.get('version') !== 'KJV;NASB1995')
      throw new Error('The comparison must keep the selected verse and edition.');
    await page.getByLabel('Online edition', { exact: true }).selectOption('nasb2020');
    await page.waitForSelector('.web-reader iframe[src$="KJV%3BNASB"]');
    await page.getByLabel('Online edition', { exact: true }).selectOption('lsb');
    await page.waitForSelector('.web-reader iframe[src$="KJV%3BLSB"]');
    await page.frameLocator('.web-reader iframe').getByText('External reading page').waitFor();
    const count = requests.length;
    for (const name of [/About LSB/, /About KJV/]) {
      await picker.getByRole('button', { name }).click();
      await page.locator('.translation-history').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('.translation-history').waitFor({ state: 'detached' });
    }
    if (requests.length !== count) throw new Error('Opening a history reloaded the comparison.');
    await page.getByRole('button', { name: 'Whole chapter' }).click();
    await page.waitForSelector('.web-reader iframe[src*="search=2+Chronicles+22&"]');
    await page.locator('.sheet-head button[aria-label="Close"]').click();
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.getByRole('button', { name: 'Close tools' }).click();
    await page.unroute(reader);
    if (!page.url().endsWith('/read/2-chronicles/22/2')) throw new Error('Online reading moved the KJV location.');
  });

  await step('use a personal Bible for native comparison without downloading or uploading its text', async () => {
    const sent = [];
    const watch = req => { if ((req.method() === 'POST' && (req.postData() || '').includes('SAMPLE_PRIVATE_VERSE')) || req.url().includes('/api/v1/bible/online/')) sent.push(req.url()); };
    page.on('request', watch);
    await page.click('.edition-btn');
    const picker = page.locator('.bible-picker');
    await picker.getByRole('button', { name: 'Online', exact: true }).click();
    await picker.locator('summary').click();
    await picker.getByLabel('Personal Bible edition').selectOption('lsb');
    await picker.locator('input[type=file]').setInputFiles({
      name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('2 Chronicles 22:2 SAMPLE_PRIVATE_VERSE'),
    });
    await picker.getByRole('button', { name: 'Save on device' }).click();
    await picker.getByText(/Saved on this device/).waitFor();
    await picker.getByRole('button', { name: 'Compare', exact: true }).click();
    await page.selectOption('#bp-compare + select', 'lsb');
    await picker.getByRole('button', { name: 'Done' }).click();
    await page.waitForSelector('#v2 .compare-b:has-text("SAMPLE_PRIVATE_VERSE")');
    await page.getByRole('button', { name: 'Swap texts' }).click();
    await page.waitForSelector('#v2 .compare-a:has-text("SAMPLE_PRIVATE_VERSE")');
    await page.getByRole('button', { name: 'Swap texts' }).click();
    await page.waitForSelector('#v2 .compare-b:has-text("SAMPLE_PRIVATE_VERSE")');
    await page.click('text=Stop comparing');
    await page.click('.edition-btn');
    await picker.getByRole('button', { name: 'Online', exact: true }).click();
    await picker.locator('summary').click();
    await picker.getByLabel('Personal Bible edition').selectOption('lsb');
    await picker.getByRole('button', { name: 'Remove', exact: true }).click();
    await picker.getByRole('button', { name: 'Confirm removal' }).click();
    await picker.getByText('Removed from this device.').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.waitForSelector('article.scripture.ed-kjv #v2');
    page.off('request', watch);
    if (sent.length) throw new Error('A private copy made a network request.');
    await go('/read/john/3');
    await page.waitForSelector('article.scripture.ed-kjv #v16');
  });

  await step('ask before fetching a chapter and keep the provider credit with it', async () => {
    const endpoint = '**/api/v1/bible/online/net/JHN/3';
    let calls = 0;
    await page.route(endpoint, route => {
      calls++;
      const v = Array.from({ length: 36 }, (_, i) => ({ t: ['Sample verse ' + (i + 1)] }));
      return route.fulfill({ json: { chapter: { v }, credit: 'Sample provider credit' } });
    });
    await page.click('.edition-btn');
    await page.getByRole('radio', { name: /New English Translation/ }).click();
    await page.getByRole('button', { name: 'Load chapters' }).waitFor();
    if (calls) throw new Error('A chapter was requested before consent.');
    await page.getByRole('button', { name: 'Load chapters' }).click();
    await page.waitForSelector('article.scripture.ed-net #v16:has-text("Sample verse 16")');
    await page.getByText(/Sample provider credit/).waitFor();
    if (calls !== 1) throw new Error('Expected one chapter request.');
    await page.unroute(endpoint);
    await page.click('.edition-btn');
    await page.click('.bible-picker [role=radio]:has-text("King James Version")');
    await page.click('.bible-picker >> text=Done');
    await page.waitForSelector('article.scripture.ed-kjv #v16');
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
    await page.click('.chapter-btn');
    await page.waitForSelector('.picker-books');
    if (await page.locator('.picker-books button').count() !== 66) throw new Error('Bible picker must stop at 66 books');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await go('/read/tobit/12/9');
    await page.waitForSelector('.wr-highlight:has-text("shall purge away all sinne")', { timeout: 60000 });
    if (await page.locator('.reader-dock, .chapter-btn').count()) throw new Error('Bible controls on a study reading');
    await go('/read/psalms/51');
    await page.waitForSelector('#v1 .vnum-own >> text=50:3');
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
    const more = page.locator('.tools').getByRole('button', { name: 'More', exact: true });
    if (await more.isVisible()) await more.click();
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
    const more = page.locator('.tools').getByRole('button', { name: 'More', exact: true });
    if (await more.isVisible()) await more.click();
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
    await page.locator('main a').filter({ hasText: 'Smoke test note.' }).first().click();
    await page.waitForSelector('.ProseMirror >> text=Smoke test note.');
    if (!page.url().includes('?note=')) throw new Error('Missing note ID');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pinned', { state: 'detached' });
  });

  await step('a study session runs to the end', async () => {
    await page.goto(`${BASE}/studies/meet-jesus/session/1`);
    await page.waitForSelector('.passage');
    await closeCards();
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.waitForSelector('.dots[aria-label="Step 4 of 8"]');
    await page.click('button:has-text("Leave for now")');
    await page.click('a:has-text("Continue session 1 · Step 4")');
    await page.waitForSelector('.dots[aria-label="Step 4 of 8"]');
    for (let i = 0; i < 20; i++) {
      const next = await page.$('button:has-text("Next")');
      if (!next) break;
      await next.click();
      await page.waitForTimeout(250);
    }
    await page.click('button:has-text("Finish session")');
    await page.waitForSelector('text=Session 1 done');
    // Reload immediately, before the background sync timer runs.
    await page.reload();
    await page.waitForSelector('.dots[aria-label="Step 1 of 8"]');
    await page.waitForSelector('.passage');
  });

  // Write a reflection only on the new test account. Leave existing answers untouched.
  if (first) await step('find the marriage study, open its KJV reading and resume a reflection on a phone', async () => {
    await go('/studies?q=marriage');
    const shelf = page.locator('section.shelf').filter({ has: page.getByRole('heading', { name: 'Growing', exact: true }) });
    await shelf.getByRole('link', { name: 'Seeking God First in Marriage', exact: true }).click();
    await page.locator('.outline a[href$="/session/1"]').click();
    await page.locator('.block a[data-handout="builtin-marriage-kjv"][href^="blob:"]').waitFor();
    const next = page.locator('.player-foot').getByRole('button', { name: 'Next', exact: true });
    await next.click();
    await page.locator('.passage').filter({ hasText: /Trust in the LORD with all thine heart/i }).waitFor();
    await next.click();
    await page.locator('.block .prose').waitFor();
    await next.click();
    const answer = page.getByRole('textbox', { name: 'Your answer' });
    const response = 'Ask for direction before making a decision.';
    await answer.fill(response);
    await page.locator('.block').getByText('Saved', { exact: true }).waitFor();
    await page.reload();
    await page.waitForFunction(value => document.querySelector('textarea[aria-label="Your answer"]')?.value === value, response);
    await page.goto(`${BASE}/studies/seeking-god-first-in-marriage/session/3`);
    await page.locator('.block h2').filter({ hasText: 'Ephesians 5:21-33' }).waitFor();
    await page.locator('.passage').filter({ hasText: 'the wife see that she reverence her husband' }).waitFor();
    const verses = await page.locator('.passage .vnum').allTextContents();
    if (verses.join(',') !== '21,22,23,24,25,26,27,28,29,30,31,32,33')
      throw new Error('The marriage study should open all of Ephesians 5:21-33');
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))
      throw new Error('The marriage study overflows the phone');
  });

  await step('Ruckman companions credit the book before the sessions and link to the publisher', async () => {
    for (const slug of ['genesis', 'kings', 'gospels']) {
      await go('/studies/ruckman-' + slug);
      const intro = page.locator('aside[aria-label="Study material"]');
      await page.locator(`a[href="/studies/ruckman-${slug}/session/1"]`).first().waitFor();
      await intro.getByText('The “Errors” in the King James Bible', { exact: true }).first().waitFor();
      await intro.getByText(/Dr\. Peter S\. Ruckman · 1999 revision/).waitFor();
      const buy = intro.getByRole('link', { name: /Buy at Bible Baptist Bookstore/ });
      if (await buy.getAttribute('href') !== 'https://kjv1611.org/products/the-errors-in-the-king-james-bible'
        || await buy.getAttribute('target') !== '_blank') throw new Error('Missing purchase link');
      if (!await intro.evaluate(el => el.nextElementSibling?.querySelector('h2')?.textContent === 'Sessions'))
        throw new Error('Expected the book credit at the end of the introduction');
    }
    await go('/answers/ahaziah');
    await page.locator('a[href="/studies/ruckman-kings/session/7"]').click();
    await page.getByText('Was Ahaziah of Judah twenty-two or forty-two?', { exact: true }).first().waitFor();
  });

  await step('an answer page opens', async () => {
    await page.goto(`${BASE}/answers/resurrection`);
    await page.waitForSelector('text=The evidence');
  });

  await step('distinguish the two kings and compare the age in context', async () => {
    await go('/answers/ahaziah');
    await page.locator('.ot-pair').getByText('Judah · 1 year').waitFor();
    await page.locator('.ot-pair').getByText('Israel · 2 years').waitFor();
    await page.locator('.ot-reigns tr').filter({ hasText: 'Ahaziah of Israel' }).getByText('2', { exact: true }).waitFor();
    await page.click('a:has-text("Compare 2 Chronicles 22:2")');
    await page.locator('.ot-source [lang="syr"]').waitFor();
    for (const reading of ['twenty-two years old', 'twenty years old', 'Forty and two years old']) {
      await page.locator('.ot-source').getByText(reading).first().waitFor();
    }
    await page.locator('.ot-grid a[href$="/n176/mode/1up"]').waitFor();
    await page.getByText('Read chapter in English from Syriac').click();
    await page.locator('.ot-chapter').getByText(/son of Ahab’s sister/).waitFor();
    await page.locator('.ot-page nav a[href="/texts/12008026"]').click();
    await page.locator('.ot-guide').getByText(/22 in Kings/).waitFor();
    await page.locator('.ot-grid a[href$="/n437/mode/1up"]').waitFor();
    await go('/texts/11022051');
    await page.locator('.ot-source').getByText(/Ochozias.*two years/).first().waitFor();
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))
      throw new Error('OT comparisons overflow the phone');
  });

  await step('search finds a phrase', async () => {
    await page.goto(`${BASE}/search?q=living%20water`);
    await page.waitForSelector('text=John 4:10');
    await page.selectOption('select[aria-label=Testament]', 'NT');
    await page.locator('.verse-list .item a').first().click();
    await page.waitForSelector('article.scripture');
    await page.goBack();
    await page.waitForSelector('text=John 4:10');
    if (await page.inputValue('input[type=search]') !== 'living water' || await page.inputValue('select[aria-label=Testament]') !== 'NT') {
      throw new Error('Search filters were lost on Back');
    }
  });

  await step('submit the latest reference without waiting for the word search', async () => {
    const input = page.locator('input[type=search]');
    await input.fill('John 3:16');
    await page.waitForSelector('.passage-preview >> text=For God so loved');
    await input.fill('John 3:17');
    await input.press('Enter');
    await page.waitForURL('**/read/john/3/17');
    await expectVerseInView(17);
  });

  await step('a deep search result stays in view through late text reflow until the reader scrolls', async () => {
    const phone = page.viewportSize();
    for (const size of [phone, { width: 1366, height: 768 }]) {
      await page.setViewportSize(size);
      await page.goto(`${BASE}/search?q=lamp%20unto%20my%20feet`);
      // Exercise the app's correction even on browsers with native scroll anchoring.
      await page.addStyleTag({ content: 'html { overflow-anchor: none }' });
      await page.locator('.verse-list a[href="/read/psalms/119/105"]').click();
      await page.waitForSelector('#v105.flash');
      await expectVerseInView(105);
      const text = page.locator('article.scripture');
      await text.evaluate(el => { el.style.fontSize = '28px'; });
      await expectVerseInView(105);
      await page.keyboard.press('Home');
      await page.waitForFunction(() => scrollY < 2);
      await text.evaluate(async el => {
        el.style.removeProperty('font-size');
        // Let resize observers and any queued correction run.
        for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
      });
      if (await page.evaluate(() => scrollY > 1)) throw new Error('The link pulled the reader back after manual scrolling');
    }
    await page.setViewportSize(phone);
  });

  await step('an explicit first verse opens separately from the chapter heading', async () => {
    await page.goto(`${BASE}/search?q=John%203`);
    await page.locator('.passage-preview a[href="/read/john/3"]').waitFor();
    await page.locator('input[name=q]').fill('John 3:1');
    await page.locator('.passage-preview a[href="/read/john/3/1"]').click();
    await page.waitForSelector('#v1.flash');
    await expectVerseInView(1);
  });

  await step('search keeps its scope and highlights a whole range', async () => {
    await page.goto(`${BASE}/search?in=notes`);
    const input = page.locator('input[name=q]');
    await input.fill('grace');
    await page.waitForSelector('[aria-selected=true]:has-text("My notes")');
    await page.getByRole('tab', { name: /Bible/ }).click();
    await page.waitForSelector('[aria-selected=true]:has-text("Bible")');
    await input.fill('??');
    await page.getByText('Enter a word or a Bible reference.').waitFor();
    await input.fill('love');
    await page.getByRole('button', { name: /Show more verses/ }).click();
    await page.locator('.verse-list .item').nth(50).waitFor();
    await input.fill('John 3:16-18');
    await page.waitForSelector('.passage-preview');
    await input.press('Enter');
    await page.waitForURL('**/read/john/3/16?end=18');
    await page.waitForFunction(() => [16, 17, 18].every(n => document.querySelector(`#v${n}.flash`)));
    await expectVerseInView(16);
  });

  await step('a plan opens on day one and remembers the next reading', async () => {
    await page.goto(`${BASE}/me/plans`);
    const plan = page.locator('.card').filter({ hasText: 'The whole Bible in a year' }).first();
    const start = plan.getByRole('button', { name: 'Start', exact: true });
    await plan.waitFor();
    if (!await start.count()) return; // Allow running the suite again in an existing account.
    await start.click();
    await page.waitForSelector('#plan-guide');
    await closeCards();
    if (await page.locator('.chapter-nav').count()) throw new Error('Two chapter controls');
    await page.locator('#plan-guide a.btn.primary').first().click();
    await page.waitForSelector('#plan-guide [aria-current=step]:has-text("Genesis 2")');
    await page.getByRole('link', { name: 'Home', exact: true }).last().click();
    await page.waitForSelector('a[href*="plan=bible-year&day=0&part=1"]');
  });

  await step('search helps with modern words, misspellings and mistyped references', async () => {
    await page.goto(`${BASE}/search?q=anxiety`);
    await page.waitForSelector('.topic-card >> text=Casting all your care upon him');
    await page.goto(`${BASE}/search?q=forgivness`);
    await page.click('.did-you-mean >> text=forgiveness');
    await page.waitForSelector('.verse-list >> text=Psalms 130:4');
    await page.goto(`${BASE}/search?q=Jhon%203:16`);
    await page.click('.did-you-mean >> text=John 3:16');
    await page.waitForSelector('.passage-preview >> text=For God so loved the world');
  });

  await step('a damaged download is fetched again without help', async () => {
    await page.evaluate(() => new Promise((done, fail) => {
      const open = indexedDB.open('sb-shared');
      open.onerror = () => fail(open.error);
      open.onsuccess = () => {
        const store = open.result.transaction('packs', 'readwrite').objectStore('packs');
        const got = store.get('content');
        got.onsuccess = () => { store.put({ ...got.result, blob: new Blob([]) }).onsuccess = () => { open.result.close(); done(); }; };
      };
    }));
    await page.goto(`${BASE}/answers`);
    await page.waitForSelector('text=Does God exist?');
    if (await page.$('main > .error-box')) throw new Error('The damaged download still shows an error');
  });

  await step('chapter dates explain ranges, stay out of the text and respect reading preferences', async () => {
    await page.goto(`${BASE}/read/luke/2`);
    const date = page.locator('.chapter-date');
    await date.filter({ hasText: 'About 5 BC – AD 8' }).click();
    await page.getByRole('dialog', { name: 'Luke 2 · Chapter date' }).getByText(/The Annals of the World/).waitFor();
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet', { state: 'detached' });
    const setDates = async enabled => {
      await page.click('[aria-label="Reading appearance"]');
      const saved = page.waitForResponse(res => res.url().endsWith('/sync/push') && res.ok() &&
        res.request().postDataJSON().changes.some(c => c.collection === 'prefs' && c.data?.chapterDates === enabled));
      await page.getByLabel('Show estimated chapter dates').setChecked(enabled);
      await saved;
      await page.keyboard.press('Escape');
      await page.waitForSelector('.sheet', { state: 'detached' });
    };
    await setDates(false);
    await page.reload();
    await page.waitForSelector('article.scripture #v1');
    if (await date.count()) throw new Error('The chapter date did not stay hidden');
    await setDates(true);
    await date.waitFor();
    await go('/read/john/3/16');
    await page.locator('.reader-tools:not(.is-hidden) .chapter-date').filter({ hasText: 'About AD 30' }).waitFor();
    await expectVerseInView(16);
    if (await page.locator('article.scripture .chapter-date').count()) throw new Error('A study date was put inside Scripture');
  });

  await step('the timeline opens at a chapter\'s event', async () => {
    await page.goto(`${BASE}/read/exodus/14`);
    await page.locator('.chapter-date').filter({ hasText: 'About 1491 BC' }).waitFor();
    await page.click('.on-timeline a');
    await page.waitForSelector('.tl-event.on >> text=1491 BC');
    await page.waitForSelector('.tl-event >> text=4004 BC');
  });

  await step('document dates distinguish parchment from printed editions', async () => {
    await page.goto(`${BASE}/timeline?view=documents`);
    await page.getByLabel('Dating method').selectOption('Radiocarbon');
    await page.waitForSelector('.tl-event:has-text("Birmingham")');
    await page.waitForSelector('.tl-event:has-text("Gutenberg")', { state: 'detached' });
    await page.getByLabel('Dating method').selectOption('Printed date');
    await page.waitForSelector('.tl-event:has-text("1611")');
    await page.waitForSelector('.tl-event:has-text("Birmingham")', { state: 'detached' });
  });

  await step('compare the 5 BC sighting with Matthew and open the full Star of Bethlehem answer', async () => {
    await page.goto(`${BASE}/timeline?view=documents`);
    await page.getByRole('button', { name: /Jesus Christ/ }).click();
    await page.getByLabel('Find an event, reference or document').fill('comet');
    const record = page.locator('.tl-event').filter({ hasText: 'Han Shu' });
    await record.getByText('Spring 5 BC', { exact: true }).waitFor();
    await record.getByRole('link', { name: 'Matthew 2:9' }).click();
    await page.waitForURL('**/read/matthew/2/9');
    await expectVerseInView(9);
    await page.click('#v9');
    await page.getByRole('button', { name: 'Reference for Matthew 2:9' }).click();
    await page.getByRole('link', { name: /Star of Bethlehem/ }).click();
    await page.waitForSelector('.answer-part blockquote:has-text("stood over where the young child was")');
    await page.getByRole('link', { name: 'See the Chinese record on the timeline' }).click();
    await record.getByRole('link', { name: 'Read the full answer' }).waitFor();
    await page.getByRole('link', { name: 'Compare', exact: true }).click();
    await page.getByRole('link', { name: /Could a comet explain/ }).click();
    await page.locator('.evidence article a[href*="s40494-026-03127-w"]').waitFor();
    await page.getByRole('link', { name: 'Read the full answer' }).click();
    await page.locator('.answer-evidence a[href*="Matney_JBAA"]').waitFor();
  });

  await step('find the Great Wall in world history and inspect the original Adams sheet', async () => {
    await page.goto(BASE + '/timeline');
    await page.getByLabel('Find an event, reference or document').fill('Great Wall of China');
    const wall = page.locator('.tl-event').filter({ hasText: 'About 220 BC' });
    await wall.getByText(/263–236 BC/).waitFor();
    await wall.locator('a[href*="whc.unesco.org/en/list/438"]').waitFor();
    const tile = page.waitForResponse(r => r.url().includes('/assets/adams-') && /\/1[56]\//.test(r.url()) && r.headers()['content-type'] === 'image/jpeg');
    await wall.getByRole('link', { name: 'See the Great Wall on Adams’ chart' }).click();
    await tile;
    await page.locator('.adams-context h2', { hasText: 'Great Wall of China' }).waitFor();
    await page.waitForSelector('.adams-sheet .adams-image canvas');
    await page.waitForSelector('.adams-loading', { state: 'detached' });
    await page.getByRole('button', { name: 'Full screen', exact: true }).click();
    await page.locator('.adams-sheet:modal').waitFor();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.locator('.adams-sheet:not(:modal)').waitFor();
    const input = page.getByLabel('Search Adams’ chart');
    await input.fill('London');
    await page.locator('.adams-results button').filter({ hasText: 'Scan match' }).first().click();
    await page.locator('.adams-mark').waitFor();
    await input.fill('220 BC');
    await input.press('Enter');
    await page.getByRole('heading', { name: '220 BC', exact: true }).waitFor();
    await page.getByLabel('Choose a chart stop').selectOption('end');
    await page.locator('.adams-context h2', { hasText: 'Last entries' }).waitFor();
    await page.getByRole('button', { name: 'Babel', exact: true }).click();
    await page.getByRole('link', { name: 'Genesis 11:1-9' }).click();
    await page.waitForURL('**/read/genesis/11/1?end=9');
  });

  await step('open the document collections and go straight to Paul’s testimony', async () => {
    await page.goto(`${BASE}/timeline?view=documents`);
    await page.getByRole('button', { name: /Dead Sea Scrolls/ }).click();
    await page.waitForSelector('.tl-event:has-text("4Q521")');
    await page.getByRole('button', { name: /Textus Receptus/ }).click();
    await page.waitForSelector('.tl-event:has-text("Scrivener")');
    await page.getByRole('button', { name: /The resurrection/ }).click();
    await page.getByRole('link', { name: 'Who saw Jesus after he rose?' }).click();
    await page.locator('.evidence article .tl-ref').first().click();
    await page.waitForURL('**/read/1-corinthians/15/3?end=8');
    await page.waitForSelector('article.scripture');
  });

  await step('proofread a selection, review, apply and undo without sending the rest of the note', async () => {
    const tab = await context.newPage();
    tab.on('pageerror', e => errors.push(e.message));
    tab.setDefaultTimeout(15000);
    try {
      const calls = [];
      const original = 'I thnik I need to be patient.';
      const corrected = 'I think I need to be patient.';
      const privateText = 'Keep this part out of the suggestion.';
      await tab.route('**/api/v1/auth/me', async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.ai = { ...json.ai, mode: 'shared', enabled: true, providers: [
          { id: 'team', label: 'Church', scope: 'server', shared: true },
          { id: 'mine', label: 'Local', scope: 'user', shared: false },
        ] };
        await route.fulfill({ response, json });
      });
      await tab.route('**/api/v1/ai/chatgpt', route => route.fulfill({ json: { accounts: [] } }));
      await tab.route('**/api/v1/ai/note-edit', route => {
        const body = route.request().postDataJSON();
        calls.push(body);
        return route.fulfill({ json: { parts: body.parts.map(t => t === original ? corrected : t) } });
      });
      await tab.goto(BASE + '/read/romans/12');
      await tab.waitForSelector('article.scripture #v5');
      await tab.click('#v5');
      await tab.locator('.tools').getByRole('button', { name: 'Note', exact: true }).click();
      const note = tab.locator('.ProseMirror[contenteditable=true]');
      const proofread = tab.getByRole('button', { name: 'Proofread', exact: true });
      await note.click();
      await tab.keyboard.insertText(privateText);
      await tab.keyboard.press('Enter');
      await tab.keyboard.press('Control+b');
      await tab.keyboard.insertText(original);
      // Selecting by line can include part of the preceding paragraph on small screens.
      await note.locator('strong').evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      });
      await tab.locator('.note-writing').getByText(/Only your selection/).waitFor();
      if (await tab.evaluate(() => getSelection()?.toString()) !== original)
        throw new Error('Expected only the bold sentence to be selected.');
      if (calls.length) throw new Error('Typing sent a request.');
      await proofread.click();
      const preview = tab.locator('.note-edit-preview');
      await preview.locator('.note-suggestion').waitFor();
      if (calls.length !== 1 || calls[0].mode !== 'proofread' || calls[0].providerId !== 'mine' ||
          JSON.stringify(calls[0].parts) !== JSON.stringify([original]) || Object.keys(calls[0]).length !== 3)
        throw new Error('Writing help shared the wrong text or used the wrong connection.');
      if (await note.locator('strong').innerText() !== original) throw new Error('Preview changed the note.');
      await preview.getByText('Keep original').click();
      if (await note.locator('strong').innerText() !== original) throw new Error('Discard lost the note.');
      await proofread.click();
      await preview.getByText('Use suggestion').click();
      await note.locator('strong').filter({ hasText: corrected }).waitFor();
      if (!(await note.innerText()).includes(privateText)) throw new Error('Edit changed surrounding text.');
      await tab.getByRole('button', { name: 'Undo edit' }).click();
      await note.locator('strong').filter({ hasText: original }).waitFor();
      await note.click();
      await tab.keyboard.press('Control+End');
      await tab.locator('.note-writing').getByText(/Select a phrase/).waitFor();
      await tab.getByLabel('Writing help connection').selectOption('team');
      await tab.getByRole('button', { name: 'Rewrite', exact: true }).click();
      await preview.locator('.note-suggestion').waitFor();
      const last = calls.at(-1);
      if (last.mode !== 'rewrite' || last.providerId !== 'team' || last.parts.join('|') !== [privateText,original].join('|'))
        throw new Error('The whole-note request was incorrect.');
      await tab.keyboard.press('Escape');
      await preview.waitFor({ state: 'detached' });
      if (await note.locator('strong').innerText() !== original) throw new Error('Escape replaced the original.');
    } finally {
      await tab.close();
    }
  });

  await step('show the dot only for a personal AI connection and remember the choice through sign-in', async () => {
    const tab = await context.newPage();
    tab.on('pageerror', e => errors.push(e.message));
    tab.setDefaultTimeout(12000);
    try {
      await tab.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      const shared = { id: 'shared', label: 'Shared test', scope: 'server', shared: true, keyLast4: 'demo' };
      const personal = { id: 'mine', label: 'OpenRouter', scope: 'user', shared: false, keyLast4: 'demo' };
      const providers = [shared, { ...personal, id: 'local', label: 'Local', keyLast4: null }];
      const account = { id: 'demo', active: true, enabled: true, connected: true, label: 'Test plan', welcome: false };
      let accounts = [];
      await tab.route('**/api/v1/auth/me', async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.ai = { ...json.ai, mode: 'shared', enabled: true, canAddOwn: true, providers };
        await route.fulfill({ response, json });
      });
      await tab.route('**/api/v1/ai/chatgpt', route => route.fulfill({ json: { accounts } }));
      await tab.route('**/api/v1/ai/chatgpt/finish', route => {
        if (route.request().postDataJSON().error) return route.fulfill({
          status: 400, json: { error: { code: 'chatgpt_cancel', message: 'ChatGPT sign-in was cancelled.' } },
        });
        accounts = [account];
        return route.fulfill({ json: { accounts, enabled: true } });
      });
      await tab.route('**/api/v1/ai/chatgpt/account', route => {
        accounts = [];
        return route.fulfill({ json: { accounts, revoked: true } });
      });
      const dot = tab.locator('.chat-dot');
      const toggle = tab.getByRole('switch', { name: 'Floating chat dot' });
      const settings = BASE + '/settings?tab=ai';
      await tab.goto(BASE);
      await tab.getByRole('button', { name: 'Your account' }).click();
      await tab.getByRole('link', { name: 'AI connections' }).click();
      await tab.getByText('Appears after you connect', { exact: false }).waitFor();
      if (await dot.count()) throw new Error('Shared or anonymous AI created a floating dot');
      await toggle.uncheck();
      await tab.goto('about:blank'); // Return from the provider as a new document.
      await tab.goto(settings + '#chatgpt=state=mock&code=test');
      await tab.getByText('Active on your devices').waitFor();
      if (new URL(tab.url()).hash) throw new Error('The sign-in result stayed in the address bar');
      if (await toggle.isChecked() || await dot.count()) throw new Error('Sign-in overrode the hidden dot');
      await tab.goto('about:blank');
      await tab.goto(settings + '#chatgpt=state=mock&error=access_denied');
      await tab.getByText('ChatGPT sign-in was cancelled.').waitFor();
      await tab.getByText('Active on your devices').waitFor();
      await tab.reload();
      await tab.getByRole('button', { name: 'Open chat', exact: true }).waitFor();
      if (await toggle.isChecked() || await dot.count()) throw new Error('Hidden dot returned on reload');
      await toggle.check();
      await dot.waitFor();
      await tab.getByRole('button', { name: 'Disconnect', exact: true }).click();
      await dot.waitFor({ state: 'detached' });
      accounts = [{ ...account, connected: false }, { ...account, id: 'no-plan', enabled: false }];
      await tab.reload();
      await tab.getByText('Plan access needed').waitFor();
      if (await dot.count()) throw new Error('Disconnected account or missing plan access enabled the dot');
      await tab.route('**/api/v1/ai/openrouter/code', route => route.fulfill({
        json: { state: 'test', url: 'https://openrouter.ai/auth' },
      }));
      await tab.route('**/api/v1/ai/openrouter/redeem', route => {
        const data = route.request().postDataJSON();
        if (data.state !== 'test' || data.code !== 'one-time') return route.abort();
        providers.push(personal);
        return route.fulfill({ json: { result: 'connected' } });
      });
      await tab.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
      // The phone may reload this tab while the approval page is open.
      await tab.getByLabel('One-time code', { exact: true }).fill('never-store-this');
      await tab.reload();
      if (await tab.getByLabel('One-time code', { exact: true }).inputValue()) throw new Error('Saved a one-time code');
      await tab.getByLabel('One-time code', { exact: true }).fill('one-time');
      await tab.getByRole('button', { name: 'Finish sign-in' }).click();
      await tab.getByRole('button', { name: 'Open OpenRouter chat' }).click();
      const target = tab.getByLabel('Where do you want the reply?');
      await target.waitFor();
      if (await target.inputValue() !== 'provider-mine') throw new Error('Dot opened the shared connection');
      let recipient;
      await tab.route('**/api/v1/ai/chat', route => {
        recipient = route.request().postDataJSON().providerId;
        return route.fulfill({ contentType: 'text/event-stream',
          body: 'event: text\ndata: {"d":"Personal reply"}\n\nevent: done\ndata: {}\n\n' });
      });
      const question = tab.getByLabel('Your question', { exact: true });
      await question.fill('Explain John 3:16');
      await question.press('Enter');
      await tab.locator('.msg.ai:has-text("Personal reply")').waitFor();
      if (recipient !== personal.id) throw new Error('Personal question routed to the wrong connection');
      await tab.keyboard.press('Escape');
      // A chat started from an answer survives closing the panel, and so does one switched away from mid-reply.
      const saved = (id, running, reply, ref) => tab.route('**/api/v1/ai/chats/' + id, route => route.fulfill({ json: {
        chat: { id, context: JSON.stringify({ ref }) }, running, messages: [{ role: 'user', content: 'About ' + id }, ...(reply ? [{ role: 'assistant', content: reply }] : [])] } }));
      await tab.unroute('**/api/v1/ai/chat');
      await tab.route('**/api/v1/ai/chat', route => route.fulfill({ contentType: 'text/event-stream',
        body: 'event: start\ndata: {"chatId":"first"}\n\nevent: text\ndata: {"d":"Read John 3:16."}\n\nevent: done\ndata: {}\n\n' }));
      await saved('first', false, 'Read John 3:16.', 'John 3:16');
      await saved('second', false, longReply + 'Read Romans 8:28.', 'Romans 8:28');
      await tab.route('**/api/v1/ai/chats?*', route => route.fulfill({ json: { chats: [
        { id: 'second', title: 'Second chat', context: '{}', provider: 'mine', updatedAt: Date.now() }] } }));
      providers.reverse();
      await tab.goto(BASE + '/answers');
      await tab.locator('main a[href^="/answers/"]').first().click();
      await tab.locator('main').getByRole('button', { name: 'Ask', exact: true }).click();
      await question.fill('About first');
      await question.press('Enter');
      await tab.locator('.msg.ai a:text-is("John 3:16")').click();
      await tab.waitForURL('**/read/john/3/16');
      // Wait for the exit animation to unmount the original conversation. A quick return can
      // reuse the live panel and never make the saved-chat request we want to test.
      await tab.locator('.sheet[aria-label="Ask"]').waitFor({ state: 'detached' });
      const restored = tab.waitForResponse(r => r.url().endsWith('/api/v1/ai/chats/first'));
      await tab.getByRole('button', { name: 'Back to chat' }).click();
      await restored;
      await tab.locator('.msg.ai:has-text("John 3:16")').waitFor();
      await tab.getByRole('button', { name: 'Remove John 3:16', exact: true }).waitFor();
      let posts = 0, lastRef;
      await tab.unroute('**/api/v1/ai/chat');
      await tab.route('**/api/v1/ai/chat', async route => {
        lastRef = route.request().postDataJSON().context.ref;
        if (++posts === 1) return; // still answering
        return route.fulfill({ contentType: 'text/event-stream', body: 'event: text\ndata: {"d":"Third reply"}\n\nevent: done\ndata: {}\n\n' });
      });
      const firstFollowUp = tab.waitForRequest(r => r.url().endsWith('/api/v1/ai/chat') && r.method() === 'POST');
      await question.fill('Take your time');
      await question.press('Enter');
      if ((await firstFollowUp).postDataJSON().context.ref !== 'John 3:16') throw new Error('Resumed chat lost its verse');
      await tab.getByRole('button', { name: 'Stop reply' }).waitFor();
      await tab.getByRole('button', { name: 'Chat history' }).click();
      await tab.getByRole('button', { name: /^Second chat/ }).click();
      await tab.locator('.msg.ai:has-text("Romans 8:28")').waitFor();
      await question.fill('And now?');
      await question.press('Enter');
      await tab.locator('.msg.ai:has-text("Third reply")').waitFor();
      if (lastRef !== 'Romans 8:28') throw new Error('History retained the previous chat’s verse');
      await startFreshChat(tab, question);
      const next = tab.waitForRequest(r => r.url().endsWith('/api/v1/ai/chat') && r.method() === 'POST');
      await question.fill('New topic');
      await question.press('Enter');
      const body = (await next).postDataJSON();
      if (body.chatId || body.context.ref || body.providerId !== personal.id)
        throw new Error('New chat kept the old question context or changed the connection');
      await tab.getByRole('button', { name: 'Chat history' }).click();
      await tab.getByRole('button', { name: /^Second chat/ }).click();
      await tab.getByRole('button', { name: 'Remove Romans 8:28', exact: true }).waitFor();
      providers.reverse();
      await tab.keyboard.press('Escape');
      await tab.goto(settings);
      await tab.reload();
      await dot.waitFor();
      if (await tab.getByLabel('One-time code', { exact: true }).count()) throw new Error('Redeemed challenge returned');
      await tab.route('**/api/v1/ai/providers/mine', route => {
        providers.pop();
        return route.fulfill({ json: { ok: true } });
      });
      await tab.getByRole('button', { name: 'Remove OpenRouter' }).click();
      await dot.waitFor({ state: 'detached' });
      await tab.getByRole('button', { name: 'Ask', exact: true }).click();
      await tab.getByRole('link', { name: 'Sign in to AI' }).waitFor();
    } finally { await tab.close(); }
  });

  await step('move the floating chat, reopen the draft and send only the selected verse', async () => {
    const tab = await context.newPage();
    tab.on('pageerror', e => errors.push(e.message));
    tab.setDefaultTimeout(15000);
    try {
      // Simulate the optional account only on this tab. Never charge an account
      // or change the server's AI policy during the smoke test.
      const id = randomBytes(10).toString('hex');
      await tab.route('**/api/v1/auth/me', async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.ai.mode = 'byok';
        await route.fulfill({ response, json });
      });
      await tab.route('**/api/v1/ai/chatgpt', route => route.fulfill({ json: { accounts: [
        { id, active: true, enabled: true, connected: true, label: 'Test account', welcome: false },
      ] } }));
      await tab.route('**/api/v1/ai/chatgpt/models?*', route => route.fulfill({ json: { models: [{ id: 'test', name: 'Test' }] } }));
      let sent;
      await tab.route('**/api/v1/ai/chat', route => {
        sent = route.request().postDataJSON();
        return route.fulfill({ contentType: 'text/event-stream',
          body: 'event: start\ndata: {"chatId":"demo"}\n\nevent: text\ndata: {"d":"Read John 3:16."}\n\nevent: done\ndata: {}\n\n' });
      });
      await tab.goto(`${BASE}/read/john/3/16`);
      const dot = tab.locator('.chat-dot');
      await tab.waitForSelector('article.scripture');
      await dot.waitFor();
      const before = await dot.boundingBox();
      await tab.mouse.move(before.x + 23, before.y + 23);
      await tab.mouse.down();
      await tab.mouse.move(before.x - 94, before.y - 135, { steps: 8 });
      await tab.mouse.up();
      await tab.reload();
      await dot.waitFor();
      if ((await dot.boundingBox()).x > before.x - 80) throw new Error('Chat position lost');
      await dot.click();
      await tab.getByRole('button', {name: '+ Add John 3:16', exact: true}).click();
      const draft = tab.getByLabel('Message ChatGPT');
      await draft.fill('Explain this verse');
      await tab.keyboard.press('Escape');
      await dot.click();
      if (await draft.inputValue() !== 'Explain this verse') throw new Error('Chat draft lost');
      await tab.getByRole('button', {name: 'Send to ChatGPT'}).click();
      await tab.waitForSelector('.msg.ai:has-text("Read John")');
      if (sent.chatgptAccount !== id || sent.context.ref !== 'John 3:16' || sent.context.includeNotes || sent.providerId)
        throw new Error('Chat account or selected passage changed');
      // Closing the whole app must not lose the chat, and its verses open with a way back.
      await tab.route('**/api/v1/ai/chats/demo', route => route.fulfill({ json: { chat: { id: 'demo', account: id, context: JSON.stringify({ ref: 'John 3:16' }) }, running: false, messages: [
        { role: 'user', content: 'Explain this verse' }, { role: 'assistant', content: longReply + 'Read **John 3:16**, then verse 17.' },
      ] } }));
      await tab.goto('about:blank');
      await tab.goto(`${BASE}/answers`);
      await dot.click();
      await tab.getByRole('button', { name: 'Remove John 3:16', exact: true }).waitFor();
      await tab.locator('.msg.ai a:text-is("verse 17")').click();
      await tab.waitForURL('**/read/john/3/17');
      await tab.getByRole('button', { name: 'Back to chat' }).click();
      await tab.locator('.msg.me:has-text("Explain this verse")').waitFor();
      await startFreshChat(tab, draft);
      if (await tab.getByRole('button', { name: 'Remove John 3:16' }).count())
        throw new Error('New ChatGPT conversation retained the old passage');
    } finally {
      await tab.close();
    }
  });

  await step('chart zoom, milestone navigation and the return from a passage', async () => {
    await page.goto(`${BASE}/timeline`);
    await page.getByRole('button', { name: 'Creation', exact: true }).click();
    await page.locator('.atlas-band[aria-label="Adam"]').click();
    await page.locator('.atlas-detail a[href*="with=Adam"]').click();
    await page.waitForSelector('.life-row.active:has-text("Adam")');
    if (await page.evaluate(() => window.scrollY > 1)) throw new Error('Lifespans opened below the controls');
    await page.goBack();
    await page.waitForSelector('.atlas-detail a[href*="with=Adam"]');
    await page.getByRole('button', { name: 'Exodus', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.waitForSelector('.atlas-needle:has-text("1491 BC")');
    const before = await page.locator('.atlas-paper').evaluate(el => el.clientWidth);
    const detail = page.locator('.atlas-detail');
    await detail.getByRole('link', { name: 'Find 1491 BC on Adams’ chart' }).click();
    await page.locator('.adams-context h2:text-is("1491 BC")').waitFor();
    await page.goBack();
    await detail.getByRole('link', { name: 'Exodus 3:2', exact: true }).click();
    await page.waitForURL('**/read/exodus/3/2');
    await page.waitForSelector('article.scripture');
    await page.goBack();
    await page.waitForSelector('.atlas-needle:has-text("1491 BC")');
    if (Math.abs(before - await page.locator('.atlas-paper').evaluate(el => el.clientWidth)) > 1)
      throw new Error('Timeline lost its zoom on Back');
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await page.waitForSelector('.atlas-detail h2:has-text("Today")');
  });

  await step('follow a relative, compare lifespans and search the full archive', async () => {
    await page.goto(`${BASE}/timeline?view=family&person=682`);
    await page.locator('.kin a[href$="person=1710"]').click();
    await page.waitForSelector('.kin-root:has-text("Joseph")');
    await page.getByRole('link', { name: 'Lifespans' }).click();
    await page.getByLabel('Compare a lifetime').selectOption('Adam');
    await page.waitForSelector('.life-row:has-text("Lamech"):has-text("56 yr overlap")');
    await page.goto(`${BASE}/timeline?view=documents`);
    await page.getByLabel('Find an event, reference or document').fill('Nebuchadnezzar');
    await page.waitForSelector('a[href*="/art/collection/search/321524"]');
    await page.getByRole('link', { name: 'Compare', exact: true }).click();
    await page.getByRole('link', { name: 'Did the Romans execute Jesus?' }).click();
    await page.waitForSelector('.evidence article a[href*="an-nisa/157"]');
    await page.waitForSelector('.evidence article a[href*="testimonium-flavianum-josephus"]');
    await page.getByRole('link', { name: /Find related records/ }).click();
    await page.locator('.tl-event').filter({ hasText: 'Testimonium Flavianum' }).getByRole('link', { name: 'John 19:13-18' }).click();
    await page.waitForURL('**/read/john/19/13?end=18');
  });

  await step('import a private commentary and read its range after a reload', async () => {
    const leaked = [];
    const check = request => {
      if (request.url().includes('LocalFixture') || request.postData()?.includes('LocalFixture')) leaked.push(request.url());
    };
    page.on('request', check);
    const open = async () => {
      await page.click('#v16');
      await page.locator('.tools [aria-label^="Reference for"]').click();
      await page.waitForSelector('.sheet #notes-source-about');
    };
    await page.goto(`${BASE}/read/john/3/16`);
    await open();
    await page.locator('.sheet .local-import > summary').click();
    await page.locator('.sheet .local-import input[type=file]').setInputFiles({
      name: 'LocalFixture.csv', mimeType: 'text/csv',
      buffer: Buffer.from('ref,text\nJohn 3:15-17,LocalFixture example\nJohn 3:100,invalid'),
    });
    await page.locator('.local-import').getByText('1 matched · 1 skipped').waitFor();
    await page.getByRole('button', { name: 'Save on this device' }).click();
    await page.waitForSelector('.local-note:has-text("LocalFixture example")');
    await page.reload();
    await open();
    await page.waitForSelector('.local-note:has-text("LocalFixture example")');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet', { state: 'detached' });
    page.off('request', check);
    if (leaked.length) throw new Error('A private note left the browser');
  });

  await step('export my study as a document', async () => {
    await page.goto(`${BASE}/export`);
    await page.waitForSelector('.export-doc >> text=Highlights');
    await page.waitForSelector('.export-doc >> text=For God so loved');
    if ((await page.innerText('.export-doc')).includes('LocalFixture')) throw new Error('Private notes appeared in the export');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Download (Markdown)')]);
    const path = await dl.path();
    const md = (await import('node:fs')).readFileSync(path, 'utf8');
    if (!md.startsWith('# ') || !md.includes('## Notes')) throw new Error(`export reads: ${md.slice(0, 200)}`);
  });

  // These steps create private fixtures and a second account on a fresh, disposable test instance only.
  if (first) {
    const post = async (path, data) => {
      const response = await page.request.post(BASE + '/api/v1/' + path, { data, headers: { 'x-sb': '1' } });
      if (!response.ok()) throw new Error(`Setup failed for ${path} (${response.status()})`);
      return response.json();
    };
    const button = name => page.getByRole('button', { name, exact: true });

    await step('personalize a built-in cover, reload it and restore the original', async () => {
      await go('/studies/meet-jesus');
      await button('Edit cover').click();
      await button('Dove').click();
      await page.getByLabel('Cover zoom').fill('150');
      await button('Warm').click();
      await button('Save cover').click();
      await page.waitForSelector('.cover-link [data-tone="warm"]');
      await page.reload();
      await page.waitForSelector('.cover-link [data-tone="warm"]');
      await button('Edit cover').click();
      if (await button('Dove').getAttribute('aria-pressed') !== 'true' || await page.getByLabel('Cover zoom').inputValue() !== '150') {
        throw new Error('Saved image or framing was lost');
      }
      await button('Restore default').click();
      await button('Save cover').click();
      await page.waitForSelector('.cover-link .study-cover:not([data-tone])');
    });

    await step('recover edits and block publishing after a rejected save', async () => {
      const { id } = await post('studies', { study: { format: 1, title: 'My first draft', depth: 1, promise: 'One line',
        sessions: [{ title: 'First session', blocks: [{ type: 'read', ref: 'John 3:16' }] }] } });
      const edit = `/studies/${id}/edit`;
      await go(edit);
      const title = page.locator('input[placeholder*=Walking]');
      const tags = page.locator('input[placeholder="prayer, Psalms"]');
      await page.click('summary:has-text("Learning goals")');
      const goals = page.locator('main textarea').first();
      await goals.pressSequentially('First');
      await goals.press('Enter');
      await goals.pressSequentially('Second');
      await tags.pressSequentially('faith,hope');
      if (await goals.inputValue() !== 'First\nSecond' || await tags.inputValue() !== 'faith,hope') throw new Error('List separators were lost');
      await title.fill('My revised draft');
      await go('/');
      await page.waitForSelector('.reading-hero');
      await go(edit);
      if (await title.inputValue() !== 'My revised draft') throw new Error('Draft did not survive leaving the editor');
      await tags.fill('a'.repeat(42));
      await button('3 Review').click();
      if (!await button('Publish for me').isDisabled()) throw new Error('Invalid tags did not block publishing');
      await button('1 Details').click();
      await tags.fill('faith,hope');
      const route = '**/api/v1/studies/' + id;
      const posted = [];
      const record = req => { if (req.url().endsWith('/publish')) posted.push(req.url()); };
      page.on('request', record);
      await page.route(route, req => req.request().method() === 'PUT'
        ? req.fulfill({ status: 400, json: { error: { message: 'Draft rejected' } } }) : req.continue());
      await button('3 Review').click();
      await button('Publish for me').click();
      await button('Retry save').waitFor();
      await page.unroute(route);
      if (posted.length) throw new Error('Attempted to publish a failed save');
      await button('Publish for me').click();
      await page.waitForSelector('.draft-status:has-text("Published version 1")');
      page.off('request', record);
      const published = await page.request.get(BASE + '/api/v1/studies/' + id, { headers: { 'x-sb': '1' } });
      if ((await published.json()).study.title !== 'My revised draft' || posted.length !== 1) throw new Error('The latest draft was not published once');
    });

    await step('offline sign-out keeps the next reader on KJV with their own library', async () => {
      const secondReader = 'reader' + randomBytes(6).toString('hex');
      const { password } = await post('admin/users', { username: secondReader, displayName: 'Another Reader', email: '' });
      await page.goto(BASE + '/studies');
      await page.getByText('My revised draft', { exact: true }).waitFor();
      await go('/settings');
      await button('Night').click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'night');
      await page.context().setOffline(true);
      await button('Your account').click();
      await button('Sign out').click();
      await page.waitForSelector('input[autocomplete=username]');
      await page.context().setOffline(false);
      await page.reload();
      await page.waitForSelector('input[autocomplete=username]');
      await post('auth/login', { login: secondReader, password });
      await post('me/password', { next: randomBytes(24).toString('hex') });
      await page.reload();
      await button('Skip').click();
      await page.waitForSelector('nav');
      await go('/read/john/3');
      await page.waitForSelector('.edition-btn');
      if ((await page.textContent('.edition-btn')).trim() !== 'KJV' || await page.evaluate(() => document.documentElement.dataset.theme === 'night')) {
        throw new Error('The first account’s reading preferences carried over');
      }
      await page.click('#v16');
      await page.locator('.tools [aria-label^="Reference for"]').click();
      await page.waitForSelector('.sheet #notes-source-about');
      if (await page.locator('.sheet .local-note, .sheet option[value^="local-"]').count())
        throw new Error('Another reader’s commentary carried over');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.sheet', { state: 'detached' });
      await go('/studies');
      await page.waitForSelector('.study-card');
      if (await page.getByText('My revised draft', { exact: true }).count()) throw new Error('The private study carried over');
    });
  }

  if (errors.length) throw new Error(`The page threw errors:\n${errors.join('\n')}`);
  console.log('Smoke test passed.');
} catch (e) {
  console.log('FAILED');
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await browser.close();
}

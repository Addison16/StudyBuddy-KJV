// An accessibility check of a running Study Buddy server, using axe-core in a real browser.
//
//   pnpm build && DATA_DIR=$(mktemp -d) pnpm start      # in one terminal
//   export SMOKE_USER="test$(openssl rand -hex 6)" SMOKE_PASSWORD="$(openssl rand -hex 24)"
//   node e2e/smoke.mjs && node e2e/a11y.mjs              # in another (the smoke test sets up an account)
//
// It needs Playwright with Chromium, like the smoke test. Every page is checked in all three
// themes, on a phone and on a computer, against WCAG 2.1 A and AA. It fails on any violation
// and prints what failed, where, and how to fix it. Set A11Y_ONLY=reader to check one page.
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const { SMOKE_USER: USER, SMOKE_PASSWORD: PASSWORD } = process.env;
if (!USER || !PASSWORD) throw new Error('Use the same SMOKE_USER and SMOKE_PASSWORD as the setup run. See the example at the top of this file.');
const ONLY = process.env.A11Y_ONLY;

// Each page, and an optional step that opens the part of it worth checking.
const PAGES = [
  { name: 'home', path: '/' },
  { name: 'reader', path: '/read/john/3' },
  { name: 'chapter-date', path: '/read/luke/2', open: async (p) => {
    await p.click('.chapter-date');
    await p.getByRole('dialog', { name: 'Luke 2 · Chapter date' }).waitFor();
  } },
  { name: 'verse-tools', path: '/read/john/3', open: async (p) => { await p.click('#v16'); await p.waitForSelector('.tools'); } },
  { name: 'translation-history', path: '/read/john/3', open: async (p) => {
    await p.click('.edition-btn');
    await p.getByRole('button', { name: 'About King James Version', exact: true }).click();
    const dialog = p.getByRole('dialog', { name: /Translation history/ });
    await dialog.waitFor();
    await p.waitForFunction(() => {
      const rect = document.querySelector('.translation-history')?.closest('[role="dialog"]')?.getBoundingClientRect();
      return rect && rect.top >= -1 && rect.bottom <= innerHeight + 1 && rect.left >= -1 && rect.right <= innerWidth + 1;
    });
  } },
  { name: 'online-bibles', path: '/read/john/3', open: async (p) => {
    await p.getByRole('button', { name: 'Compare online Bibles' }).click();
    await p.locator('.web-choice').first().waitFor();
    await p.locator('.personal-bible summary').click();
  } },
  { name: 'compare', path: '/read/john/3', open: async (p) => {
    await p.click('.edition-btn');
    await p.getByRole('button', { name: 'Compare', exact: true }).click();
    await p.selectOption('select[aria-labelledby="bp-compare"]', 'av1611');
    await p.click('.bible-picker >> text=Done');
    await p.waitForSelector('.compare-row.differs', { timeout: 90000 });
  }, after: async (p) => { await p.click('text=Stop comparing'); } },
  { name: 'verse-picture', path: '/read/john/3', open: async (p) => { await p.click('#v16'); if (p.viewportSize().width < 1024) await p.click('.tools >> text=More'); await p.click('.tools >> text=Picture'); await p.waitForSelector('.vp-frame canvas.ready'); } },
  { name: 'timeline', path: '/timeline?v=2014021', wait: '.tl-event.on' },
  { name: 'religion-comparison', path: '/timeline?view=religions&mode=compare&topic=islam-cross', wait: '#faith-topic' },
  { name: 'churches', path: '/timeline?view=church&branch=lutheran', wait: '.church-reading',
    open: async (p) => { await p.click('.era-guide summary'); } },
  { name: "adams", path: "/timeline?view=adams&spot=wall", wait: ".adams-image canvas" },
  { name: 'documents', path: '/timeline?view=documents', wait: '.tl-event' },
  { name: 'families', path: '/timeline?view=family&person=682', wait: '.kin-root' },
  { name: 'population', path: '/timeline?view=family&line=population', wait: '.pop-graph' },
  { name: 'world-growth', path: '/timeline?view=family&line=population', wait: '.pop-graph',
    open: async (p) => { await p.getByLabel('Compare with').selectOption('records'); await p.waitForSelector('.pop-records'); } },
  { name: 'lifespans', path: '/timeline?view=family&line=life&with=Noah', wait: '.life-row.active' },
  { name: 'ancestry', path: '/timeline?view=family&line=luke', wait: '.lineage' },
  { name: 'catalog', path: '/timeline?view=documents&catalog=1', wait: '.tl-event' },
  { name: 'evidence', path: '/timeline?view=documents&case=1', wait: '.evidence article' },
  { name: 'extended', path: '/timeline?view=bible&series=extended', wait: '.tl-event' },
  { name: 'map', path: '/map?b=GEN&c=12&p=a64f355', wait: '.place-map svg' },
  { name: 'search-topic', path: '/search?q=anxiety', wait: '.topic-card .item' },
  { name: 'search-spelling', path: '/search?q=forgivness', wait: '.did-you-mean' },
  { name: 'search', path: '/search?q=living%20water', wait: 'text=John 4:10' },
  { name: 'studies', path: '/studies' },
  { name: 'writings', path: '/studies/apocrypha', wait: '.wr-entry' },
  { name: 'comparison', path: '/studies/apocrypha/tobit?view=group', wait: '.wr-excerpt',
    open: async (p) => { await p.click('.wr-kjv summary'); await p.click('.wr-response button'); } },
  { name: 'study-reading', path: '/studies/apocrypha/rest-of-esther/10?v=5', wait: '.wr-highlight' },
  { name: 'study', path: '/studies/meet-jesus' },
  { name: 'study-material', path: '/studies/ruckman-kings', wait: 'aside[aria-label="Study material"] a' },
  { name: 'cover-editor', path: '/studies/meet-jesus', open: async (p) => {
    await p.getByRole('button', { name: 'Edit cover' }).click();
    await p.waitForSelector('.cover-presets');
  } },
  { name: 'study-documents', path: '/studies/yahweh-and-baal', open: async (p) => {
    await p.locator('summary').filter({ hasText: 'Study documents' }).click();
    await p.locator('details a[data-handout][href^="blob:"]').first().waitFor();
  } },
  // A returning reader may be on a reflection or question. Wait for the active lesson block.
  { name: 'session', path: '/studies/meet-jesus/session/1', wait: '.block .block-label' },
  { name: 'builder', path: '/studies/new' },
  { name: 'answers', path: '/answers' },
  { name: 'age-study', path: '/answers/ahaziah', wait: '.ot-reigns' },
  { name: 'ot-texts', path: '/texts/14022002', wait: '.ot-source [lang="syr"]' },
  { name: 'answer', path: '/answers/resurrection', wait: 'text=The evidence' },
  { name: 'my-study', path: '/me' },
  { name: 'progress', path: '/me/progress' },
  { name: 'practice', path: '/practice/words', wait: '.answer' },
  { name: 'settings', path: '/settings' },
  { name: 'export', path: '/export', wait: '.export-pick' },
  { name: 'admin', path: '/admin' },
].filter((p) => !ONLY || p.name === ONLY);

const THEMES = ['parchment', 'sepia', 'night'];
const SIZES = [
  { name: 'phone', viewport: { width: 390, height: 844 } },
  { name: 'computer', viewport: { width: 1280, height: 860 } },
];

const browser = await chromium.launch();
const found = new Map(); // rule id + target -> { rule, help, url, where: Set }
let checked = 0;

try {
  for (const size of SIZES) {
    const ctx = await browser.newContext({ viewport: size.viewport, reducedMotion: 'reduce', bypassCSP: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    await page.goto(BASE);
    await page.fill('input[autocomplete=username]', USER);
    await page.fill('input[autocomplete=current-password]', PASSWORD);
    await page.click('button:has-text("Sign in")');
    await page.waitForSelector('nav >> text=Read');

    for (const theme of THEMES) {
      // Choose the theme in Settings, as a reader would. That saves it to the account, so the app keeps it
      // on every page below; a theme written only to localStorage is replaced by the account's saved one.
      await page.goto(BASE + '/settings');
      // The palette changes before IndexedDB finishes writing. A navigation at
      // that instant can abort the write and restore the old theme on reload.
      const saved = page.waitForResponse(res => res.url().endsWith('/sync/push') && res.ok() &&
        res.request().postDataJSON().changes.some(c => c.collection === 'prefs' && c.data?.theme === theme));
      await page.click(`[aria-label="Theme"] button:has-text("${theme[0].toUpperCase() + theme.slice(1)}")`);
      await saved;
      await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
      for (const pg of PAGES) {
        await page.evaluate(() => {
          const key = 'sb-prefs-' + JSON.parse(localStorage.getItem('sb-me')).user.id;
          const p = JSON.parse(localStorage.getItem(key) || '{}');
          localStorage.setItem(key, JSON.stringify({ ...p, welcomed: true, hints: false }));
        });
        await page.goto(BASE + pg.path);
        await page.waitForSelector(pg.wait || 'main');
        const shown = await page.evaluate(() => document.documentElement.dataset.theme);
        if (shown !== theme) throw new Error(`${pg.name} showed the ${shown} theme while checking ${theme}`);
        // Let celebration cards and fades finish, then close any card that is showing.
        await page.waitForTimeout(400);
        for (let i = 0; i < 10 && (await page.$('.cel-go')); i++) {
          await page.click('.cel-go');
          await page.waitForTimeout(150);
        }
        if (pg.open) await pg.open(page);
        await page.waitForTimeout(300);
        await page.addScriptTag({ content: AXE });
        const result = await page.evaluate(async () =>
          // @ts-ignore axe is injected above
          window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }),
        );
        checked++;
        if (pg.after) await pg.after(page);
        for (const v of result.violations) {
          for (const n of v.nodes) {
            const key = `${v.id} ${n.target.join(' ')}`;
            if (!found.has(key)) found.set(key, { rule: v.id, help: v.help, url: v.helpUrl, summary: n.failureSummary, html: n.html.slice(0, 160), where: new Set() });
            found.get(key).where.add(`${pg.name} (${theme}, ${size.name})`);
          }
        }
      }
    }
    await ctx.close();
  }

  console.log(`Checked ${checked} page views.`);
  if (found.size) {
    for (const f of found.values()) {
      console.log(`\n✗ ${f.rule}: ${f.help}\n  ${f.html}\n  ${f.summary?.split('\n').join('\n  ')}\n  On: ${[...f.where].slice(0, 6).join(', ')}${f.where.size > 6 ? `, and ${f.where.size - 6} more` : ''}\n  ${f.url}`);
    }
    console.log(`\n${found.size} accessibility problem(s).`);
    process.exitCode = 1;
  } else {
    console.log('No accessibility problems found.');
  }
} catch (e) {
  console.log('FAILED');
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await browser.close();
}

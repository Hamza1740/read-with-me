// Phase 2/3 browser checks: OCR scan of a rendered page photo, EPUB import, review on a later day.
// Usage: npm run build && npx vite preview --port 4173 & node scripts/e2e-phase2.cjs [screenshot-dir]
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const S = (process.argv[2] ?? 'test-results') + '/';
fs.mkdirSync(S, { recursive: true });
const URL = process.env.APP_URL || 'http://localhost:4173/';

(async () => {
  const browser = await chromium.launch();
  // 1. make a "photo" of a book page: Russell text in a serif font, slightly grey paper
  const pg = await browser.newPage({ viewport: { width: 900, height: 1250 } });
  const para = fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', 'pg5827.txt'), 'utf-8')
    .split(/\r?\n\r?\n/).filter((p) => p.length > 400).slice(1, 4).map((p) => p.replace(/\s+/g, ' ')).join('</p><p>');
  await pg.setContent(`<body style="background:#efe9dc;margin:0;padding:70px 80px;font:23px/1.55 Georgia,serif;color:#222"><p>${para}</p><p style="text-align:center">12</p></body>`);
  const photo = S + 'page-photo.png';
  await pg.screenshot({ path: photo });
  await pg.close();

  const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto(URL + '#/scan');
  await page.waitForSelector('text=Scan pages');
  await page.fill('input[placeholder="The Conquest of Happiness"]', 'Scanned Russell');
  await page.fill('input[placeholder^="Chapter 1"]', 'Chapter II');
  const t0 = Date.now();
  await page.setInputFiles('input[type=file]', photo);
  await page.waitForSelector('textarea', { timeout: 120000 });
  const ocr = await page.locator('textarea').first().inputValue();
  console.log(`OCR in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${ocr.split(/\s+/).length} words:`, ocr.slice(0, 220).replace(/\n/g, ' / '));
  const src = para.replace(/<\/p><p>/g, ' ').split(/\s+/).map((w) => w.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean);
  const got = new Set(ocr.split(/\s+/).map((w) => w.toLowerCase().replace(/[^a-z]/g, '')));
  console.log('word recall vs source:', ((src.filter((w) => got.has(w)).length / src.length) * 100).toFixed(1) + '%');
  console.log('page number dropped:', !/\b12\b\s*$/.test(ocr));
  await page.screenshot({ path: S + 'p2-01-scan.png' });
  await page.click('button:has-text("Save chapter")');
  await page.waitForSelector('text=Chapters');
  console.log('scanned book:', (await page.locator('.chapter-item').first().innerText()).replace(/\n/g, ' | '));

  // 2. EPUB import through the UI
  await page.goto(URL + '#/add');
  await page.setInputFiles('input[type=file]', path.join(__dirname, '..', 'tests', 'fixtures', 'pg5827.epub'));
  await page.waitForSelector('.chapter-item', { timeout: 30000 });
  console.log('epub chapters:', await page.locator('.chapter-item').count(), '| title:', await page.locator('.topbar .title').textContent());

  // 3. tap a word, then review it two days later (fake clock)
  await page.locator('.chapter-item').nth(1).locator('a:has-text("Read")').click();
  await page.waitForSelector('.reader-text .w.u');
  const w = (await page.locator('.reader-text .w.u').first().textContent()).trim();
  await page.locator('.reader-text .w.u').first().click();
  await page.waitForSelector('.sheet');
  await page.keyboard.press('Escape');
  await page.goto(URL + '#/review');
  await page.waitForTimeout(500);
  console.log('review today:', (await page.locator('.content').innerText()).replace(/\n/g, ' ').slice(0, 60));
  await page.clock.install({ time: new Date(Date.now() + 2 * 864e5) });
  await page.reload();
  await page.waitForSelector('.flashcard', { timeout: 10000 });
  console.log('review in 2 days shows:', (await page.locator('.flash-word').textContent()), '(tapped:', w + ')');
  await page.click('.flashcard');
  await page.screenshot({ path: S + 'p2-02-review.png' });
  await page.click('button:has-text("Remembered")');
  await page.waitForTimeout(300);
  console.log('after answer:', (await page.locator('.content').innerText()).replace(/\n/g, ' ').slice(0, 80));
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => {
  console.error('FAILED', e);
  process.exit(1);
});

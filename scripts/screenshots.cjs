// Take README screenshots of the main screens (Pixel 7 size). Needs `vite preview` on :4173.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const URL = process.env.APP_URL || 'http://localhost:4173/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
  await page.goto(URL);
  await page.waitForSelector('text=Library');
  // level test as a learner who knows the 5,000 most common words
  await page.click('text=Start with the 3-minute level test');
  await page.click('button:has-text("Start")');
  const words = await page.evaluate(() => fetch('./packs/en-ur/words.json').then((r) => r.json()));
  const rank = new Map(words.map((w, i) => [w, i + 1]));
  await page.click('button:has-text("Know it")');
  await shot('02-level-test');
  for (let i = 0; i < 200; i++) {
    const w = await page.locator('.test-word').textContent({ timeout: 2000 }).catch(() => null);
    if (!w) break;
    const r = rank.get(w.trim());
    await page.click(r && r <= 5000 ? 'button:has-text("Know it")' : 'button:has-text("Don’t know")', { timeout: 2000 }).catch(() => {});
  }
  await page.waitForSelector('text=You know about');
  await shot('03-level-result');
  await page.goto(URL + '#/add');
  await page.setInputFiles('input[type=file]', path.join(__dirname, '..', 'tests', 'fixtures', 'pg5827.txt'));
  await page.waitForSelector('.chapter-item');
  await shot('04-book');
  await page.locator('.chapter-item').nth(1).locator('a:has-text("Prep")').click();
  await page.waitForSelector('.payoff');
  await page.waitForTimeout(1200);
  await shot('05-prep');
  await page.click('button:has-text("Practise")');
  await page.click('.flashcard');
  await page.waitForTimeout(600);
  await shot('06-flashcard');
  await page.goto(URL + '#/book/1');
  await page.waitForSelector('.chapter-item');
  await page.locator('.chapter-item').nth(1).locator('a:has-text("Read")').click();
  await page.waitForSelector('.reader-text .w');
  await page.waitForTimeout(1200);
  await shot('07-reader');
  const urduWord = page.locator('.reader-text .w.u, .reader-text .w.l').filter({ hasText: /^(sensation|philosopher|existence|doubt|reality)$/i }).first();
  await (await urduWord.count() ? urduWord : page.locator('.reader-text .w.u').first()).click();
  await page.waitForSelector('.sheet');
  await page.waitForTimeout(800);
  await shot('08-word-popup');
  await page.keyboard.press('Escape');
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 1200); await page.waitForTimeout(100); }
  await page.goto(URL + '#/');
  await page.waitForSelector('text=Library');
  await page.waitForTimeout(800);
  await shot('01-home');
  await page.goto(URL + '#/notebook');
  await page.waitForTimeout(800);
  await page.locator('.note-head').first().click();
  await page.waitForTimeout(600);
  await shot('09-notebook');
  await page.goto(URL + '#/stats');
  await page.waitForTimeout(1000);
  await shot('10-progress');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });

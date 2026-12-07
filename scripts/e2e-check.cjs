const { chromium, devices } = require('playwright');
// Usage: npm run build && npx vite preview --port 4173 && node scripts/e2e-check.cjs [screenshot-dir]
const S = (process.argv[2] ?? 'test-results') + '/';
require('fs').mkdirSync(S, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  await page.goto('http://localhost:4173/');
  await page.waitForSelector('text=Read With Me');
  await page.screenshot({ path: S + '01-home.png' });

  // level test: simulate a learner who knows the 5,000 most common words
  await page.click('text=Start with the 3-minute level test');
  await page.click('button:has-text("Start")');
  const words = await page.evaluate(() => fetch('./packs/en-ur/words.json').then((r) => r.json()));
  const rank = new Map(words.map((w, i) => [w, i + 1]));
  let n = 0;
  await page.screenshot({ path: S + '02-test.png' });
  while (n < 200) {
    const w = await page.locator('.test-word').textContent().catch(() => null);
    if (!w) break;
    const r = rank.get(w.trim());
    await page.click(r && r <= 5000 ? 'button:has-text("Know it")' : 'button:has-text("Don’t know")', { timeout: 3000 }).catch(() => {});
    n++;
    if (await page.locator('text=You know about').count()) break;
  }
  await page.waitForSelector('text=You know about');
  console.log('test answers:', n, 'estimate:', await page.locator('.big-number').textContent());
  await page.screenshot({ path: S + '03-result.png' });

  // import the Russell book as .txt
  await page.goto('http://localhost:4173/#/add');
  await page.setInputFiles('input[type=file]', require('path').join(__dirname, '..', 'tests', 'fixtures', 'pg5827.txt'));
  await page.waitForSelector('text=Chapters', { timeout: 30000 });
  await page.screenshot({ path: S + '04-book.png', fullPage: false });
  console.log('chapters:', await page.locator('.chapter-item').count());
  console.log('first chapter:', (await page.locator('.chapter-item').first().innerText()).replace(/\n/g, ' | '));

  // prep the first chapter
  await page.locator('.chapter-item').first().locator('a:has-text("Prep")').click();
  await page.waitForSelector('.payoff');
  await page.waitForTimeout(800);
  console.log('payoff:', (await page.locator('.payoff').innerText()).replace(/\n/g, ' '));
  await page.screenshot({ path: S + '05-prep.png' });
  await page.click('button:has-text("Practise")');
  for (let i = 0; i < 40; i++) {
    await page.locator('.flashcard').or(page.getByText('Start reading')).first().waitFor();
    if (await page.locator('text=Start reading').count()) break;
    await page.click('.flashcard');
    await page.screenshot({ path: S + '06-card.png' });
    await page.click('button:has-text("Got it")');
  }
  await page.click('text=Start reading');
  await page.waitForSelector('.reader-text');
  await page.waitForTimeout(500);
  const before = await page.locator('.reader-bar .badge').textContent();
  await page.screenshot({ path: S + '07-reader.png' });
  // tap the first underlined unknown word
  const u = page.locator('.reader-text .w.u').first();
  const word = await u.textContent();
  await u.click();
  await page.waitForSelector('.sheet');
  await page.waitForTimeout(600);
  await page.screenshot({ path: S + '08-popup.png' });
  console.log('tapped:', word, '| popup:', (await page.locator('.sheet').innerText()).replace(/\n/g, ' | ').slice(0, 300));
  await page.click('.sheet button:has-text("I know this")');
  await page.waitForTimeout(300);
  const after = await page.locator('.reader-bar .badge').textContent();
  console.log('coverage before/after I know this:', before, '->', after);
  // scroll through and leave -> session saved
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 1500); await page.waitForTimeout(150); }
  await page.goto('http://localhost:4173/#/notebook');
  await page.waitForSelector('text=Notebook');
  await page.waitForTimeout(500);
  console.log('notebook:', (await page.locator('.content').innerText()).replace(/\n/g, ' | ').slice(0, 300));
  await page.screenshot({ path: S + '09-notebook.png' });
  await page.goto('http://localhost:4173/#/stats');
  await page.waitForTimeout(800);
  console.log('stats:', (await page.locator('.stat-grid').innerText()).replace(/\n/g, ' | '));
  await page.screenshot({ path: S + '10-stats.png' });
  await page.goto('http://localhost:4173/#/settings');
  await page.waitForTimeout(500);
  await page.screenshot({ path: S + '11-settings.png' });

  // offline: service worker should serve the app and pack
  await page.goto('http://localhost:4173/');
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('text=Library', { timeout: 10000 });
  await page.goto('http://localhost:4173/#/notebook');
  await page.locator('.note-head').first().click().catch(() => {});
  await page.waitForTimeout(800);
  console.log('offline OK; notebook meaning:', (await page.locator('.note-body').first().innerText().catch(() => 'none')).replace(/\n/g, ' | ').slice(0, 200));
  await ctx.setOffline(false);
  console.log('errors:', errors.length ? errors.slice(0, 10) : 'none');
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });

// Run with node tests/tab-open.cjs [extension-directory] [samples].
const path = require('node:path');
const { chromium } = require('playwright');
const { root, mockRemote } = require('./browser-fixture.cjs');

async function measure(context, opener) {
  const opened = context.waitForEvent('page');
  const start = await opener.evaluate(() => {
    const time = performance.timeOrigin + performance.now();
    chrome.tabs.create({ active: true });
    return time;
  });
  const page = await opened;
  try {
    await page.waitForFunction(() => Number.isFinite(window.__readyFrame) &&
      performance.getEntriesByName('first-contentful-paint').length && performance.getEntriesByType('navigation')[0].loadEventEnd,
      null, { timeout: 5000 });
    return await page.evaluate(async start => {
      const elapsed = t => Math.round(performance.timeOrigin + t - start);
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      await frame();
      const ready = elapsed(window.__readyFrame);
      const entrance = document.getAnimations().filter(a => ['rise', 'soft-in'].includes(a.animationName));
      if (!entrance.length) throw Error('Missing entrance animations');
      await Promise.all(entrance.map(a => a.finished));
      await frame();
      return {
        load: elapsed(performance.getEntriesByType('navigation')[0].loadEventEnd),
        fcp: elapsed(performance.getEntriesByName('first-contentful-paint')[0].startTime),
        ready,
        settled: elapsed(performance.now())
      };
    }, start);
  } finally { await page.close(); }
}

(async () => {
  const dir = path.resolve(process.argv[2] || root);
  const count = Number(process.argv[3] || 11);
  if (!Number.isSafeInteger(count) || count < 1 || count % 2 === 0) throw Error('Use a positive odd sample count');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 },
    reducedMotion: 'no-preference',
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir]
  });
  try {
    await mockRemote(context);
    await context.addInitScript(() => {
      function check() {
        if (globalThis.YunagiFeatures?.state && document.body.classList.contains('assets-ready') &&
            document.querySelector('#searchForm')?.getBoundingClientRect().width) {
          window.__readyFrame = performance.now();
        } else requestAnimationFrame(check);
      }
      requestAnimationFrame(check);
    });
    const opener = context.pages()[0];
    await opener.goto('chrome://newtab');
    await opener.waitForFunction(() => globalThis.YunagiFeatures?.state && !document.body.classList.contains('page-enter'));
    await measure(context, opener); // Exclude the warm-up tab.
    const rows = [];
    for (let i = 0; i < count; i++) rows.push(await measure(context, opener));
    console.table(rows);
    const median = key => rows.map(row => row[key]).sort((a, b) => a - b)[Math.floor(count / 2)];
    console.log('Median ms', dir, Object.fromEntries(Object.keys(rows[0]).map(key => [key, median(key)])));
  } finally { await context.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

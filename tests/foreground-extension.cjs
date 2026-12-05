const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { root, mockRemote } = require('./browser-fixture.cjs');

(async () => {
  const artifacts = path.join(root, '.test-artifacts'); fs.mkdirSync(artifacts, { recursive: true });
  const profile = fs.mkdtempSync(path.join(artifacts, 'foreground-profile-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce',
    args: ['--disable-extensions-except=' + root, '--load-extension=' + root]
  });
  const errors = [];
  const ready = async page => {
    await page.waitForFunction(() => globalThis.YunagiFeatures?.state && document.body.classList.contains('assets-ready'));
    await page.evaluate(() => saveQueue);
  };
  try {
    await mockRemote(context);
    const a = context.pages()[0] || await context.newPage(); a.on('pageerror', error => errors.push(error.message));
    await a.goto('chrome://newtab'); await ready(a);
    const id = await a.evaluate(() => chrome.runtime.id), url = `chrome-extension://${id}/newtab.html`;
    const b = await context.newPage(); b.on('pageerror', error => errors.push(error.message)); await b.goto(url); await ready(b);
    const foreground = await a.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 40; canvas.height = 30;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#4b6a75'; ctx.fillRect(20, 0, 20, 30);
      return canvas.toDataURL('image/png');
    });
    await a.evaluate(async foreground => { await commitMediaSettings({ customForeground: foreground, foregroundEnabled: true }, 'test'); }, foreground);
    await b.waitForFunction(foreground => settings.customForeground === foreground && settings.foregroundEnabled, foreground);
    await a.reload(); await ready(a);
    assert.equal(await a.evaluate(() => settings.customForeground), foreground, 'native storage keeps image across reload');
    assert.equal(await a.evaluate(() => settings.foregroundEnabled), true);
    await a.evaluate(async () => { settings.foregroundBehindWidgets = ['weather', 'clock']; await saveSettings(); });
    await b.waitForFunction(() => settings.foregroundBehindWidgets.join(',') === 'weather,clock');
    await a.evaluate(async () => { settings.foregroundEnabled = false; await saveSettings(); });
    await b.waitForFunction(() => !settings.foregroundEnabled);
    await b.reload(); await ready(b);
    assert.equal(await b.evaluate(() => settings.customForeground), foreground, 'disabled image survives reload');
    assert.equal(await b.locator('#wallpaperForeground').isVisible(), false);
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'work' }));
    await b.waitForFunction(() => settings.activeProfileId === 'work');
    assert.equal(await a.evaluate(() => settings.customForeground), '', 'a new profile starts without foreground media');
    assert.equal(await a.evaluate(async () => (await chrome.storage.local.get('yunagiProfile:personal:foreground'))['yunagiProfile:personal:foreground']), foreground, 'profile image lives in a separate media record');
    assert.equal(await a.evaluate(async () => Object.hasOwn((await chrome.storage.local.get('yunagiProfile:personal'))['yunagiProfile:personal'], 'customForeground')), false, 'ordinary profile archives contain no foreground bytes');
    const backup = await a.evaluate(() => YunagiProfiles.exportWorkspace());
    assert.equal(backup.profileArchives.find(item => item.id === 'personal').settings.customForeground, foreground, 'backup includes inactive media');
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' }));
    await b.waitForFunction(() => settings.activeProfileId === 'personal');
    assert.equal(await a.evaluate(() => settings.customForeground), foreground);
    assert.equal(await a.evaluate(() => settings.foregroundEnabled), false, 'profile switch preserves disabled media');
    assert.deepEqual(await a.evaluate(() => settings.foregroundBehindWidgets), ['weather', 'clock']);
    await a.evaluate(() => YunagiProfiles.change('create', { name: 'Depth copy' }));
    const copyId = await a.evaluate(() => settings.profiles.at(-1).id);
    await a.evaluate(id => YunagiProfiles.change('switch', { id }), copyId);
    assert.equal(await a.evaluate(() => settings.customForeground), foreground, 'copy carries foreground media');
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'work' }));
    await a.evaluate(id => YunagiProfiles.change('delete', { id }), copyId);
    assert.equal(await a.evaluate(async id => Object.hasOwn(await chrome.storage.local.get(`yunagiProfile:${id}:foreground`), `yunagiProfile:${id}:foreground`), copyId), false, 'deleting a profile removes its foreground bytes');
    await a.evaluate(async backup => { await YunagiProfiles.restore(backup.settings, backup.profileArchives); await YunagiProfiles.reload(); }, backup);
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' }));
    await b.waitForFunction(() => settings.activeProfileId === 'personal' && settings.customForeground);
    assert.equal(await a.evaluate(() => settings.customForeground), foreground, 'restoring a backup recovers inactive foreground media');
    assert.deepEqual(await a.evaluate(() => settings.foregroundBehindWidgets), ['weather', 'clock']);
    assert.equal(await a.evaluate(() => settings.foregroundEnabled), false);
    await a.evaluate(async () => { await commitMediaSettings({ customForeground: '', foregroundEnabled: false }, 'test'); });
    await b.waitForFunction(() => settings.customForeground === '');
    await a.reload(); await ready(a);
    assert.equal(await a.evaluate(() => settings.customForeground), '', 'clearing persists across native reload');
    assert.deepEqual(errors, []);
    console.log('PASS: native foreground persistence, two-tab sync, disabled media, profile isolation/copy/delete, separate media archives and backup restore');
  } finally { await context.close(); fs.rmSync(profile, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { root, mockRemote } = require('./browser-fixture.cjs');

(async () => {
  const artifacts = path.join(root, '.test-artifacts'); fs.mkdirSync(artifacts, { recursive: true });
  const profile = fs.mkdtempSync(path.join(artifacts, 'game2048-profile-'));
  const options = { channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', args: ['--disable-extensions-except=' + root, '--load-extension=' + root] };
  const context = await chromium.launchPersistentContext(profile, options), errors = [];
  const ready = async page => {
    await page.waitForFunction(() => globalThis.Yunagi2048 && globalThis.Yunagi2048Core && globalThis.YunagiFeatures?.state && document.body.classList.contains('assets-ready'));
    await page.evaluate(() => saveQueue);
  };
  const idle = async page => { await page.waitForFunction(() => !Yunagi2048.busy); await page.evaluate(() => saveQueue); };
  const state = page => page.evaluate(() => structuredClone(settings.game2048));
  try {
    await mockRemote(context);
    const a = context.pages()[0] || await context.newPage(); a.on('pageerror', error => errors.push(error.message));
    await a.goto('chrome://newtab'); await ready(a);
    const id = await a.evaluate(() => chrome.runtime.id), url = `chrome-extension://${id}/newtab.html`;
    const b = await context.newPage(); b.on('pageerror', error => errors.push(error.message)); await b.goto(url); await ready(b);
    await a.evaluate(async () => {
      settings.game2048 = Yunagi2048Core.normalize({ version: 1, board: [2, 2, ...Array(14).fill(0)], score: 12, best: 64, continued: false, undo: null });
      await saveSettings(); Yunagi2048.settingsChanged(['game2048']);
    });
    await b.waitForFunction(() => settings.game2048.score === 12);
    await a.click('#open2048'); await idle(a); await b.click('#open2048'); await idle(b);
    await a.keyboard.press('ArrowLeft'); await idle(a);
    const personal = await state(a); assert.equal(personal.score, 16);
    await b.waitForFunction(() => settings.game2048.score === 16);
    assert.deepEqual(await state(b), personal, 'native storage events synchronize the complete open game');
    assert.equal(await b.locator('#game2048Score').innerText(), '16', 'an already open second dialog redraws remote moves');
    await a.reload(); await ready(a);
    assert.deepEqual(await state(a), personal, 'the board, score, best and undo survive a real extension reload');
    await a.click('#open2048'); await idle(a); await a.click('#game2048Undo'); await idle(a);
    const undone = await state(a); assert.deepEqual(undone.board, [2, 2, ...Array(14).fill(0)]);
    assert.equal(undone.score, 12); assert.equal(undone.best, 64);
    await b.waitForFunction(() => settings.game2048.score === 12);

    // Keep an old record dirty in one tab while another tab sets a new record.
    // Its later save must preserve the highest native-storage record.
    await b.evaluate(() => { settings.game2048 = { ...settings.game2048, best: 32 }; });
    await a.evaluate(() => { settings.game2048 = { ...settings.game2048, best: 1024 }; return saveSettings(); });
    assert.equal((await state(b)).best, 32, 'the second tab still holds its unsaved old record');
    await b.evaluate(() => saveSettings());
    await a.waitForFunction(() => settings.game2048.best === 1024);
    await b.waitForFunction(() => settings.game2048.best === 1024);
    undone.best = 1024;
    assert.deepEqual(await state(a), undone, 'a stale save cannot lower the record');
    assert.equal(await a.evaluate(async () => (await chrome.storage.local.get('game2048')).game2048.best), 1024);

    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'work' }));
    await b.waitForFunction(() => settings.activeProfileId === 'work');
    assert.equal((await state(a)).score, 0, 'a fresh profile starts with an independent game');
    await a.evaluate(async () => {
      settings.game2048 = Yunagi2048Core.normalize({ version: 1, board: [8, 8, ...Array(14).fill(0)], score: 100, best: 200, continued: false, undo: null });
      await saveSettings(); Yunagi2048.settingsChanged(['game2048']);
    });
    const work = await state(a);
    const backup = await a.evaluate(() => YunagiProfiles.exportWorkspace());
    assert.deepEqual(backup.settings.game2048, work);
    assert.deepEqual(backup.profileArchives.find(archive => archive.id === 'personal').settings.game2048, undone, 'backups include inactive profile games');
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' }));
    await b.waitForFunction(() => settings.activeProfileId === 'personal');
    assert.deepEqual(await state(a), undone, 'profile round-trip restores the original board');
    await a.evaluate(() => YunagiProfiles.change('create', { name: 'Game copy' }));
    const copyId = await a.evaluate(() => settings.profiles.at(-1).id);
    await a.evaluate(id => YunagiProfiles.change('switch', { id }), copyId);
    assert.deepEqual(await state(a), undone, 'creating a profile copies its current game');
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'work' }));
    assert.deepEqual(await state(a), work);
    await a.evaluate(async backup => { await YunagiProfiles.restore(backup.settings, backup.profileArchives); await YunagiProfiles.reload(); }, backup);
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' }));
    await b.waitForFunction(() => settings.activeProfileId === 'personal');
    assert.deepEqual(await state(a), undone, 'backup restore retains board, record and one-step undo');
    await b.reload(); await ready(b); assert.deepEqual(await state(b), undone);
    assert.equal(await b.locator('#game2048Dialog').evaluate(node => node.open), false, 'reload resumes data without unexpectedly opening the game');
    assert.deepEqual(errors, []);
    console.log('PASS: native 2048 two-tab state/UI sync, full reload and undo, independent profiles, copying, and backup/restore');
  } finally { await context.close(); fs.rmSync(profile, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });

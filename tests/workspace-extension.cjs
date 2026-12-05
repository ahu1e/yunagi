const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { root, mockRemote } = require('./browser-fixture.cjs');

(async () => {
  const artifacts = path.join(root, '.test-artifacts'); fs.mkdirSync(artifacts, { recursive: true });
  const profile = fs.mkdtempSync(path.join(artifacts, 'tracker-profile-'));
  const options = { channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', args: ['--disable-extensions-except=' + root, '--load-extension=' + root] };
  let context = await chromium.launchPersistentContext(profile, options);
  const errors = [];
  const ready = async page => { page.on('pageerror', error => errors.push(error.message)); await page.waitForFunction(() => globalThis.YunagiFeatures?.state && document.body.classList.contains('assets-ready')); await page.evaluate(() => saveQueue); };
  try {
    await mockRemote(context);
    const a = context.pages()[0] || await context.newPage(); await a.goto('chrome://newtab'); await ready(a);
    const id = await a.evaluate(() => chrome.runtime.id), url = `chrome-extension://${id}/newtab.html`;
    const b = await context.newPage(); await b.goto(url); await ready(b);
    const toolbarHeight = (await a.locator('[data-layout-item="tools"]').boundingBox()).height;
    await a.click('#toggleLayoutEdit');
    await a.locator('[data-layout-item="tools"] .layout-drag-handle').focus();
    await a.keyboard.press('ArrowLeft'); await a.keyboard.press('Shift+ArrowRight');
    await a.click('#finishLayoutEdit'); await a.evaluate(() => saveQueue);
    const toolsLayout = await a.evaluate(() => structuredClone(settings.widgetLayout.tools));
    await a.reload(); await ready(a);
    assert.deepEqual(await a.evaluate(() => settings.widgetLayout.tools), toolsLayout, 'toolbar position and size survive extension tab reload');
    assert.equal((await a.locator('[data-layout-item="tools"]').boundingBox()).height, toolbarHeight, 'the compact toolbar survives extension tab reload');
    // A wide and medium tab save geometry under the same native storage lock.
    await b.setViewportSize({width:800,height:720});
    await b.waitForFunction(()=>document.querySelector('#layoutWindowLabel').textContent.startsWith('Среднее'));
    for (const page of [a,b]) { await page.click('#toggleLayoutEdit'); await page.evaluate(()=>saveQueue); }
    await a.waitForFunction(()=>settings.layoutWorkspace.variants.medium);
    await a.evaluate(()=>{window.__layoutLock=navigator.locks.request('yunagi-settings',()=>new Promise(resolve=>{window.__releaseLayout=resolve;}));});
    await a.waitForFunction(()=>typeof __releaseLayout==='function');
    const layoutWrites=[a.evaluate(()=>{settings.widgetLayout.weather.x=3;return saveSettings();}),b.evaluate(()=>{settings.widgetLayout.weather.x=7;return saveSettings();})];
    await a.waitForFunction(async()=>(await navigator.locks.query()).pending.filter(lock=>lock.name==='yunagi-settings').length===2);
    await a.evaluate(()=>__releaseLayout()); assert.deepEqual(await Promise.all(layoutWrites),[true,true]);
    for (const page of [a,b]) { await page.click('#finishLayoutEdit'); await page.evaluate(()=>saveQueue); }
    const layouts=await a.evaluate(async()=>(await chrome.storage.local.get('layoutWorkspace')).layoutWorkspace);
    assert.equal(layouts.variants.wide.widgetLayout.weather.x,3); assert.equal(layouts.variants.medium.widgetLayout.weather.x,7);
    assert.ok(layouts.history.some(point=>point.bucket==='wide') && layouts.history.some(point=>point.bucket==='medium'));
    await Promise.all([a,b].map(async page=>{await page.reload();await ready(page);}));
    assert.equal(await a.evaluate(()=>settings.widgetLayout.weather.x),3,'wide geometry survives another window saving and reloading');
    assert.equal(await b.evaluate(()=>settings.widgetLayout.weather.x),7,'medium geometry survives another window saving and reloading');
    // Switching is queued first; the second tab's old-profile edit must go to its archive.
    await a.evaluate(() => { window.__heldLock = navigator.locks.request('yunagi-settings', () => new Promise(resolve => { window.__releaseLock = resolve; })); });
    await a.waitForFunction(() => typeof __releaseLock === 'function');
    const switching = a.evaluate(() => YunagiProfiles.change('switch', { id: 'work' }));
    await a.waitForFunction(async () => (await navigator.locks.query()).pending.filter(l => l.name === 'yunagi-settings').length === 1);
    const late = b.evaluate(() => { settings.focusNote = 'Personal late write'; return saveSettings(); });
    await a.waitForFunction(async () => (await navigator.locks.query()).pending.filter(l => l.name === 'yunagi-settings').length === 2);
    await a.evaluate(() => __releaseLock()); await Promise.all([switching, late]);
    for (const page of [a, b]) await page.waitForFunction(() => settings.activeProfileId === 'work' && settings.focusNote === '');
    assert.equal(await a.evaluate(async () => (await YunagiProfiles.snapshot('personal')).focusNote), 'Personal late write');
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' }));
    await b.waitForFunction(() => settings.activeProfileId === 'personal' && settings.focusNote === 'Personal late write');
    assert.equal(await a.evaluate(()=>settings.widgetLayout.weather.x),3,'profile archives preserve wide geometry');
    assert.equal(await b.evaluate(()=>settings.widgetLayout.weather.x),7,'profile archives preserve medium geometry');
    await b.evaluate(() => { settings.focusNote = 'Debounced personal note'; focusNoteSaveTimer = setTimeout(() => saveSettings(), 60000); });
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'work' }));
    await b.waitForFunction(() => settings.activeProfileId === 'work' && settings.focusNote === '');
    assert.equal(await a.evaluate(async () => (await YunagiProfiles.snapshot('personal')).focusNote), 'Debounced personal note', 'a remote switch flushes unsaved keystrokes into their original profile');
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' }));
    await a.evaluate(async () => { settings.hasCustomVideo = true; settings.customVideo = 'data:video/webm;base64,AA=='; settings.videoEnabled = false; await saveSettings({ includeMedia: true }); });
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'work' }));
    await a.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' }));
    assert.equal(await a.evaluate(async () => (await chrome.storage.local.get('customVideo')).customVideo), 'data:video/webm;base64,AA==', 'disabled media survives profile round-trip');
    await a.evaluate(async () => { settings.customVideo = ''; settings.hasCustomVideo = false; await saveSettings({ includeMedia: true }); });

    const starts = await Promise.all([a, b].map(page => page.evaluate(async () => {
      try { const state = await YunagiFeatures.request({ type: 'start', mode: 'stopwatch', label: 'Shared stopwatch', profileId: 'personal', profileName: 'Personal' }); return { ok: true, id: state.timer.id }; }
      catch (error) { return { ok: false, error: error.message }; }
    })));
    assert.equal(starts.filter(s => s.ok).length, 1, 'worker serializes simultaneous starts');
    const timerId = starts.find(s => s.ok).id;
    for (const page of [a, b]) await page.waitForFunction(id => YunagiFeatures.state.timer?.id === id, timerId);
    await b.evaluate(() => YunagiFeatures.request({ type: 'pause', timerId: YunagiFeatures.state.timer.id }));
    await a.waitForFunction(() => YunagiFeatures.state.timer?.status === 'paused');
    await a.reload(); await ready(a);
    assert.equal(await a.evaluate(() => YunagiFeatures.state.timer.status), 'paused');
    await a.evaluate(() => YunagiFeatures.request({ type: 'resume', timerId: YunagiFeatures.state.timer.id }));
    await b.waitForFunction(() => YunagiFeatures.state.timer.status === 'running');
    await a.evaluate(() => YunagiFeatures.request({ type: 'discard', timerId: YunagiFeatures.state.timer.id }));

    // Seed a one-minute countdown with one second remaining, then close every extension tab.
    const deadline = await a.evaluate(async () => {
      const state = await YunagiFeatures.request({ type: 'start', mode: 'countdown', minutes: 1, label: 'Background deadline', profileId: 'work', profileName: 'Work' });
      const now = Date.now(); state.timer.startedAt = now - 59000; state.timer.runStartedAt = now;
      state.timer.elapsedMs = 59000; state.timer.deadline = now + 1000; state.timer.segments = [{ start: now - 59000, end: now }];
      state.revision++; await chrome.storage.local.set({ yunagiTracker: state }); await YunagiFeatures.request(); return state.timer.deadline;
    });
    const blank = await context.newPage(); await blank.goto('about:blank');
    await Promise.all([a.close(), b.close()]);
    await new Promise(resolve => setTimeout(resolve, 1800));
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const afterAlarm = await worker.evaluate(async () => (await chrome.storage.local.get('yunagiTracker')).yunagiTracker);
    assert.equal(afterAlarm.timer, null, 'chrome.alarms records completion with no open extension page');
    assert.equal(afterAlarm.sessions.filter(s => s.label === 'Background deadline').length, 1);
    const completed = afterAlarm.sessions.find(s => s.label === 'Background deadline');
    assert.equal(completed.endedAt, deadline); assert.equal(completed.durationMs, 60000);
    const reopened = await context.newPage(); await reopened.goto(url); await ready(reopened);
    assert.equal(await reopened.evaluate(() => YunagiFeatures.state.sessions.filter(s => s.label === 'Background deadline').length), 1);
    const resumed = await reopened.evaluate(() => YunagiFeatures.request({ type: 'start', mode: 'stopwatch', label: 'Browser restart', profileId: 'work', profileName: 'Work' }));
    await context.close();
    context = await chromium.launchPersistentContext(profile, options); await mockRemote(context);
    const restored = context.pages()[0] || await context.newPage(); await restored.goto(url); await ready(restored);
    assert.equal(await restored.evaluate(() => YunagiFeatures.state.timer.id), resumed.timer.id);
    assert.equal(await restored.evaluate(() => YunagiFeatures.state.timer.status), 'running');
    assert.ok(await restored.evaluate(() => YunagiTracker.elapsed(YunagiFeatures.state.timer) > 0));
    assert.equal(await restored.evaluate(() => YunagiFeatures.ambient.playing), false, 'sound does not restart with the browser');
    assert.deepEqual(errors, []);
    console.log('PASS: native profiles late-write isolation/media, shared MV3 timer races, pause/reload, alarms without tabs and full browser restart');
  } finally { await context.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

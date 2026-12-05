const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const { root, mockRemote } = require('./browser-fixture.cjs');

(async () => {
  const artifacts = path.join(root, '.test-artifacts'); fs.mkdirSync(artifacts, { recursive: true });
  const target = fs.mkdtempSync(path.join(artifacts, 'upgrade-extension-'));
  const files = ['manifest.json', 'newtab.html', 'newtab.js', 'background.js', 'tracker-core.js', 'profiles.js', 'ambient-audio.js', 'workspace-ui.js', 'snow-drifts.js', 'liquid-glass.js', 'styles.css', 'workspace.css', 'Image.webp'];
  for (const file of files) fs.copyFileSync(path.join(root, file), path.join(target, file));
  fs.cpSync(path.join(root, 'assets'), path.join(target, 'assets'), { recursive: true });
  const current = JSON.parse(fs.readFileSync(path.join(target, 'manifest.json'), 'utf8'));
  assert.ok(fs.existsSync(path.join(target, current.background.service_worker)), 'upgrade fixture includes the declared background script');
  const legacy = { ...current, version: '2.0.8', permissions: current.permissions.filter(p => p !== 'alarms') };
  delete legacy.background; delete legacy.optional_permissions;
  fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(legacy));
  const profile = fs.mkdtempSync(path.join(artifacts, 'upgrade-profile-'));
  const options = {
    channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce',
    args: ['--disable-extensions-except=' + target, '--load-extension=' + target]
  };
  let context = await chromium.launchPersistentContext(profile, options);
  const errors = [];
  const ready = async p => { p.on('pageerror', e => errors.push(e.message)); await p.waitForFunction(() => globalThis.YunagiFeatures?.state && document.body.classList.contains('assets-ready')); };
  try {
    await mockRemote(context);
    const a = context.pages()[0]; await a.goto('chrome://newtab'); await ready(a);
    const id = await a.evaluate(() => chrome.runtime.id), url = `chrome-extension://${id}/newtab.html`;
    assert.equal(await a.evaluate(() => chrome.runtime.getManifest().version), '2.0.8');
    await a.click('#openTracker');
    assert.equal(await a.locator('#trackerConnectionNotice').isVisible(), true);
    assert.equal(await a.locator('#trackerNotify').isDisabled(), true);
    await a.click('[data-timer-mode="countdown"]'); await a.fill('#trackerLabel', 'Survives extension upgrade'); await a.fill('#trackerMinutes', '5'); await a.click('#trackerStart');
    await a.waitForFunction(() => YunagiFeatures.state.timer?.status === 'running');
    const timerId = await a.evaluate(() => YunagiFeatures.state.timer.id);
    const b = await context.newPage(); await b.goto(url); await ready(b);
    assert.equal(await b.evaluate(() => YunagiFeatures.state.timer.id), timerId, 'old manifest tabs still share one timer');
    await b.evaluate(() => YunagiFeatures.request({ type: 'pause', timerId: YunagiFeatures.state.timer.id }));
    await a.waitForFunction(() => YunagiFeatures.state.timer.status === 'paused');
    await a.evaluate(() => YunagiFeatures.request({ type: 'resume', timerId: YunagiFeatures.state.timer.id }));
    await a.screenshot({ path: path.join(artifacts, 'tracker-upgrade-warning.png') });
    // The recovery action opens Chrome's own extension card without interrupting the active timer.
    fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(current));
    const opened = context.waitForEvent('page'); await a.locator('#trackerReloadExtension').click();
    const manager = await opened; await manager.waitForURL('chrome://extensions/?id=' + id);
    assert.equal(await a.evaluate(() => YunagiFeatures.state.timer.id), timerId);
    // A fresh browser loads the updated manifest, as after Chrome's extension update/reload.
    await context.close(); context = await chromium.launchPersistentContext(profile, options); await mockRemote(context);
    const probe = await context.newPage(); await probe.goto('chrome://extensions');
    let registration = [];
    for (let attempt = 0; attempt < 60; attempt++) {
      registration = await probe.evaluate(() => new Promise(resolve => chrome.developerPrivate.getExtensionsInfo({includeDisabled:true,includeTerminated:true}, entries => resolve(entries.filter(info => info.name.includes('yunagi')).map(info => ({id:info.id,version:info.version,state:info.state,path:info.path}))))));
      if (registration.some(info => info.id === id && info.version === current.version && info.state === 'ENABLED')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(registration.some(info => info.id === id && info.version === current.version && info.state === 'ENABLED'), JSON.stringify({original:id,registration}));
    const restored = context.pages()[0] || await context.newPage(); await restored.goto(url); await ready(restored);
    assert.equal(await restored.evaluate(() => chrome.runtime.getManifest().version), current.version);
    assert.equal(await restored.evaluate(() => YunagiFeatures.state.timer.id), timerId);
    assert.equal(await restored.locator('#trackerConnectionNotice').isVisible(), false, 'background connection recovers after reloading the manifest');
    assert.ok(await restored.evaluate(async () => (await chrome.alarms.get('yunagi-tracker-deadline')).scheduledTime > Date.now()));
    assert.equal(await restored.evaluate(() => YunagiFeatures.state.sessions.length), 0, 'upgrade never duplicates the active session');
    assert.deepEqual(errors, []);
    console.log('PASS: cached 2.0.8 manifest, shared fallback timer, recovery card, updated manifest, worker reconnection and preserved deadline');
  } finally { await context.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createBrowserFixture, root } = require('./browser-fixture.cjs');

(async () => {
  const fixture = await createBrowserFixture();
  const { page, context, errors, settle } = fixture;
  const artifacts = path.join(root, '.test-artifacts'); fs.mkdirSync(artifacts, { recursive: true });
  const closed = async () => { await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.workspace-dialog[open]')); };
  const profile = async id => { await page.selectOption('#profileSwitcher', id); await page.waitForFunction(id => settings.activeProfileId === id && !document.querySelector('#profileSwitcher').disabled, id); };
  try {
    await page.waitForFunction(() => YunagiFeatures.state);
    assert.equal(await page.evaluate(() => YunagiFeatures.ambient.context), undefined, 'no autoplay context');
    assert.equal(await page.locator('#profileSwitcher option').count(), 4);
    await page.keyboard.press('Control+k');
    assert.equal(await page.locator('#commandDialog').evaluate(d => d.open), true);
    await page.fill('#commandSearch', 'задача Ship release'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => settings.focusTasks.some(t => t.text === 'Ship release'));
    const taskId = await page.evaluate(() => settings.focusTasks[0].id);
    await page.keyboard.press('Control+k'); await page.fill('#commandSearch', 'Ship release');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('command-result')), true);
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#trackerTask'), taskId);
    await page.click('[data-timer-mode="stopwatch"]'); await page.fill('#trackerProject', 'Yunagi'); await page.click('#trackerStart');
    await page.waitForFunction(() => YunagiFeatures.state.timer?.status === 'running');
    const timerId = await page.evaluate(() => YunagiFeatures.state.timer.id);
    await page.click('#trackerPause'); await page.waitForFunction(() => YunagiFeatures.state.timer?.status === 'paused');
    const paused = await page.evaluate(() => YunagiTracker.elapsed(YunagiFeatures.state.timer));
    assert.equal(await page.evaluate(() => YunagiTracker.elapsed(YunagiFeatures.state.timer, Date.now() + 600000)), paused);
    await page.click('#trackerStart'); await page.waitForFunction(() => YunagiFeatures.state.timer.status === 'running');
    await closed();
    await page.evaluate(async () => { settings.focusNote = 'Personal intention'; await saveSettings(); });
    await profile('work');
    assert.equal(await page.evaluate(() => settings.focusNote), '');
    assert.equal(await page.evaluate(() => settings.focusTasks.length), 0);
    assert.equal(await page.evaluate(() => YunagiFeatures.state.timer.id), timerId);
    assert.equal(await page.evaluate(() => YunagiFeatures.state.timer.profileId), 'personal', 'profile switch never reassigns a live session');
    await page.evaluate(async () => { settings.focusNote = 'Work intention'; await saveSettings(); });
    await profile('personal');
    assert.equal(await page.evaluate(() => settings.focusNote), 'Personal intention');
    assert.equal(await page.evaluate(() => settings.focusTasks[0].id), taskId);
    await page.click('#openTracker'); await page.click('#trackerFinish');
    await page.waitForFunction(() => !YunagiFeatures.state.timer && YunagiFeatures.state.sessions.length === 1);
    assert.equal(await page.evaluate(() => YunagiFeatures.state.sessions[0].taskId), taskId);
    await closed();
    await page.click('#manageProfiles'); await page.fill('#newProfileName', 'Copied workspace'); await page.click('#createProfileForm button');
    await page.waitForFunction(() => settings.profiles.length === 5);
    const copyId = await page.evaluate(() => settings.profiles.at(-1).id);
    await closed(); await profile(copyId);
    assert.equal(await page.evaluate(() => settings.focusNote), 'Personal intention');
    await profile('work');
    await page.click('#manageProfiles');
    const copy = page.locator('.profile-card').filter({ hasText: 'Copied workspace' }); await copy.locator('summary').click();
    await copy.locator('input').fill('Renamed workspace'); await copy.getByRole('button', { name: 'Сохранить название' }).click();
    await page.waitForFunction(() => settings.profiles.at(-1).name === 'Renamed workspace');
    const renamed = page.locator('.profile-card').filter({ hasText: 'Renamed workspace' }); await renamed.locator('summary').click();
    page.once('dialog', d => d.accept()); await renamed.getByRole('button', { name: 'Удалить профиль' }).click();
    await page.waitForFunction(() => settings.profiles.length === 4); await closed();

    await page.click('#openTracker'); await page.click('[data-tracker-view="history"]');
    assert.match(await page.textContent('#historyCount'), /^0 /, 'history defaults to current profile');
    await page.selectOption('#historyScope', 'all'); assert.equal(await page.locator('.session-row').count(), 1);
    await page.selectOption('#historyScope', 'current'); await page.click('#addManualSession');
    await page.fill('#sessionLabel', '=Manual review'); await page.fill('#sessionProject', 'Yunagi'); await page.fill('#sessionNote', '<img src=x onerror=alert(1)>');
    await page.click('#sessionEditor button[type="submit"]');
    await page.waitForFunction(() => YunagiFeatures.state.sessions.length === 2 && document.querySelector('#sessionEditor').hidden);
    assert.equal(await page.locator('#trackerHistory img').count(), 0, 'history uses text, not HTML');
    await page.locator('.session-row').getByRole('button', { name: 'Изменить сессию =Manual review' }).click();
    await page.fill('#sessionMinutes', '30'); await page.click('#sessionEditor button[type="submit"]');
    await page.waitForFunction(() => YunagiFeatures.state.sessions.some(s => s.durationMs === 1800000));
    const csvPromise = page.waitForEvent('download'); await page.click('#exportTrackerCsv');
    const csvDownload = await csvPromise, csv = fs.readFileSync(await csvDownload.path(), 'utf8');
    assert.ok(csv.includes("'=Manual review"));
    await page.fill('#historySearch', 'missing'); assert.equal(await page.locator('.session-row').count(), 0); await page.fill('#historySearch', '');
    await page.click('[data-tracker-view="stats"]');
    assert.equal(await page.textContent('#statsToday'), '30 мин');
    assert.equal(await page.locator('#trackerWeekChart rect').count(), 7);
    assert.equal(await page.evaluate(async () => {
      const selectors = ['#trackerWeekChart rect', '#trackerPill', 'title', '#trackerDisplay'];
      const nodes = selectors.map(selector => document.querySelector(selector).firstChild);
      await new Promise(resolve => setTimeout(resolve, 1200));
      return nodes.every(node => node.isConnected);
    }), true, 'idle tracker keeps chart, title and clock nodes intact');
    assert.ok((await page.textContent('#trackerProjectStats')).includes('Yunagi'));
    await page.screenshot({ path: path.join(artifacts, 'workspace-statistics.png') });
    await page.click('[data-tracker-view="timer"]'); await page.locator('.tracker-preferences summary').click();
    await page.fill('#prefWork', '35'); await page.fill('#prefGoal', '90'); await page.click('#trackerPrefsForm button');
    await page.waitForFunction(() => YunagiFeatures.state.prefs.work === 35);
    await page.click('[data-timer-mode="countdown"]'); await page.fill('#trackerMinutes', '12');
    assert.equal(await page.textContent('#trackerDisplay'), '12:00');
    await page.click('#trackerStart'); await page.waitForFunction(() => YunagiFeatures.state.timer?.mode === 'countdown');
    page.once('dialog', d => d.accept()); await page.click('#trackerDiscard'); await page.waitForFunction(() => !YunagiFeatures.state.timer);
    await closed();

    await page.click('#openSounds'); await page.click('#ambientPlay');
    await page.waitForFunction(() => YunagiFeatures.ambient.playing);
    for (const scene of ['forest', 'cafe', 'wind', 'rain']) {
      await page.click(`[data-sound="${scene}"]`); await page.waitForFunction(scene => YunagiFeatures.ambient.playing && YunagiFeatures.ambient.scene === scene, scene);
      assert.equal(await page.evaluate(() => YunagiFeatures.ambient.context.state), 'running');
    }
    await page.locator('#ambientVolume').fill('0');
    assert.equal(await page.evaluate(() => settings.ambientVolume), 0);
    await page.selectOption('#ambientSleep', '15'); assert.ok(await page.evaluate(() => YunagiFeatures.ambient.endsAt > Date.now()));
    await page.selectOption('#ambientSleep', '0'); assert.equal(await page.evaluate(() => YunagiFeatures.ambient.endsAt), 0);
    await page.screenshot({ path: path.join(artifacts, 'workspace-sounds.png') });
    const b = await context.newPage(); b.on('pageerror', error => errors.push(error.message)); await b.goto(fixture.base + '/newtab.html');
    await b.waitForFunction(() => YunagiFeatures.state); await b.click('#openSounds'); await b.click('#ambientPlay');
    await page.waitForFunction(() => !YunagiFeatures.ambient.playing);
    await b.close();
    await closed();

    const backupPromise = page.waitForEvent('download'); await page.evaluate(() => performExportSettingsBackup());
    const backupDownload = await backupPromise, backup = JSON.parse(fs.readFileSync(await backupDownload.path(), 'utf8'));
    assert.equal(backup.version, 2); assert.equal(backup.profileArchives.length, 3); assert.equal(backup.tracker.sessions.length, 2);
    await page.evaluate(async () => { settings.focusNote = 'Changed'; await saveSettings(); });
    await page.evaluate(() => openDrawer('data'));
    await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await page.waitForFunction(() => settings.focusNote === 'Work intention');
    await page.evaluate(() => closeDrawer()); await profile('personal');
    assert.equal(await page.evaluate(() => settings.focusNote), 'Personal intention', 'inactive profile backup restored');
    assert.equal(await page.evaluate(() => YunagiFeatures.state.sessions.length), 2, 'import does not duplicate journal');
    const oldBackup = { format: 'yunagi-backup', version: 1, settings: { ...backup.settings, focusNote: 'Legacy note' } };
    await page.evaluate(() => openDrawer('data'));
    await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(oldBackup)) });
    await page.waitForFunction(() => settings.focusNote === 'Legacy note');
    assert.equal(await page.evaluate(() => settings.activeProfileId), 'personal', 'v1 restores into the selected profile');
    assert.equal(await page.evaluate(async () => (await YunagiProfiles.snapshot('work')).focusNote), 'Work intention', 'v1 preserves other profiles');
    await page.evaluate(() => closeDrawer());
    for (const width of [1440, 800, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const id of ['openTracker', 'openSounds', 'manageProfiles', 'openCommands']) {
        await page.click('#' + id);
        assert.equal(await page.locator('.workspace-dialog[open]').evaluate(d => d.scrollWidth <= d.clientWidth + 1), true, `${id} fits ${width}px`);
        await page.screenshot({ path: path.join(artifacts, `workspace-${id}-${width}.png`) });
        await closed();
      }
      const rect = await page.locator('.workspace-tools').boundingBox(); assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1);
    }
    await settle();
    assert.deepEqual(await page.evaluate(() => __cspViolations), []);
    assert.deepEqual(errors, []);
    console.log('PASS: profiles, command palette keyboard, timer/task controls, history/edit/CSV/statistics, ambient playback/single-tab ownership, backup v2 and responsive dialogs');
  } finally { await fixture.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createBrowserFixture, root } = require('./browser-fixture.cjs');

(async () => {
  const fixture = await createBrowserFixture();
  const { page, errors, settle } = fixture;
  const artifacts = path.join(root, '.test-artifacts');
  fs.mkdirSync(artifacts, { recursive: true });
  const drawer = async () => { await page.evaluate(() => openDrawer('background')); };
  const upload = async (buffer, name = 'foreground.png', mimeType = 'image/png') => {
    await page.locator('#foregroundFile').setInputFiles({ name, mimeType, buffer });
  };
  const scene = async kind => Buffer.from((await page.evaluate(kind => {
    const canvas = document.createElement('canvas'); canvas.width = 1440; canvas.height = 900;
    const ctx = canvas.getContext('2d');
    if (kind === 'background') {
      const sky = ctx.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0, '#353a50'); sky.addColorStop(1, '#89918b');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, 1440, 900);
    }
    if (kind !== 'empty') {
      ctx.fillStyle = kind === 'opaque' ? '#557073' : kind === 'alternate' ? '#6c596c' : '#263c43';
      if (kind === 'opaque') ctx.fillRect(0, 0, 1440, 900);
      else {
        ctx.beginPath(); ctx.moveTo(1040, 900); ctx.lineTo(1200, 110); ctx.lineTo(1260, 205);
        ctx.lineTo(1350, 130); ctx.lineTo(1440, 245); ctx.lineTo(1440, 900); ctx.closePath(); ctx.fill();
      }
    }
    return canvas.toDataURL('image/png').split(',')[1];
  }, kind)), 'base64');
  try {
    await page.waitForFunction(() => globalThis.YunagiFeatures?.state);
    await drawer();
    assert.equal(await page.locator('#foregroundEnabled').isEnabled(), false, 'depth needs a foreground image');
    assert.equal(await page.locator('#wallpaperForeground').isVisible(), false);
    const foreground = await scene('foreground');
    await upload(foreground);
    await page.waitForFunction(() => settings.foregroundEnabled && settings.customForeground);
    await settle();
    await page.waitForFunction(() => !document.querySelector('#wallpaperForeground').hidden && getComputedStyle(document.querySelector('#wallpaperForeground')).backgroundImage.includes('blob:'));
    const savedImage = await page.evaluate(() => settings.customForeground);
    assert.match(savedImage, /^data:image\/png;base64,/);
    assert.equal(await page.evaluate(() => __stored.customForeground), savedImage);
    assert.equal(await page.evaluate(() => document.body.classList.contains('foreground-active')), true);
    assert.equal(await page.locator('#foregroundLayer-clock').inputValue(), 'behind');
    assert.equal(await page.locator('#foregroundLayer-search').inputValue(), 'front');

    await page.evaluate(() => { __failNextWrites = 1; document.querySelector('#toast').textContent = ''; });
    await upload(await scene('alternate'));
    await page.waitForFunction(() => Boolean(document.querySelector('#toast').textContent)); await settle();
    assert.equal(await page.evaluate(() => settings.customForeground), savedImage, 'failed replacement restores the previous image');
    assert.equal(await page.evaluate(() => __stored.customForeground), savedImage);

    const spoofedWebp = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 8;
      const ctx = canvas.getContext('2d'); ctx.fillRect(0, 0, 4, 8);
      return canvas.toDataURL('image/webp').split(',')[1];
    }), 'base64');
    // Every invalid upload must preserve the already installed foreground.
    for (const [buffer, name, type] of [
      [Buffer.from('not a png'), 'broken.png', 'image/png'],
      [foreground, 'wrong.jpg', 'image/jpeg'],
      [spoofedWebp, 'spoofed.png', 'image/png'],
      [await scene('opaque'), 'opaque.png', 'image/png'],
      [await scene('empty'), 'empty.png', 'image/png'],
      [Buffer.alloc(8 * 1024 * 1024 + 1), 'large.png', 'image/png']
    ]) {
      await page.evaluate(() => { document.querySelector('#toast').textContent = ''; });
      await upload(buffer, name, type);
      await page.waitForFunction(() => Boolean(document.querySelector('#toast').textContent));
      await settle();
      assert.equal(await page.evaluate(() => settings.customForeground), savedImage, 'invalid ' + name + ' leaves the installed image intact');
      assert.equal(await page.evaluate(() => __stored.customForeground), savedImage);
    }

    await page.evaluate(() => { __writes = []; const original = chrome.storage.local.set; chrome.storage.local.set = async patch => { __writes.push(structuredClone(patch)); return original(patch); }; });
    await page.locator('#foregroundLayer-weather').selectOption('behind'); await settle();
    assert.equal(await page.evaluate(() => settings.foregroundBehindWidgets.includes('weather')), true);
    assert.equal(await page.evaluate(() => __writes.some(patch => Object.hasOwn(patch, 'customForeground'))), false, 'changing a widget layer does not rewrite image bytes');
    await page.locator('#foregroundLayer-weather').selectOption('front'); await settle();

    await page.evaluate(() => { __writes = []; __failNextWrites = 1; });
    // A real gesture happens once. Playwright's setChecked retries after the
    // immediate rollback replaces the input, accidentally performing a second
    // successful toggle and hiding the original failure.
    await page.locator('#foregroundEnabled').evaluate(input => { input.checked = false; input.dispatchEvent(new Event('change', { bubbles: true })); }); await settle();
    const failedDisable = await page.evaluate(() => ({ enabled: settings.foregroundEnabled, stored: __stored.foregroundEnabled, writes: __writes, failures: __failNextWrites }));
    assert.equal(failedDisable.enabled, true, 'failed disable rolls back the visible state: ' + JSON.stringify(failedDisable));
    await page.locator('#foregroundEnabled').uncheck(); await settle();
    assert.equal(await page.locator('#wallpaperForeground').isVisible(), false);
    assert.equal(await page.evaluate(() => __stored.customForeground), savedImage, 'disabling keeps the image');
    await page.locator('#foregroundEnabled').check(); await settle();
    await page.evaluate(() => { __failNextWrites = 1; });
    await page.click('#clearForeground'); await settle();
    assert.equal(await page.evaluate(() => settings.customForeground), savedImage, 'failed removal restores media');
    assert.equal(await page.evaluate(() => settings.foregroundEnabled), true);

    // A slow decode belongs to the profile where the user selected the file.
    await page.evaluate(() => {
      window.__realPrepareForeground = prepareForeground;
      prepareForeground = async file => {
        const result = await __realPrepareForeground(file);
        await new Promise(resolve => { window.__finishForegroundDecode = resolve; });
        return result;
      };
    });
    await upload(await scene('alternate'));
    await page.waitForFunction(() => typeof __finishForegroundDecode === 'function');
    await page.evaluate(() => YunagiProfiles.change('switch', { id: 'work' })); await settle();
    await page.evaluate(() => { document.querySelector('#toast').textContent = ''; __finishForegroundDecode(); });
    await page.waitForFunction(() => Boolean(document.querySelector('#toast').textContent)); await settle();
    assert.equal(await page.evaluate(() => settings.customForeground), '', 'an old profile upload cannot install into the new profile');
    assert.equal(await page.evaluate(() => __stored.customForeground), '');
    await page.evaluate(() => { prepareForeground = __realPrepareForeground; delete window.__realPrepareForeground; delete window.__finishForegroundDecode; });
    await page.evaluate(() => YunagiProfiles.change('switch', { id: 'personal' })); await settle();
    assert.equal(await page.evaluate(() => settings.customForeground), savedImage, 'the original profile keeps its old foreground after a cancelled decode');

    const normalized = await page.evaluate(() => {
      const clean = normalizeImportedSettings({ customForeground: settings.customForeground, foregroundEnabled: true, foregroundBehindWidgets: ['clock', 'bad', 'clock', 'search'] });
      const remote = normalizeImportedSettings({ customForeground: 'https://example.com/image.png', foregroundEnabled: true });
      return { layers: clean.foregroundBehindWidgets, image: clean.customForeground, remoteImage: remote.customForeground, remoteEnabled: remote.foregroundEnabled };
    });
    assert.deepEqual(normalized.layers, ['clock', 'search']); assert.equal(normalized.image, savedImage);
    assert.equal(normalized.remoteImage, ''); assert.equal(normalized.remoteEnabled, false);

    const background = await scene('background');
    await page.evaluate(async data => { settings.customWallpaper = data; settings.daylightWallpaper = false; settings.brightness = 100; settings.shade = 0; settings.idleClockDelay = 0; renderAppearance(); await saveSettings({ includeMedia: true }); }, 'data:image/png;base64,' + background.toString('base64'));
    await page.click('#closeDrawer'); await page.mouse.move(700, 400); await settle();
    await page.evaluate(() => { document.querySelector('#toast').classList.remove('visible'); });
    const depth = await page.evaluate(() => {
      const z = selector => Number(getComputedStyle(document.querySelector(selector)).zIndex);
      return { foreground: z('#wallpaperForeground'), clock: z('[data-layout-item="clock"]'), search: z('[data-layout-item="search"]'), controls: z('.tab-controls'), pointer: getComputedStyle(document.querySelector('#wallpaperForeground')).pointerEvents };
    });
    assert.ok(depth.clock < depth.foreground && depth.search > depth.foreground, 'configured widgets straddle the foreground');
    assert.ok(depth.controls > depth.foreground, 'page controls remain visible above the foreground');
    assert.equal(depth.pointer, 'none', 'the decorative foreground never intercepts input');
    await page.screenshot({ path: path.join(artifacts, 'foreground-desktop.png'), animations: 'disabled' });
    await page.locator('[data-layout-item="clock"]').focus(); await settle();
    assert.ok(await page.locator('[data-layout-item="clock"]').evaluate(node => Number(getComputedStyle(node).zIndex)) > depth.foreground, 'keyboard focus reveals a covered widget');
    await page.click('#toggleLayoutEdit'); await settle();
    const handle = page.locator('[data-layout-item="clock"] .layout-drag-handle');
    await handle.focus(); await settle();
    assert.ok(await page.locator('[data-layout-item="clock"]').evaluate(node => Number(getComputedStyle(node).zIndex)) > depth.foreground, 'editor handles remain above the layer');
    await page.keyboard.down('Space'); await settle();
    assert.equal(await page.evaluate(() => document.body.classList.contains('layout-preview')), true);
    assert.ok(await page.locator('[data-layout-item="clock"]').evaluate(node => Number(getComputedStyle(node).zIndex)) < depth.foreground, 'clean preview shows actual depth despite the focused handle');
    await page.screenshot({ path: path.join(artifacts, 'foreground-clean-preview.png'), animations: 'disabled' });
    await page.keyboard.up('Space'); await page.click('#finishLayoutEdit'); await settle();

    await page.evaluate(() => { settings.position = '50% 37%'; settings.scale = 115; renderAppearance(); }); await settle();
    await page.waitForFunction(() => {
      const layer = document.querySelector('#wallpaperForeground'), shade = layer.querySelector('.wallpaper-foreground-shade');
      return getComputedStyle(shade).webkitMaskPosition === getComputedStyle(layer).backgroundPosition;
    });
    const alignment = await page.evaluate(() => {
      const layer = document.querySelector('#wallpaperForeground');
      const shade = layer.querySelector('.wallpaper-foreground-shade');
      const foreground = getComputedStyle(layer), mask = getComputedStyle(shade), background = getComputedStyle(document.querySelector('.wallpaper'));
      return { matched: [foreground.backgroundPosition === background.backgroundPosition, foreground.transform === background.transform,
        mask.webkitMaskImage === foreground.backgroundImage, mask.webkitMaskPosition === foreground.backgroundPosition, mask.webkitMaskSize === 'cover'],
        position: foreground.backgroundPosition, maskPosition: mask.webkitMaskPosition };
    });
    assert.deepEqual(alignment.matched, [true, true, true, true, true], 'foreground, shade mask, crop and scale stay aligned: ' + JSON.stringify(alignment));
    await page.evaluate(() => { settings.shade = 42; settings.brightness = 86; applyAppearanceVars(); });
    await page.waitForFunction(() => {
      const layer = document.querySelector('#wallpaperForeground');
      const shade = layer.querySelector('.wallpaper-foreground-shade'), mask = getComputedStyle(shade);
      return mask.backgroundImage === getComputedStyle(document.querySelector('.wallpaper-shade')).backgroundImage && getComputedStyle(layer).filter === getComputedStyle(document.querySelector('.wallpaper')).filter;
    });
    await page.evaluate(() => { settings.shade = 0; settings.brightness = 100; applyAppearanceVars(); });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => { settings.parallaxEnabled = true; renderAppearance(); });
    await page.mouse.move(1300, 700);
    await page.waitForFunction(() => parseFloat(document.documentElement.style.getPropertyValue('--parallax-x')) !== 0);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#wallpaperForeground')).transform === getComputedStyle(document.querySelector('.wallpaper')).transform);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--parallax-x') === '0px');
    for (const width of [800, 390, 320]) {
      await page.setViewportSize({ width, height: 720 }); await settle();
      await drawer();
      assert.equal(await page.locator('#settingsDrawer').evaluate(node => node.scrollWidth <= node.clientWidth + 1), true, 'depth settings fit ' + width);
      await page.locator('#foregroundLayer-clock').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, 'foreground-settings-' + width + '.png'), animations: 'disabled' });
      await page.click('#closeDrawer'); await page.mouse.move(10, 700); await settle();
      await page.screenshot({ path: path.join(artifacts, 'foreground-scene-' + width + '.png'), animations: 'disabled' });
    }
    await page.setViewportSize({ width: 1440, height: 900 }); await settle(); await drawer();
    await page.click('#clearForeground'); await settle();
    assert.equal(await page.evaluate(() => settings.customForeground), '');
    assert.equal(await page.evaluate(() => settings.foregroundEnabled), false);
    assert.equal(await page.locator('#wallpaperForeground').isVisible(), false);
    assert.deepEqual(await page.evaluate(() => __cspViolations), []); assert.deepEqual(errors, []);
    console.log('PASS: transparent PNG upload/validation, depth controls, failed-write rollback, media patch isolation, crop/scale alignment, editor/clean-preview stacking and responsive settings');
  } finally { await fixture.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

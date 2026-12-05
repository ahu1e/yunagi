const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createBrowserFixture, root} = require('./browser-fixture.cjs');

(async () => {
  const fixture = await createBrowserFixture(), {page, settle, errors} = fixture;
  const trigger = page.locator('#profileSwitcherButton'), menu = page.locator('#profileMenu');
  const selected = id => page.waitForFunction(id => settings.activeProfileId === id && !document.querySelector('#profileSwitcher').disabled, id);
  const bounds = async (width, height) => {
    await settle();
    assert.equal(await menu.evaluate(n => getComputedStyle(n).position), 'fixed', 'profile list stays anchored to the viewport despite shared glass styles');
    const rect = await menu.boundingBox();
    assert.ok(rect && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1, `profile list stays inside ${width}×${height}: ${JSON.stringify(rect)}`);
    assert.equal(await menu.evaluate(n => n.scrollWidth <= n.clientWidth + 1), true, 'long profile names do not widen the popup');
  };
  try {
    await page.waitForFunction(() => YunagiFeatures.state);
    assert.equal(await trigger.getAttribute('role'), 'combobox');
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('#profileSwitcher').getAttribute('tabindex'), '-1', 'native value bridge is skipped by keyboard navigation');
    await trigger.click();
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(await menu.getByRole('option').count(), 4);
    assert.equal(await menu.getByRole('option', {name: 'Личное'}).getAttribute('aria-selected'), 'true');
    assert.equal(await trigger.evaluate(n => n === document.activeElement), true, 'focus remains on the select-only combobox');
    await bounds(1440, 900);
    await trigger.press('ArrowDown');
    assert.equal(await trigger.getAttribute('aria-activedescendant'), 'profile-option-work');
    await trigger.press('Enter'); await selected('work'); await settle();
    assert.equal(await menu.isVisible(), false);
    assert.equal(await page.locator('#profileSwitcherName').innerText(), 'Работа');
    assert.equal(await trigger.evaluate(n => n === document.activeElement), true);

    await trigger.press('Space');
    assert.equal(await menu.isVisible(), true, 'Space opens using native button activation');
    await trigger.press('End');
    assert.equal(await trigger.getAttribute('aria-activedescendant'), 'profile-option-rest');
    await trigger.press('Home');
    assert.equal(await trigger.getAttribute('aria-activedescendant'), 'profile-option-personal');
    await trigger.press('Escape');
    assert.equal(await menu.isVisible(), false);
    assert.equal(await page.evaluate(() => settings.activeProfileId), 'work', 'Escape cancels highlighted changes');

    await trigger.click(); await menu.getByRole('option', {name: 'Учёба'}).click(); await selected('study'); await settle();
    await trigger.click(); await trigger.press('Tab');
    assert.equal(await menu.isVisible(), false, 'Tab dismisses without trapping focus');
    await trigger.click(); await page.mouse.click(720, 300);
    assert.equal(await menu.isVisible(), false, 'outside pointer dismisses');
    await trigger.focus(); await trigger.dispatchEvent('keydown', {key: 'о', bubbles: true, cancelable: true});
    assert.equal(await trigger.getAttribute('aria-activedescendant'), 'profile-option-rest', 'Cyrillic typeahead locates the named option');
    await trigger.press('Escape');

    await page.evaluate(() => { __failNextWrites = 1; });
    await trigger.click(); await menu.getByRole('option', {name: 'Работа'}).click();
    await page.waitForFunction(() => !document.querySelector('#profileSwitcher').disabled);
    assert.equal(await page.evaluate(() => settings.activeProfileId), 'study', 'failed storage keeps the active profile');
    assert.equal(await page.locator('#profileSwitcherName').innerText(), 'Учёба', 'failure restores the visible selected value');
    assert.equal(await trigger.getAttribute('aria-busy'), null);

    const longName = 'Очень длинное название профиля';
    await page.evaluate(name => YunagiProfiles.change('rename', {id: 'rest', name}), longName); await settle();
    await trigger.click(); await menu.getByRole('option', {name: longName}).click(); await selected('rest'); await settle();
    assert.equal(await page.locator('#profileSwitcherName').innerText(), longName);
    assert.ok((await trigger.getAttribute('aria-label')).includes(longName));
    fs.mkdirSync(path.join(root, '.test-artifacts'), {recursive: true});
    await page.locator('#toast').evaluate(n => n.classList.remove('visible'));
    for (const reducedMotion of ['reduce', 'no-preference']) {
      await page.emulateMedia({reducedMotion});
      for (const [width, height] of [[1440, 900], [1440, 720], [800, 720], [390, 720], [320, 720]]) {
        await page.setViewportSize({width, height}); await settle();
        const placement = await trigger.evaluate(n => {
          n.click();
          const popup = document.querySelector('#profileMenu'), rect = popup.getBoundingClientRect();
          return {x: rect.x, y: rect.y, left: parseFloat(popup.style.left), top: parseFloat(popup.style.top)};
        });
        assert.ok(Math.abs(placement.x - placement.left) < 1 && Math.abs(placement.y - placement.top) < 1,
          `profile list opens at its new coordinates immediately (${reducedMotion}, ${width}×${height}): ${JSON.stringify(placement)}`);
        await bounds(width, height);
        assert.equal(await menu.evaluate(n => n.parentElement === document.body), true, 'listbox escapes the widget stacking context');
        if (width === 320) await page.screenshot({path: path.join(root, '.test-artifacts/profile-picker-compact.png')});
        await trigger.press('Escape');
      }
    }
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.setViewportSize({width: 1440, height: 900}); await settle();
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas'); canvas.width = 1440; canvas.height = 900;
      const paint = canvas.getContext('2d'); paint.fillStyle = '#789188'; paint.fillRect(0, 550, 1440, 350);
      settings.customForeground = canvas.toDataURL('image/png'); settings.foregroundEnabled = true;
      settings.foregroundBehindWidgets = ['tools']; renderAppearance(); await saveSettings({includeMedia: true});
    });
    await page.waitForFunction(() => document.body.classList.contains('foreground-active')); await settle();
    await trigger.click(); await bounds(1440, 900);
    assert.ok(await menu.evaluate(n => Number(getComputedStyle(n).zIndex) > Number(getComputedStyle(document.querySelector('.canvas')).zIndex)), 'profile listbox is painted above the complete depth canvas');
    await page.screenshot({path: path.join(root, '.test-artifacts/profile-picker-desktop.png')});
    await trigger.press('Escape');
    await page.click('#toggleLayoutEdit'); await settle();
    await trigger.dispatchEvent('click');
    assert.equal(await menu.isVisible(), false, 'constructor controls cannot open the detached profile popup');
    await page.click('#cancelLayoutEdit'); await settle();
    await page.selectOption('#profileSwitcher', 'personal'); await selected('personal'); await settle();
    assert.equal(await page.locator('#profileSwitcherName').innerText(), 'Личное', 'native value bridge stays synchronized for automation and existing clients');
    assert.deepEqual(await page.evaluate(() => __cspViolations), []);
    assert.deepEqual(errors, []);
    console.log('PASS: custom profile picker pointer/keyboard/typeahead, cancel/focus, storage rollback, long names, responsive fit, foreground stacking and constructor guard');
  } finally { await fixture.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

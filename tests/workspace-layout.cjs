const assert = require('node:assert/strict'), path = require('node:path');
const { createBrowserFixture, root } = require('./browser-fixture.cjs');

(async () => {
  const fixture = await createBrowserFixture(), { page, errors, settle } = fixture;
  const tools = page.locator('[data-layout-item="tools"]'), handle = tools.locator('.layout-drag-handle');
  try {
    await page.waitForFunction(() => YunagiFeatures.state);
    const original = await tools.boundingBox();
    await page.click('#toggleLayoutEdit'); await settle();
    assert.equal(await tools.isVisible(), true, 'the new toolbar is present in the layout editor');
    assert.equal(await page.locator('.workspace-tool-controls').evaluate(n => n.inert), true, 'editing cannot accidentally start tools or switch profiles');
    const entering = await tools.boundingBox(); assert.ok(Math.abs(entering.y - original.y) <= 5 && Math.abs(entering.x - original.x) <= 2, 'entering the editor preserves toolbar geometry');
    let rect = await handle.boundingBox();
    await page.mouse.move(rect.x + 20, rect.y + 12); await page.mouse.down(); await page.mouse.move(rect.x - 170, rect.y - 230, { steps: 10 }); await page.mouse.up(); await settle();
    const moved = await tools.boundingBox(); assert.ok(moved.x < entering.x - 100 && moved.y < entering.y - 100, 'toolbar follows its drag handle');
    const x = await page.evaluate(() => settings.widgetLayout.tools.x);
    await handle.focus(); await page.keyboard.press('ArrowRight'); await settle();
    assert.equal(await page.evaluate(() => settings.widgetLayout.tools.x), x + 1);
    const width = await page.evaluate(() => settings.widgetLayout.tools.w);
    await page.keyboard.press('Shift+ArrowRight'); await settle();
    assert.equal(await page.evaluate(() => settings.widgetLayout.tools.w), width + 1);
    await page.keyboard.press('Control+z'); await settle(); assert.equal(await page.evaluate(() => settings.widgetLayout.tools.w), width);
    const resize = await tools.locator('.layout-resize-handle').boundingBox();
    await page.mouse.move(resize.x + 9, resize.y + 9); await page.mouse.down(); await page.mouse.move(resize.x + 100, resize.y + 70, { steps: 6 }); await page.mouse.up(); await settle();
    assert.ok(await page.evaluate(old => settings.widgetLayout.tools.w > old, width));
    await page.screenshot({ path: path.join(root, '.test-artifacts/workspace-layout-desktop.png') });
    await page.click('#finishLayoutEdit'); await settle();
    assert.equal(await page.locator('.workspace-tool-controls').evaluate(n => n.inert), false);
    const saved = await page.evaluate(() => structuredClone(__stored.widgetLayout.tools));
    await page.click('#openTracker'); assert.equal(await page.locator('#trackerDialog').isVisible(), true); await page.keyboard.press('Escape');
    await page.click('#toggleLayoutEdit'); await handle.focus(); await page.keyboard.press('ArrowLeft'); await page.click('#cancelLayoutEdit'); await settle();
    assert.deepEqual(await page.evaluate(() => settings.widgetLayout.tools), saved, 'cancel restores the last saved toolbar geometry');
    for (const width of [800, 390]) {
      await page.setViewportSize({ width, height: 720 }); await settle();
      await page.click('#toggleLayoutEdit'); await settle();
      const r = await tools.boundingBox(); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= width + 1 && r.y + r.height <= 721, 'toolbar stays reachable at ' + width);
      assert.equal(await tools.locator('.workspace-tool-controls').evaluate(n => n.scrollWidth <= n.clientWidth + 1), true, 'toolbar controls wrap within the resized widget');
      await page.screenshot({ path: path.join(root, `.test-artifacts/workspace-layout-${width}.png`) });
      await page.click('#finishLayoutEdit');
    }
    assert.deepEqual(errors, []);
    console.log('PASS: toolbar drag, pointer/keyboard resize, editor isolation, undo, cancel, saved position and responsive viewport bounds');
  } finally { await fixture.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

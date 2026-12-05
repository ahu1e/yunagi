const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createBrowserFixture, root } = require('./browser-fixture.cjs');

(async () => {
  const fixture = await createBrowserFixture(), { page, context, errors, settle } = fixture;
  const artifacts = path.join(root, '.test-artifacts'); fs.mkdirSync(artifacts, { recursive: true });
  const dialog = page.locator('#game2048Dialog');
  const state = () => page.evaluate(() => structuredClone(settings.game2048));
  const idle = async () => { await page.waitForFunction(() => !Yunagi2048.busy); await settle(); };
  const seed = async (board, extra = {}) => {
    await page.evaluate(async ({ board, extra }) => {
      settings.game2048 = Yunagi2048Core.normalize({ version: 1, board, score: 0, best: 0, continued: false, undo: null, ...extra });
      await saveSettings(); Yunagi2048.settingsChanged(['game2048']);
    }, { board: [...board, ...Array(16).fill(0)].slice(0, 16), extra });
    await idle();
  };
  const press = async key => { await page.keyboard.press(key); await idle(); };
  const click = async id => { await page.click(id); await idle(); };
  try {
    await page.waitForFunction(() => globalThis.Yunagi2048 && globalThis.Yunagi2048Core && globalThis.YunagiFeatures?.state);
    assert.equal(await dialog.evaluate(node => node.open), false, 'the game does not open by itself');
    await page.click('#open2048'); await idle();
    assert.equal(await dialog.evaluate(node => node.open), true);
    assert.equal(await dialog.evaluate(node => node.contains(document.activeElement)), true, 'opening moves keyboard focus into the modal');
    assert.equal((await state()).board.filter(Boolean).length, 2, 'a fresh game starts with two tiles');
    assert.equal(await page.locator('.game2048-cell').count(), 16, 'the board has sixteen fixed cells');

    await page.evaluate(() => { window.__originalGameRandom = Math.random; window.__gameRandomCalls = 0; Math.random = () => { __gameRandomCalls++; return 0; }; });
    await seed([2, 2]); await press('ArrowLeft');
    let moved = await state();
    assert.equal(moved.board[0], 4, 'the two initial tiles merge to four');
    assert.equal(moved.score, 4); assert.equal(moved.best, 4);
    assert.equal(moved.board.filter(Boolean).length, 2, 'exactly one new tile appears after a changed move');
    assert.equal(moved.board.reduce((sum, value) => sum + value, 0), 6);
    assert.equal(await page.locator('.game2048-tile[data-value="4"]').count(), 1);
    assert.equal(await page.locator('#game2048Score').innerText(), '4');
    assert.equal(await page.locator('#game2048Undo').isEnabled(), true);
    await click('#game2048Undo');
    let undone = await state();
    assert.deepEqual(undone.board, [2, 2, ...Array(14).fill(0)]);
    assert.equal(undone.score, 0); assert.equal(undone.best, 4, 'undo preserves the best achieved score');
    assert.equal(await page.locator('#game2048Undo').isEnabled(), false, 'undo is a single step');

    await seed([2, 4], { score: 20, best: 40 });
    const unchanged = await state();
    await page.evaluate(() => { __gameRandomCalls = 0; }); await press('ArrowLeft');
    assert.deepEqual(await state(), unchanged, 'a no-op direction leaves the complete game untouched');
    assert.equal(await page.evaluate(() => __gameRandomCalls), 0, 'a no-op consumes no randomness and spawns nothing');
    await seed([2, 2, 2, 2]); await press('a');
    moved = await state();
    assert.deepEqual(moved.board.slice(0, 2), [4, 4], 'each input tile participates in at most one merge');
    assert.equal(moved.score, 8);

    await seed([2, 2], { score: 12, best: 64 });
    const beforeFailure = await state();
    await page.evaluate(() => { __failNextWrites = 1; }); await press('ArrowLeft');
    assert.deepEqual(await state(), beforeFailure, 'a failed write restores the board, score and undo state');
    assert.deepEqual(await page.evaluate(() => __stored.game2048), beforeFailure);
    assert.match(await page.locator('#game2048Status').innerText(), /сохран|ошиб|повтор|запис/iu, 'storage failure has visible feedback');
    await press('ArrowLeft');
    assert.equal((await state()).score, 16, 'a new deliberate move succeeds after a failed save');

    await seed([1024, 1024], { score: 128, best: 256 }); await press('ArrowLeft');
    assert.ok((await state()).board.includes(2048));
    assert.equal(await page.locator('#game2048Board').getAttribute('data-state'), 'won');
    assert.equal(await page.locator('#game2048Continue').isVisible(), true, 'reaching 2048 offers continuation');
    const victory = await state(); await press('ArrowRight');
    assert.deepEqual(await state(), victory, 'the victory prompt pauses further moves');
    await click('#game2048Continue');
    assert.equal((await state()).continued, true); assert.equal(await page.locator('#game2048Continue').isVisible(), false);
    await press('ArrowRight'); assert.notDeepEqual((await state()).board, victory.board, 'continuing enables moves beyond 2048');

    await seed([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2], { score: 100, best: 500 });
    const blocked = await state(); await press('ArrowLeft'); assert.deepEqual(await state(), blocked, 'a full checkerboard has no legal move');
    assert.equal(await page.locator('#game2048Board').getAttribute('data-state'), 'over');
    assert.equal(await page.locator('#game2048Overlay').isVisible(), true, 'a blocked board explains how to restart');
    await click('#game2048Retry');
    const fresh = await state();
    assert.equal(fresh.score, 0); assert.equal(fresh.best, blocked.best, 'new game keeps the record');
    assert.equal(fresh.board.filter(Boolean).length, 2); assert.equal(fresh.undo, null);
    assert.equal(await page.locator('#game2048Continue').isVisible(), false);

    await page.keyboard.press('Escape');
    assert.equal(await dialog.evaluate(node => node.open), false);
    assert.equal(await page.locator('#open2048').evaluate(node => node === document.activeElement), true, 'Escape returns focus to the launcher');
    const closedGame = await state(); await page.keyboard.press('ArrowLeft'); await settle();
    assert.deepEqual(await state(), closedGame, 'normal page navigation cannot change a closed game');
    await page.click('#toggleLayoutEdit'); await settle();
    await page.locator('#open2048').dispatchEvent('click');
    assert.equal(await dialog.evaluate(node => node.open), false, 'constructor controls do not launch a game');
    await page.click('#cancelLayoutEdit'); await settle();
    await page.keyboard.press('Control+k'); await page.fill('#commandSearch', '2048'); await page.keyboard.press('Enter'); await idle();
    assert.equal(await dialog.evaluate(node => node.open), true, 'the command palette can launch 2048');

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seed([0, 2, 2]);
    await page.evaluate(() => {
      window.__gameSlides = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function(frames, options) {
        const animation = animate.call(this, frames, options);
        if (this.matches('.game2048-tile') && options.fill === 'forwards') __gameSlides.push(animation);
        return animation;
      };
      window.__restoreGameAnimation = () => { Element.prototype.animate = animate; };
    });
    await press('ArrowLeft');
    assert.equal((await state()).board[0], 4, 'animated moves preserve the same merge rules');
    assert.equal(await page.evaluate(() => __gameSlides.length), 2, 'both moving input tiles animate to the merge cell');
    assert.equal(await page.evaluate(() => __gameSlides.every(animation => animation.effect.getKeyframes().at(-1).transform.includes('translate'))), true, 'moves animate transforms rather than layout properties');
    await page.emulateMedia({ reducedMotion: 'reduce' }); await idle();
    assert.equal(await page.locator('#game2048Tiles').evaluate(node => node.getAnimations({ subtree: true }).length), 0, 'enabling reduced motion cancels all tile motion');
    assert.equal(await page.locator('.game2048-tile[data-index="0"]').innerText(), '4', 'cancelling animation keeps the final board visible');
    await page.evaluate(() => { __restoreGameAnimation(); delete window.__restoreGameAnimation; delete window.__gameSlides; });

    const imported = await page.evaluate(() => normalizeImportedSettings({ game2048: {
      version: 999, board: [3, -2, null, '2', Infinity, {}, 0, 2, 4, 8, 16, 32, 64, 128, 256, 2048],
      score: -10, best: Infinity, continued: 'true', undo: { board: ['bad'], score: -1, undo: { board: Array(16).fill(2) } }, html: '<img src=x onerror=alert(1)>'
    } }).game2048);
    assert.equal(imported.version, 1); assert.equal(imported.board.length, 16);
    assert.ok(imported.board.every(value => Number.isSafeInteger(value) && (value === 0 || value >= 2 && Number.isInteger(Math.log2(value)))));
    assert.ok(Number.isFinite(imported.score) && imported.score >= 0 && Number.isFinite(imported.best) && imported.best >= imported.score);
    assert.equal(Object.hasOwn(imported, 'html'), false); assert.equal(imported.undo?.undo, undefined, 'import strips recursive undo payloads');

    await page.setViewportSize({ width: 390, height: 844 }); await idle();
    await seed([0, 0, 2, 2]);
    const board = await page.locator('#game2048Board').boundingBox();
    const touch = await context.newCDPSession(page);
    const start = { x: Math.round(board.x + board.width * .8), y: Math.round(board.y + board.height * .5) };
    const end = { x: Math.round(board.x + board.width * .2), y: start.y };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await idle();
    assert.equal((await state()).board[0], 4, 'a real touch swipe merges in its direction'); await touch.detach();

    await seed([2, 4, 8, 16, 0, 32, 64, 128, 0, 0, 256, 512, 0, 0, 0, 1024], { score: 5120, best: 8192 });
    await page.evaluate(() => { Math.random = __originalGameRandom; delete window.__originalGameRandom; hideToast(); document.querySelector('#game2048Status').textContent = ''; });
    for (const [width, height] of [[1440, 1000], [1440, 500], [390, 844], [320, 640]]) {
      await page.setViewportSize({ width, height }); await idle();
      const rect = await dialog.boundingBox();
      assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1, 'game fits ' + width + '×' + height);
      assert.equal(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), true, 'game has no horizontal overflow at ' + width);
      const boardRect = await page.locator('#game2048Board').boundingBox();
      assert.ok(Math.abs(boardRect.width - boardRect.height) < 2, 'the board stays square');
      assert.deepEqual(await page.locator('.game2048-tile').evaluateAll(tiles => tiles.filter(tile => tile.scrollWidth > tile.clientWidth + 1).map(tile => ({ value: tile.dataset.value, width: tile.clientWidth, content: tile.scrollWidth }))), [], 'tile labels fit at ' + width + '×' + height);
      await page.screenshot({ path: path.join(artifacts, 'game2048-' + width + (height === 500 ? '-short' : '') + '.png'), animations: 'disabled' });
    }
    await seed([2 ** 30, 65536, 131072, 2048], { score: Number.MAX_SAFE_INTEGER, best: Number.MAX_SAFE_INTEGER, continued: true });
    for (const [width, height] of [[1440, 500], [320, 640]]) {
      await page.setViewportSize({ width, height }); await idle();
      assert.deepEqual(await page.locator('.game2048-tile').evaluateAll(tiles => tiles.filter(tile => tile.scrollWidth > tile.clientWidth + 1).map(tile => tile.dataset.value)), [], 'valid large tile labels fit at ' + width);
    }
    assert.equal(await page.locator('#game2048Board img').count(), 0, 'the board is rendered with native elements');
    assert.deepEqual(await page.evaluate(() => __cspViolations), []); assert.deepEqual(errors, []);
    console.log('PASS: 2048 keyboard/merge rules, no-op RNG safety, undo/new-game record, victory continuation, game-over, failed-write rollback, modal focus/constructor guards, animated moves/reduced motion, real touch swipe, import safety and responsive screenshots');
  } finally { await fixture.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

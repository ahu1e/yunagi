const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createBrowserFixture, root } = require('./browser-fixture.cjs');
(async () => {
  const { page, close, errors, settle } = await createBrowserFixture();
  try {
    const dir = path.join(root,'.test-artifacts');
    fs.mkdirSync(dir,{recursive:true});
    const open = async () => {
      await page.locator('#openGeneralSettings').click();
      await page.locator('#drawerNav').getByRole('button',{name:'Оформление',exact:true}).click();
    };
    const choose = name => page.locator('[data-scene-choice="'+name+'"]').click();
    const before = await page.evaluate(() => JSON.stringify(settings.widgetLayout));
    assert.equal(await page.locator('html').getAttribute('data-scene'),'classic');
    await open();
    await choose('yoru');
    await page.getByRole('checkbox',{name:'Постер',exact:true}).check();
    await settle();
    assert.equal(await page.evaluate(()=>__stored.poster && __stored.scene),'yoru');
    assert.equal(await page.locator('#atmosphere i').count(),0);
    await page.emulateMedia({ reducedMotion:'no-preference' });
    await page.waitForSelector('#atmosphere[data-effect=rain] i',{state:'attached'});
    const lite = page.getByRole('checkbox',{name:'Лёгкий режим',exact:true});
    await lite.check();
    await page.waitForFunction(()=>!document.querySelector('#searchForm').style.getPropertyValue('--glass-refraction'));
    assert.equal(await page.locator('#atmosphere i').count(),0);
    await lite.uncheck();
    await page.waitForFunction(()=>document.querySelector('#searchForm').style.getPropertyValue('--glass-refraction'));
    await page.getByRole('combobox',{name:'Смена оттенка'}).selectOption('wallpaper');
    await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--accent').startsWith('rgb('));
    await page.getByRole('combobox',{name:'Смена оттенка'}).selectOption('manual');
    for (const name of ['yoru','sakura','yuki','kuro','yunagi']) {
      await choose(name);
      await page.locator('#closeDrawer').click();
      await settle();
      const bounds = await page.locator('#digitalTime').boundingBox();
      assert.ok(bounds.width > 240 && bounds.x > 0 && bounds.x + bounds.width < 1440);
      assert.equal(await page.locator('html').getAttribute('data-scene'),name);
      await page.waitForFunction(()=>!document.querySelector('#settingsDrawer').getAnimations().length);
      await page.screenshot({path:path.join(dir,'poster-'+name+'.png')});
      await open();
    }
    const weather = await page.locator('.weather-card').boundingBox();
    const links = await page.locator('.bookmarks-card').boundingBox();
    assert.ok(links.y > weather.y + weather.height);
    const position = page.getByRole('combobox',{name:'Положение часов на постере'});
    await position.selectOption('center');
    await settle();
    const center = await page.locator('#clockCard').boundingBox();
    assert.ok(Math.abs(center.x + center.width/2 - 720) < 2);
    await page.setViewportSize({width:390,height:720});
    await settle();
    assert.ok((await page.locator('#digitalTime').boundingBox()).width < 200);
    await choose('classic');
    await page.getByRole('checkbox',{name:'Постер',exact:true}).uncheck();
    await settle();
    assert.equal(await page.evaluate(()=>JSON.stringify(settings.widgetLayout)),before);
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>__cspViolations),[]);
    console.log('PASS: Atmosphere presets, poster, saved layout, wallpaper accent, reduced motion and lite mode');
  } finally { await close(); }
})().catch(error=>{ console.error(error);process.exitCode=1; });

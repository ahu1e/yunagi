const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createBrowserFixture,root}=require('./browser-fixture.cjs');

(async()=>{
  const f=await createBrowserFixture();const {page,settle,errors}=f;
  const artifacts=path.join(root,'.test-artifacts');fs.mkdirSync(artifacts,{recursive:true});
  try {
    // Context-menu editing must keep focus on the selected name after opening.
    await page.locator('#bookmarkGrid a').nth(1).click({button:'right'});
    await page.getByRole('menuitem',{name:'Редактировать',exact:true}).click();
    await page.waitForTimeout(120);
    const name=page.locator('.bookmark-editor-fields input[type="text"]').nth(1);
    assert.equal(await name.evaluate(el=>el===document.activeElement),true);
    const originalName=await name.inputValue();
    await name.fill('Changed');await name.press('Tab');await settle();
    await name.fill(originalName);await name.press('Tab');await settle();
    assert.equal(await page.evaluate(()=>settings.bookmarks[1].name),originalName,'a field can be changed back to its original value');

    // Unsupported schemes are rejected, while a bare hostname is normalized.
    const url=page.locator('.bookmark-editor-fields input[type="url"]').nth(1);
    const originalUrl=await page.evaluate(()=>settings.bookmarks[1].url);
    await url.fill('ftp://example.com');await url.press('Tab');
    assert.equal(await url.evaluate(el=>el.checkValidity()),false);
    assert.equal(await page.evaluate(()=>settings.bookmarks[1].url),originalUrl);
    await url.fill('example.com');await url.press('Tab');await settle();
    assert.equal(await page.evaluate(()=>settings.bookmarks[1].url),'https://example.com');

    // Incoming unrelated settings must not replace the city search input.
    await page.getByRole('button',{name:'Погода',exact:true}).click();
    const city=page.getByRole('searchbox',{name:'Найти город'});
    await city.fill('Paris');await page.locator('.city-result').first().waitFor();
    await city.evaluate(el=>window.__cityInput=el);
    await page.evaluate(()=>__notify({brightness:88}));
    assert.equal(await city.inputValue(),'Paris');
    assert.equal(await city.evaluate(el=>el===window.__cityInput && el===document.activeElement),true);
    await page.evaluate(()=>__notify({units:settings.units==='celsius'?'fahrenheit':'celsius'}));
    assert.equal(await city.inputValue(),'Paris','relevant updates preserve the draft, too');
    await page.locator('.city-result').first().waitFor();
    assert.equal(await city.evaluate(el=>el===document.activeElement),true);
    await page.locator('#closeDrawer').click();

    // Checkbox activation and deleting a task must leave a usable keyboard focus.
    await page.locator('#toggleFocusMode').click();
    for(const text of ['First task','Second task']) {await page.locator('#taskInput').fill(text);await page.locator('#taskInput').press('Enter');}
    await settle();
    const checkbox=page.locator('#taskList input').first();await checkbox.focus();
    await page.keyboard.press('Space');await settle();
    assert.equal(await checkbox.isChecked(),true);
    assert.equal(await checkbox.evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Space');await settle();
    assert.equal(await checkbox.isChecked(),false);
    await page.locator('#taskList button').first().focus();await page.keyboard.press('Enter');await settle();
    assert.equal(await page.locator('#taskList button').first().evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Enter');await settle();
    assert.equal(await page.locator('#taskInput').evaluate(el=>el===document.activeElement),true);
    await page.locator('#closeFocusMode').click();

    // Shift+arrows resizes, plain arrows still move, and Undo restores dimensions.
    await page.locator('#toggleLayoutEdit').click();
    assert.ok(await page.locator('#layoutEditBar').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'keyboard help fits the editor');
    await page.locator('[data-layout-item="weather"] .layout-drag-handle').focus();
    const cell=await page.evaluate(()=>structuredClone(settings.widgetLayout.weather));
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal(await page.evaluate(()=>settings.widgetLayout.weather.w),cell.w+0.25);
    assert.equal(await page.evaluate(()=>settings.widgetLayout.weather.x),cell.x);
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(()=>settings.widgetLayout.weather.w),cell.w);
    await page.keyboard.press('Shift+ArrowDown');
    assert.ok(await page.evaluate(()=>settings.widgetLayout.weather.h)>cell.h);
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(()=>settings.widgetLayout.weather.h),cell.h);
    await page.screenshot({animations:'disabled',path:path.join(artifacts,'fixed-keyboard-editor.png')});
    await page.locator('#cancelLayoutEdit').click();await settle();

    // Media storage failures restore the prior image/video and show no success.
    await page.locator('#openGeneralSettings').click();
    await page.getByRole('button',{name:'Фон',exact:true}).click();
    const wallpaper=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=2;const ctx=canvas.getContext('2d');ctx.fillStyle='#123456';ctx.fillRect(0,0,2,2);return canvas.toDataURL('image/png');});
    const uploadImage=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=2;const ctx=canvas.getContext('2d');ctx.fillStyle='#654321';ctx.fillRect(0,0,2,2);return canvas.toDataURL('image/png');});
    const imageBytes=Buffer.from(uploadImage.split(',')[1],'base64');
    await page.evaluate(value=>__notify({customWallpaper:value}),wallpaper);
    await page.evaluate(()=>{__failNextWrites=1;});
    await page.getByRole('button',{name:'Вернуть исходные обои',exact:true}).click();await settle();
    assert.equal(await page.evaluate(()=>settings.customWallpaper),wallpaper);
    assert.equal(await page.evaluate(()=>__stored.customWallpaper),wallpaper);
    assert.match(await page.locator('#toast').textContent(),/Не удалось сохранить/);
    await page.evaluate(()=>{__failNextWrites=1;});
    await page.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').setInputFiles({name:'image.png',mimeType:'image/png',buffer:imageBytes});
    await page.waitForFunction(()=>__failNextWrites===0);await settle();
    assert.equal(await page.evaluate(()=>settings.customWallpaper),wallpaper);
    assert.match(await page.locator('#toast').textContent(),/Не удалось сохранить/);
    const video='data:video/webm;base64,dGVzdA==';
    await page.evaluate(value=>__notify({customVideo:value,hasCustomVideo:true,videoEnabled:false}),video);
    await page.evaluate(()=>{__failNextWrites=1;});
    await page.getByRole('button',{name:'Удалить видео',exact:true}).click();await settle();
    assert.equal(await page.evaluate(()=>settings.customVideo),video);
    assert.equal(await page.evaluate(()=>settings.hasCustomVideo),true);
    assert.equal(await page.evaluate(()=>__stored.customVideo),video);
    assert.match(await page.locator('#toast').textContent(),/Не удалось сохранить/);
    await page.evaluate(()=>{__failNextWrites=1;});
    await page.evaluate(() => {
      const video = document.querySelector('#wallpaperVideo');
      window.__playAttempts = 0;
      video.play = async () => { window.__playAttempts++; throw Error('unexpected playback'); };
    });
    await page.locator('input[type="file"][accept="video/mp4,video/webm"]').setInputFiles({name:'video.webm',mimeType:'video/webm',buffer:Buffer.from('replacement')});
    await page.waitForFunction(()=>__failNextWrites===0);await settle();
    assert.equal(await page.evaluate(()=>settings.customVideo),video);
    assert.equal(await page.evaluate(()=>settings.videoEnabled),false);
    assert.equal(await page.evaluate(() => {
      delete document.querySelector('#wallpaperVideo').play;
      return window.__playAttempts;
    }), 0, 'a failed replacement never starts playback');
    assert.equal(await page.evaluate(()=>__stored.customVideo),video);
    assert.match(await page.locator('#toast').textContent(),/Не удалось сохранить/);
    await page.getByRole('button',{name:'Вернуть исходные обои',exact:true}).click();await settle();
    assert.equal(await page.evaluate(()=>settings.customWallpaper),'');
    assert.equal(await page.evaluate(()=>__stored.customVideo),video,'changing the image preserves a disabled stored video');
    await page.locator('#closeDrawer').click();

    // Expiring Undo is inert and cannot trap focus after it disappears.
    await page.clock.install();
    await page.locator('#bookmarkGrid a').first().click({button:'right'});
    await page.getByRole('menuitem',{name:'Удалить',exact:true}).click();await settle();
    const undo=page.getByRole('button',{name:'Вернуть',exact:true});await undo.focus();
    assert.equal(await page.locator('#toast').evaluate(el=>el.inert),false);
    await page.clock.fastForward(8100);
    assert.equal(await page.locator('#toast').evaluate(el=>el.inert),true);
    assert.equal(await page.locator('#toast').evaluate(el=>el.contains(document.activeElement)),false);
    await page.locator('.toast-undo').evaluate(el=>el.focus());
    assert.equal(await page.locator('#toast').evaluate(el=>el.contains(document.activeElement)),false,'expired Undo cannot receive focus');
    const cdp=await f.context.newCDPSession(page);
    const ax=await cdp.send('Accessibility.getFullAXTree');
    assert.equal(ax.nodes.some(node=>!node.ignored && node.role?.value==='button' && node.name?.value==='Вернуть'),false,'expired Undo is absent from the Chrome accessibility tree');
    await cdp.detach();
    await page.clock.resume();

    // Long bookmark lists remain reachable at all supported sizes/modes/scales.
    for(const viewport of [{width:1440,height:900},{width:800,height:600},{width:390,height:720}]) {
      await page.setViewportSize(viewport);
      for(const mode of ['free','custom','stack']) for(const count of [0,6,24]) for(const scale of [75,100,140]) {
        await page.evaluate(async({mode,count,scale})=>{
          await __notify({layoutWorkspace:structuredClone(DEFAULTS.layoutWorkspace),layoutMode:mode,widgetLayout:structuredClone(WIDGET_LAYOUT_DEFAULTS),widgetSizes:{...DEFAULTS.widgetSizes,bookmarks:scale},bookmarks:Array.from({length:count},(_,i)=>({id:'geometry-'+i,name:'Site '+i,url:'https://example.com/'+i,color:'#667a82',icon:''}))});
        },{mode,count,scale});await settle();
        if(viewport.width===800 && mode==='free' && count===0 && scale===75) await page.locator('.bookmarks-card').hover();
        const geometry=await page.locator('.bookmarks-card').evaluate(el=>{
          el.scrollTop=el.scrollHeight;
          if(document.body.dataset.layoutMode==='stack') document.querySelector('#leftStack').scrollTop=document.querySelector('#leftStack').scrollHeight;
          const rect=el.getBoundingClientRect(),last=el.querySelector('.bookmark-item:last-child')?.getBoundingClientRect();
          const canvas=document.querySelector('.canvas'),style=getComputedStyle(canvas);
          const desiredTop=parseFloat(style.paddingTop)+(settings.widgetLayout.bookmarks.y-1)/12*(canvas.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom));
          return {top:rect.top,layoutTop:el.offsetTop,bottom:rect.bottom,left:rect.left,right:rect.right,last:last?{top:last.top,bottom:last.bottom}:null,desiredTop,height:innerHeight,width:innerWidth};
        });
        const label=JSON.stringify({viewport,mode,count,scale,geometry});
        assert.ok(geometry.bottom<=geometry.height+1 && geometry.left>=-1 && geometry.right<=geometry.width+1,'card fits '+label);
        // The deliberate hover translate (0 -3px) is not a grid-position change.
        if(mode!=='stack') assert.ok(geometry.layoutTop>=geometry.desiredTop-1,'a long list does not pull the card above its selected position '+label);
        if(count) assert.ok(geometry.last.bottom<=geometry.height+1 && geometry.last.top>=Math.max(0,geometry.top)-1,'last bookmark is reachable '+label);
        if(count===24 && mode==='free' && scale===100) await page.screenshot({animations:'disabled',path:path.join(artifacts,`fixed-bookmarks-${viewport.width}.png`)});
      }
    }
    assert.deepEqual(await page.evaluate(()=>__cspViolations),[],'no CSP violations');
    assert.deepEqual(errors,[],'no uncaught runtime errors');
    console.log('PASS: audit UI regressions — draft preservation, keyboard focus/resize, media rollback, URL validation, expired Undo, and 81 responsive list cases');
  } catch(error) {await page.screenshot({animations:'disabled',path:path.join(artifacts,'audit-regression-failure.png')}).catch(()=>{});throw error;}
  finally {await f.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {root,mockRemote}=require('./browser-fixture.cjs');

(async()=>{
  const artifacts=path.join(root,'.test-artifacts');fs.mkdirSync(artifacts,{recursive:true});
  const profile=fs.mkdtempSync(path.join(artifacts,'extension-profile-'));
  const context=await chromium.launchPersistentContext(profile,{
    channel:'chromium',headless:true,viewport:{width:1440,height:900},reducedMotion:'reduce',
    args:['--disable-extensions-except='+root,'--load-extension='+root]
  });
  const errors=[];
  try {
    await mockRemote(context);
    const a=context.pages()[0] || await context.newPage();
    a.on('pageerror',error=>errors.push(error.message));
    await a.goto('chrome://newtab');
    await a.waitForFunction(()=>Boolean(globalThis.chrome?.runtime?.id && globalThis.chrome?.storage?.local));
    const id=await a.evaluate(()=>chrome.runtime.id);
    assert.equal(await a.evaluate(()=>typeof navigator.locks?.request),'function','Web Locks is available in the extension origin');
    const b=await context.newPage();b.on('pageerror',error=>errors.push(error.message));
    await b.goto(`chrome-extension://${id}/newtab.html`);
    const pages=[a,b];
    const ready=async page=>{
      await page.waitForFunction(()=>document.body.classList.contains('assets-ready'));
      await page.evaluate(()=>saveQueue);
    };
    const reset=async initial=>{
      await Promise.all(pages.map(page=>page.evaluate(()=>saveQueue)));
      await a.evaluate(async initial=>{await chrome.storage.local.clear();await chrome.storage.local.set({snowEnabled:false,...initial});},initial);
      await Promise.all(pages.map(async page=>{await page.reload();await ready(page);}));
    };
    // Hold the actual origin lock until both tabs have queued their mutations.
    const race=async(first,second)=>{
      await a.evaluate(()=>{window.__heldLock=navigator.locks.request('yunagi-settings',()=>new Promise(resolve=>{window.__releaseLock=resolve;}));});
      await a.waitForFunction(()=>typeof window.__releaseLock==='function');
      const writes=[a.evaluate(first),b.evaluate(second)];
      await a.waitForFunction(async()=>{const state=await navigator.locks.query();return state.pending.filter(lock=>lock.name==='yunagi-settings').length===2;});
      await a.evaluate(()=>{__releaseLock();delete window.__releaseLock;});
      const result=await Promise.all(writes);
      assert.deepEqual(result,[true,true]);
      await Promise.all(pages.map(page=>page.evaluate(()=>saveQueue)));
    };
    await Promise.all(pages.map(ready));
    await reset({focusTasks:[]});
    for(let run=0;run<4;run++) {
      await race(
        ()=>{settings.focusTasks.push({id:newItemId(),text:'A '+settings.focusTasks.length,done:false});return saveSettings();},
        ()=>{settings.focusTasks.push({id:newItemId(),text:'B '+settings.focusTasks.length,done:false});return saveSettings();}
      );
      const count=(run+1)*2;
      const stored=await a.evaluate(async()=>(await chrome.storage.local.get('focusTasks')).focusTasks);
      assert.equal(stored.length,count,'both additions persist in real chrome.storage');
      assert.equal(new Set(stored.map(item=>item.id)).size,count);
      for(const page of pages) await page.waitForFunction(expected=>settings.focusTasks.length===expected,count);
    }
    await reset({bookmarks:[{name:'First',url:'https://example.com/1',color:'#112233',icon:''},{name:'Second',url:'https://example.com/2',color:'#223344',icon:''}]});
    assert.equal(await a.evaluate(()=>settings.bookmarks[0].id),await b.evaluate(()=>settings.bookmarks[0].id),'legacy identities match before migration');
    await race(
      ()=>{settings.bookmarks[0].name='Renamed';return saveSettings();},
      ()=>{settings.bookmarks[0].color='#abcdef';return saveSettings();}
    );
    const bookmarks=await a.evaluate(async()=>(await chrome.storage.local.get('bookmarks')).bookmarks);
    assert.equal(bookmarks[0].name,'Renamed');assert.equal(bookmarks[0].color,'#abcdef');
    for(const page of pages) await page.waitForFunction(()=>settings.bookmarks[0].name==='Renamed' && settings.bookmarks[0].color==='#abcdef');
    await Promise.all(pages.map(async page=>{await page.reload();await ready(page);}));
    assert.deepEqual(await b.evaluate(()=>settings.bookmarks),bookmarks,'merged values and IDs survive reload');
    assert.deepEqual(errors,[],'no uncaught extension errors');
    console.log('PASS: installed MV3 extension — native Web Locks, chrome.storage events, 4 controlled two-tab races, legacy migration, field merge and reload');
  } finally {await context.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

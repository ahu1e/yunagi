const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const source = fs.readFileSync('newtab.js', 'utf8').replace(/init\(\);\s*$/, '');
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function fixture(initial = {}) {
  const data = structuredClone(initial), listeners = [];
  let tail = Promise.resolve(), failures = 0;
  const locks = { request(_name, fn) { const result = tail.then(fn); tail = result.catch(() => {}); return result; } };
  function tab() {
    const elements = new Map();
    const element = () => ({ value: '', textContent: '', style: {}, focus() {}, classList: { contains: () => false, add() {}, remove() {} } });
    const context = {
      console: { ...console, error() {} }, crypto: webcrypto, navigator: { locks },
      URL, URLSearchParams, AbortController, structuredClone,
      setTimeout: () => 0, clearTimeout() {},
      window: { matchMedia: () => ({ matches: false }) },
      document: { body: element(), querySelector(selector) { if (!elements.has(selector)) elements.set(selector, element()); return elements.get(selector); }, querySelectorAll: () => [] },
      chrome: { storage: {
        local: {
          get: async keys => Object.fromEntries((typeof keys === 'string' ? [keys] : keys).filter(key => key in data).map(key => [key, structuredClone(data[key])])),
          set: async patch => {
            await new Promise(resolve => setImmediate(resolve));
            if (failures) { failures--; throw Error('storage unavailable'); }
            const changes = Object.fromEntries(Object.entries(patch).filter(([key, value]) => !equal(data[key], value)).map(([key, value]) => [key, { oldValue: data[key], newValue: structuredClone(value) }]));
            Object.assign(data, structuredClone(patch));
            await Promise.all(listeners.map(listener => listener(changes, 'local')));
          }
        },
        onChanged: { addListener: fn => listeners.push(fn) }
      } }
    };
    vm.createContext(context);
    vm.runInContext(source + '\nrefreshSettingsView=()=>{}; renderFocusTasks=()=>{};', context);
    return {
      run: code => vm.runInContext(code, context),
      async ready() { await this.run('loadSettings()'); this.run('setupSettingsSync()'); return this; },
      value: code => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, context))
    };
  }
  return { data, tab, failNext() { failures++; } };
}
async function twoTabs(initial) {
  const f = fixture(initial);
  const [a, b] = await Promise.all([f.tab().ready(), f.tab().ready()]);
  return { ...f, a, b };
}
(async () => {
  {
    const { data, a, b } = await twoTabs();
    await Promise.all([
      a.run(`settings.focusTasks.push({id:newItemId(),text:'A',done:false}); saveSettings()`),
      b.run(`settings.focusTasks.push({id:newItemId(),text:'B',done:false}); saveSettings()`)
    ]);
    assert.deepEqual(data.focusTasks.map(t => t.text).sort(), ['A', 'B']);
    assert.deepEqual(a.value('settings.focusTasks'), data.focusTasks);
    assert.deepEqual(b.value('settings.focusTasks'), data.focusTasks);
    assert.equal(new Set(data.focusTasks.map(t => t.id)).size, 2);
  }
  {
    const { data, a, b } = await twoTabs({bookmarks: [{name:'Legacy',url:'https://example.com',color:'#112233',icon:''}]});
    assert.equal(a.value('settings.bookmarks[0].id'), b.value('settings.bookmarks[0].id'));
    await Promise.all([
      a.run(`settings.bookmarks[0].name='Renamed'; saveSettings()`),
      b.run(`settings.bookmarks[0].color='#445566'; saveSettings()`)
    ]);
    assert.equal(data.bookmarks[0].name, 'Renamed');
    assert.equal(data.bookmarks[0].color, '#445566');
    const reloaded = await fixture(data).tab().ready();
    assert.equal(reloaded.value('settings.bookmarks[0].id'), data.bookmarks[0].id);
  }
  {
    const { data, a, b } = await twoTabs({focusTasks:[{id:'existing',text:'Old',done:false}]});
    await Promise.all([
      a.run(`settings.focusTasks=[]; saveSettings()`),
      b.run(`settings.focusTasks[0].done=true; saveSettings()`)
    ]);
    assert.deepEqual(data.focusTasks, [], 'editing a deleted task must not resurrect it');
  }
  {
    const { data, a, b } = await twoTabs();
    const first = a.run(`settings.focusTasks.push({id:newItemId(),text:'A',done:false}); saveSettings()`);
    const second = a.run(`settings.focusTasks.push({id:newItemId(),text:'B',done:false}); saveSettings()`);
    const third = b.run(`settings.focusTasks.push({id:newItemId(),text:'C',done:false}); saveSettings()`);
    await Promise.all([first, second, third]);
    assert.deepEqual(data.focusTasks.map(t => t.text).sort(), ['A','B','C'], 'queued local writes retain remote additions');
  }
  {
    const f = await twoTabs(); f.failNext();
    const first = f.a.run(`settings.focusTasks.push({id:newItemId(),text:'Retry A',done:false}); saveSettings()`);
    const next = f.a.run(`settings.focusTasks.push({id:newItemId(),text:'Retry B',done:false}); saveSettings()`);
    assert.equal(await first, false);
    assert.equal(await next, true);
    assert.deepEqual(f.data.focusTasks.map(t=>t.text), ['Retry A','Retry B'], 'failure does not turn an uncommitted addition into a deletion');
  }
  {
    const {data,a,b} = await twoTabs({focusTasks:Array.from({length:11},(_,i)=>({id:'task-'+i,text:'Task '+i,done:false}))});
    const results = await Promise.all([
      a.run(`settings.focusTasks.push({id:newItemId(),text:'Last A',done:false}); saveSettings()`),
      b.run(`settings.focusTasks.push({id:newItemId(),text:'Last B',done:false}); saveSettings()`)
    ]);
    assert.equal(data.focusTasks.length,12);
    assert.deepEqual(results,[true,false], 'a capacity conflict is reported, never silently truncated');
  }
  {
    const {data,a} = await twoTabs();
    const original = a.value('settings.bookmarks');
    assert.equal(await a.run('globalThis.removed=settings.bookmarks.splice(0,1)[0];saveSettings()'),true);
    assert.equal(await a.run('settings.bookmarks.splice(0,0,removed);saveSettings()'),true);
    assert.deepEqual(data.bookmarks,original,'Undo restores the original position');
    assert.equal(await a.run('[settings.bookmarks[0],settings.bookmarks[1]]=[settings.bookmarks[1],settings.bookmarks[0]];saveSettings()'),true);
    assert.equal(data.bookmarks[0].id,original[1].id,'an intentional reorder is persisted');
  }
  {
    const {data,a} = await twoTabs({focusTasks:[{id:'old',text:'Old',done:false}]});
    assert.equal(await a.run(`settings.focusTasks=[];saveSettings({replaceLists:true})`),true);
    assert.deepEqual(data.focusTasks,[],'backup replacement can intentionally clear a list');
    assert.equal(a.run(`normalizeBookmarkUrl('ftp://example.com')`),null);
    assert.equal(a.run(`normalizeBookmarkUrl('javascript:alert(1)')`),null);
    assert.equal(a.run(`normalizeBookmarkUrl('localhost:8080/test')`),'https://localhost:8080/test');
    assert.equal(a.run(`normalizeBookmarkUrl('example.com')`),'https://example.com');
  }
  console.log('PASS: concurrent lists, legacy IDs, field merge, deletion, queued writes, retries, limits, backup replacement and URL validation');
})().catch(error => { console.error(error); process.exitCode=1; });

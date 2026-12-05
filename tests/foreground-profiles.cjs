const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const profiles = [{id:'personal',name:'Личное'},{id:'work',name:'Работа'}];
const defaults = {profiles,activeProfileId:'personal',customWallpaper:'',customVideo:'',customForeground:'',foregroundEnabled:false,foregroundBehindWidgets:['date','clock'],brightness:76};
const foreground = 'data:image/png;base64,foreground';
const otherForeground = 'data:image/png;base64,other';
function fixture(initial = {}, local = false) {
  const state = {data:{...structuredClone(defaults),...structuredClone(initial)},writes:[],fail:false};
  const context = {
    console, structuredClone, DEFAULTS:defaults, settings:structuredClone(defaults), failedListBases:new Map(),
    document:{body:{classList:{contains:()=>false}}},
    flushPendingSave(){}, saveSettings:async()=>true, withSettingsLock:fn=>fn(),
    closeBookmarkMenu(){},refreshSettingsView(){},updateWeather(){},
    loadSettings:async()=>{context.settings={...structuredClone(defaults),...structuredClone(state.data)};},
    normalizeImportedSettings:value=>({...structuredClone(defaults),...structuredClone(value || {})}),
    newItemId:()=> 'copy',
    localStorage:{getItem:()=>JSON.stringify(state.data),setItem:(_key,value)=>{if(state.fail)throw Error('full');state.data=JSON.parse(value);}},
  };
  if (!local) context.chrome={storage:{local:{
    get:async keys=>Object.fromEntries((typeof keys==='string'?[keys]:keys).filter(key=>Object.hasOwn(state.data,key)).map(key=>[key,structuredClone(state.data[key])])),
    set:async patch=>{if(state.fail)throw Error('full');state.writes.push(structuredClone(patch));Object.assign(state.data,structuredClone(patch));},
    remove:async keys=>keys.forEach(key=>delete state.data[key]),
  }}};
  vm.createContext(context);vm.runInContext(fs.readFileSync('profiles.js','utf8'),context);
  return {...state,state,api:context.YunagiProfiles};
}

(async()=>{
  for (const local of [false,true]) {
    const {state,api}=fixture({customForeground:foreground,foregroundEnabled:true},local);
    await api.change('switch',{id:'work'});
    assert.equal(state.data.customForeground,'','a profile without media starts without a foreground');
    assert.equal(state.data['yunagiProfile:personal:foreground'],foreground);
    assert.equal(Object.hasOwn(state.data['yunagiProfile:personal'],'customForeground'),false,'large foreground is outside ordinary profile settings');
    state.data.customForeground=otherForeground;state.data.foregroundEnabled=true;
    await api.change('switch',{id:'personal'});
    assert.equal(state.data.customForeground,foreground,'switching back restores original foreground');
    assert.equal(state.data['yunagiProfile:work:foreground'],otherForeground);
    const light=await api.snapshot('work');
    assert.equal(Object.hasOwn(light,'customForeground'),false,'ordinary inactive writes do not load image bytes');
    assert.equal((await api.snapshot('work',true)).customForeground,otherForeground);
    await api.persist({brightness:91},'work',true,light);
    assert.equal(state.data['yunagiProfile:work:foreground'],otherForeground,'ordinary late writes preserve media');
    if (!local) assert.equal(Object.hasOwn(state.writes.at(-1),'yunagiProfile:work:foreground'),false,'ordinary late writes do not rewrite media');
    await api.persist({customForeground:foreground},'work',true,await api.snapshot('work'));
    assert.equal(state.data['yunagiProfile:work:foreground'],foreground,'a late media write goes to its original profile');
    await api.change('create',{name:'Копия'});
    assert.equal(state.data['yunagiProfile:copy:foreground'],foreground);
    const backup=await api.exportWorkspace();
    assert.equal(backup.settings.customForeground,foreground);
    assert.equal(backup.profileArchives.find(a=>a.id==='work').settings.customForeground,foreground);
    state.data.customForeground='';state.data['yunagiProfile:work:foreground']='';
    await api.restore(backup.settings,backup.profileArchives);
    assert.equal(state.data.customForeground,foreground);
    assert.equal(state.data['yunagiProfile:work:foreground'],foreground);
    await api.restore({brightness:80},[],true);
    assert.equal(state.data.customForeground,'','old backups safely clear foreground in the active profile');
    assert.equal(state.data['yunagiProfile:work:foreground'],foreground,'legacy restore preserves other profiles');
    const before=structuredClone(state.data);state.fail=true;
    await assert.rejects(api.restore(backup.settings,backup.profileArchives),/full/);
    assert.deepEqual(state.data,before,'a failed backup restore leaves all foregrounds intact');state.fail=false;
    await api.change('delete',{id:'copy'});
    assert.equal(Object.hasOwn(state.data,'yunagiProfile:copy:foreground'),false,'deleting a profile removes its foreground');
  }
  console.log('PASS: per-profile foreground archives, switches, copies, late writes, export/restore, quota failure and deletion (extension and local fallback)');
})().catch(error=>{console.error(error);process.exitCode=1;});

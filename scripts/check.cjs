const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
process.chdir(root);
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/^\uFEFF/,'');
const manifest=JSON.parse(read('manifest.json'));
assert.equal(manifest.manifest_version,3);
assert.match(manifest.version,/^\d+(\.\d+){0,3}$/);
assert.deepEqual(manifest.permissions,['storage','unlimitedStorage','alarms']);
assert.equal(manifest.background.service_worker,'background.js');
assert.deepEqual(manifest.optional_permissions,['notifications']);
assert.equal(manifest.version,JSON.parse(read('package.json')).version);
const html=read('newtab.html'),css=read('styles.css');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'HTML ids must be unique');
for(const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
  if(!/^(https?:|data:|blob:)/.test(match[1])) assert.ok(fs.existsSync(path.join(root,match[1])),'Missing '+match[1]);
}
for(const match of css.replace(/url\("data:[^"]*"\)/g, "").matchAll(/url\(["']?([^\s"')]+)["']?\)/g)) {
  if(!/^(https?:|data:|blob:|#)/.test(match[1])) assert.ok(fs.existsSync(path.join(root,match[1])),'Missing CSS asset '+match[1]);
}
for(const [size,file] of Object.entries(manifest.icons)) {
  const png=fs.readFileSync(path.join(root,file));
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(png.readUInt32BE(16),Number(size));assert.equal(png.readUInt32BE(20),Number(size));
}
for(const file of ['newtab.js','smart-search.js','layout-workspace.js','atmosphere.js','liquid-glass.js','snow-drifts.js','tracker-core.js','background.js','profiles.js','ambient-audio.js','workspace-ui.js','game2048-core.js','game2048-ui.js','tests/atmosphere.cjs','tests/browser.cjs','tests/browser-fixture.cjs','tests/audit-regressions.cjs','tests/extension-storage.cjs','tests/workspace-browser.cjs','tests/workspace-extension.cjs','tests/workspace-layout.cjs','tests/smart-workspace-browser.cjs','tests/tracker-upgrade.cjs','tests/foreground-browser.cjs','tests/foreground-extension.cjs','tests/profile-picker.cjs','tests/game2048-browser.cjs','tests/game2048-extension.cjs','scripts/package.cjs','scripts/publish-release.cjs']) {
  const result=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});assert.equal(result.status,0,file+' syntax');
}
for(const file of ['tests/glass.cjs','tests/settings-weather.cjs','tests/storage-concurrency.cjs','tests/layout-editor.cjs','tests/smart-search-core.cjs','tests/layout-workspace.cjs','tests/bookmark-actions.cjs','tests/snow-drifts.cjs','tests/snowfall.cjs','tests/foreground-profiles.cjs','tests/game2048-core.cjs','tests/tracker-core.cjs','tests/tracker-worker.cjs','tests/publish-release.cjs']) {
  const result=spawnSync(process.execPath,[file],{stdio:'inherit'});assert.equal(result.status,0,file);
}
console.log('PASS: manifest, unique IDs, local assets, release icons, syntax and regression tests');

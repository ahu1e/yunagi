const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const publish = require('../scripts/publish-release.cjs');
(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'yunagi-release-check-'));
  try {
    fs.mkdirSync(path.join(root,'.release','dist'),{recursive:true});
    for(const file of ['manifest.json','package.json']) fs.writeFileSync(path.join(root,file),JSON.stringify({version:'2.2.0'}));
    fs.writeFileSync(path.join(root,'RELEASE.md'),'# Выпуск\n\n## 2.2.0 — 5 декабря 2026\n\nНовая версия.\n\n## 2.1.0 — раньше\n\nСтарая версия.');
    const data=Buffer.from('test archive'), digest=crypto.createHash('sha256').update(data).digest('hex');
    fs.writeFileSync(path.join(root,'.release/dist/yunagi-2.2.0.zip'),data);
    const checksum=path.join(root,'.release/dist/yunagi-2.2.0.zip.sha256');
    fs.writeFileSync(checksum,digest+'  yunagi-2.2.0.zip\n');
    const calls=[], repos={
      listReleases:async()=>({data:[]}),
      createRelease:async args=>{calls.push(['draft',args]);return {data:{id:1,draft:true}};},
      listReleaseAssets:async()=>({data:[]}),
      uploadReleaseAsset:async args=>{calls.push(['asset',args.name]);return {data:{name:args.name,state:'uploaded',size:args.data.length,digest:'sha256:'+crypto.createHash('sha256').update(args.data).digest('hex')}};},
      updateRelease:async args=>{calls.push(['publish',args]);return {data:{html_url:'test'}};}
    };
    const args={github:{rest:{repos}},context:{repo:{owner:'example',repo:'example'},sha:'a'.repeat(40)},core:{info(){}},root};
    await publish(args);
    assert.deepEqual(calls.map(call=>call[0]),['draft','asset','asset','publish']);
    assert.equal(calls[0][1].target_commitish,'a'.repeat(40)); assert.equal(calls[0][1].draft,true);
    assert.equal(calls[3][1].draft,false); assert.equal(calls[3][1].make_latest,'true');
    assert.ok(!calls[0][1].body.includes('Старая версия'));
    calls.length=0;
    repos.listReleases=async()=>({data:[{id:1,tag_name:'v2.2.0',draft:false}]});
    await publish(args); assert.equal(calls.length,0,'a retry does not alter a published release');
    fs.writeFileSync(checksum,'invalid');
    await assert.rejects(()=>publish(args),/checksum/); assert.equal(calls.length,0,'invalid artifacts cannot be published');
    console.log('PASS: verified artifacts, draft-first publication, exact commit target, release notes, safe retry and checksum rejection');
  } finally {fs.rmSync(root,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});

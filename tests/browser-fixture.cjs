const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8').replace(/^\uFEFF/, ''));
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

async function mockRemote(context) {
  await context.route('https://**/*', route => {
    const url = route.request().url();
    if (url.includes('geocoding-api')) return route.fulfill({json:{results:[{name:'Paris',latitude:48.85,longitude:2.35,admin1:'Ile-de-France',country:'France'}]}});
    if (url.includes('api.met.no')) return route.fulfill({json:{properties:{timeseries:Array.from({length:8},(_,i)=>({time:new Date(Date.now()+i*3600000).toISOString(),data:{instant:{details:{air_temperature:10+i,relative_humidity:80,wind_speed:3}},next_1_hours:{summary:{symbol_code:'rain'}}}}))}}});
    if (url.includes('raw.githubusercontent.com')) return route.fulfill({json:{version:manifest.version}});
    return route.fulfill({contentType:'image/png',body:pixel});
  });
}

async function createBrowserFixture() {
  const server = http.createServer((req,res) => {
    const filename = path.resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
    if (!filename.startsWith(root+path.sep) || !fs.existsSync(filename) || fs.statSync(filename).isDirectory()) {res.writeHead(404);res.end();return;}
    const type = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'}[path.extname(filename)] || 'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Content-Security-Policy':manifest.content_security_policy.extension_pages});res.end(fs.readFileSync(filename));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const executablePath=process.env.CHROME_PATH || (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined);
  let browser;
  try {
    browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
    const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await mockRemote(context);
    await context.addInitScript(version=>{
      const listeners=[];
      window.__stored={snowEnabled:false};
      window.__failNextWrites=0;
      window.__storageReads=[];
      window.__syncEvents=[];
      window.__notify=async patch=>{
        const changes=Object.fromEntries(Object.entries(patch).map(([key,value])=>[key,{oldValue:structuredClone(__stored[key]),newValue:structuredClone(value)}]));
        Object.assign(__stored,structuredClone(patch));
        await Promise.all(listeners.map(listener=>listener(changes,'local')));
      };
      window.chrome=window.chrome || {};
      chrome.runtime={getManifest:()=>({version})};
      chrome.storage={local:{
        get:async keys=>{
          __storageReads.push(keys);
          const names=typeof keys==='string'?[keys]:keys || Object.keys(__stored);
          return Object.fromEntries(names.filter(key=>Object.hasOwn(__stored,key)).map(key=>[key,structuredClone(__stored[key])]));
        },
        set:async patch=>{
          if (__failNextWrites) {__failNextWrites--;throw Error('Simulated write failure');}
          const event=__notify(patch);__syncEvents.push(event);await event;
        },
        remove:async keys=>{
          const names=typeof keys==='string'?[keys]:keys;
          await __notify(Object.fromEntries(names.map(key=>[key,undefined])));
          names.forEach(key=>delete __stored[key]);
        }
      },onChanged:{addListener:listener=>listeners.push(listener)}};
      window.__cspViolations=[];
      document.addEventListener('securitypolicyviolation',event=>__cspViolations.push(event.violatedDirective));
    },manifest.version);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    const base=`http://127.0.0.1:${server.address().port}`;
    await page.goto(base+'/newtab.html');
    await page.waitForFunction(()=>document.body.classList.contains('assets-ready') && !document.body.classList.contains('page-enter'));
    const settle=()=>page.evaluate(async()=>{await saveQueue;await Promise.all(__syncEvents);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    return {page,context,browser,base,errors,settle,async close(){await browser.close();await new Promise(resolve=>server.close(resolve));}};
  } catch(error) {if(browser) await browser.close();server.close();throw error;}
}

module.exports={createBrowserFixture,mockRemote,root,manifest,pixel};

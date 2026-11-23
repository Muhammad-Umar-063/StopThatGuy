// Actual dev and production rendering; invoke through batch5/run-browser.sh.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {dirname,resolve,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocket} from 'node:http';
import {build,preview,createServer} from 'vite';
const HERE=dirname(fileURLToPath(import.meta.url)),ROOT=resolve(HERE,'../../../..'),dev=process.argv.includes('--dev'),lifecycleOnly=process.argv.includes('--lifecycle-only'),RESULTS=resolve(ROOT,'test-results/riding',(dev?'dev':'built')+(lifecycleOnly?'-lifecycle':''));
const URL='http://127.0.0.1:5223/src/render/animation/preview.html',report={ok:false,renderMode:'Controlled real WebGL frames for stable software-renderer capture; no FPS benchmark',startedAt:new Date().toISOString(),source:JSON.parse(readFileSync(resolve(ROOT,'assets-source/vehicles/export-report.json'),'utf8')),lifecycleOnly,runtimeHashes:Object.fromEntries(['apps/client/src/render/animation/riding.ts','apps/client/src/render/animation/ik.ts','apps/client/src/render/characters/character.ts','apps/client/src/render/vehicles/vehicle.ts','apps/client/public/assets/characters/player.glb','apps/client/public/assets/characters/robber.glb','apps/client/public/assets/vehicles/bicycle.glb'].map(n=>[n,createHash('sha256').update(readFileSync(resolve(ROOT,n))).digest('hex')])),mode:dev?'dev':'built',url:URL,browser:null,renderer:null,views:[],steps:[],errors:[]};mkdirSync(RESULTS,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async(label,fn,timeout=30000)=>{const end=Date.now()+timeout;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(100);}throw new Error(`Timed out: ${label}`);};
let server,browser,profile,ws,send,expectedFailure=false;
const save=()=>writeFileSync(resolve(RESULTS,'browser.json'),JSON.stringify(report,null,2)+'\n');save();
async function stop(){ws?.close();if(browser?.pid&&browser.exitCode===null&&browser.signalCode===null){const done=new Promise(r=>browser.once('exit',r));browser.kill('SIGTERM');await Promise.race([done,sleep(2000)]);if(browser.exitCode===null&&browser.signalCode===null)browser.kill('SIGKILL');}server?.httpServer?.closeAllConnections();if(server?.close)await Promise.race([server.close(),sleep(3000)]);else if(server?.httpServer)await new Promise(r=>server.httpServer.close(r));if(profile)rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{report.failure=`Interrupted by ${signal}`;save();void stop().finally(()=>process.exit(signal==='SIGTERM'?143:130));});
const timeout=setTimeout(()=>{console.error('Riding browser gate exceeded 420 seconds');void stop().finally(()=>process.exit(1));},420000);
try{
 const config={configFile:resolve(HERE,'vite.config.mjs')};
 if(dev){server=await createServer(config);await server.listen();}else{await build(config);server=await preview(config);}
 const exe=process.env.CHROME_PATH??(process.env.PATH??'').split(delimiter).flatMap(d=>['google-chrome','chromium','chromium-browser'].map(n=>resolve(d,n))).find(existsSync);assert.ok(exe,'Chrome is required');
 profile=mkdtempSync(resolve(RESULTS,'profile-'));browser=spawn(exe,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','--disable-extensions','--use-angle=swiftshader','--enable-unsafe-swiftshader',...(process.env.CI?['--no-sandbox']:[]),'about:blank'],{stdio:'ignore'});
 const port=await until('Chrome',()=>{if(browser.exitCode!==null)throw new Error(`Chrome exited ${browser.exitCode}`);const p=resolve(profile,'DevToolsActivePort');return existsSync(p)?readFileSync(p,'utf8').split('\n')[0]:null;});
 report.browser=(await(await fetch(`http://127.0.0.1:${port}/json/version`)).json()).Browser;
 const tab=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 const pending=new Map();let seq=0;send=(method,params={})=>new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);rej(new Error(`CDP timeout ${method}`));},method==='Page.captureScreenshot'?60000:30000);pending.set(id,m=>{clearTimeout(t);m.error?rej(new Error(m.error.message)):res(m.result);});ws.send(JSON.stringify({id,method,params}));});
 ws.addEventListener('message',e=>{const m=JSON.parse(String(e.data));if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);return;}const p=m.params??{};if(m.method==='Runtime.exceptionThrown')report.errors.push(p.exceptionDetails?.exception?.description??p.exceptionDetails?.text);if(m.method==='Runtime.consoleAPICalled'&&p.type==='error')report.errors.push(p.args.map(a=>a.value??a.description).join(' '));if(m.method==='Log.entryAdded'&&p.entry?.level==='error'&&!expectedFailure)report.errors.push(`${p.entry.text} (${p.entry.url??'no URL'})`);});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result?.value;};
 const snap=()=>evaluate('window.__riding.snapshot()');
 const ready=()=>until('riding ready',async()=>{const s=await evaluate('window.__riding?.snapshot()');if(s?.state==='failed')throw new Error(s.failure);return s?.state==='ready';},60000);
 const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(resolve(RESULTS,`${name}.png`),Buffer.from(r.data,'base64'));save();};
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:URL});await ready();await evaluate('window.__riding.manualFrames()');
 for(const type of (lifecycleOnly?[]:['bicycle','scooter','lift']))for(const identity of ['player','robber']){
  await evaluate(`window.__riding.select('${type}','${identity}')`);await ready();
  for(const quality of ['low','medium']){
   await evaluate(`window.__riding.setQuality('${quality}');window.__riding.setPose({steer:0,pedal:0,yaw:0,pitch:0,roll:0,stumble:0})`);
   for(const view of [0,2]){
    await evaluate(`window.__riding.setView(${view});window.__riding.renderFrames(2)`);const s=await snap();report.renderer=s.renderer;
    assert.equal(s.vehicle.lod,quality==='low'?1:0);assert.equal(s.riders.length,type==='lift'?3:1);assert.ok(s.drawCalls>0&&s.drawCalls<120);assert.ok(s.submittedTriangles>0);if(quality==='low')assert.ok(s.submittedTriangles<250000);
    for(const r of s.riders){assert.equal(r.character.lod,quality==='low'?1:0);assert.equal(r.animation.phase,'riding');assert.equal(r.character.imageTextures,0);assert.ok(r.animation.contacts.every(c=>c.errorM<.012));}
    report.views.push(s);await shot(`${type}-${identity}-${quality}-${view===0?'chase':'side'}`);
   }
  }
  for(const steer of [-.6,.6])for(const pedal of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
   await evaluate(`window.__riding.setPose({steer:${steer},pedal:${pedal},yaw:1.5707963267948966,pitch:.3,roll:.15});window.__riding.renderFrames(1)`);
   const s=await snap();for(const r of s.riders)assert.ok(r.animation.contacts.every(c=>c.errorM<.012),JSON.stringify(r.animation));
   if(steer===.6&&pedal===Math.PI){report.views.push(s);await shot(`${type}-${identity}-yaw-slope-full-steer-half-cycle`);}
  }
  await evaluate('window.__riding.setPose({steer:0,pedal:0,yaw:0,pitch:0,roll:0,speed:3});window.__riding.advance(.25);window.__riding.setPose({speed:0});window.__riding.renderFrames(1)');const motion=await snap();assert.ok(motion.vehicle.wheelAngles.every(a=>a>0));report.steps.push({name:`${type}/${identity} cadence and articulated contacts`,vehicle:motion.vehicle});
  await evaluate('window.__riding.setPose({stumble:1});window.__riding.advance(.3);window.__riding.renderFrames(2)');const stumble=await snap();assert.ok(stumble.riders.every(r=>r.animation.stumble>.9&&r.animation.contacts.every(c=>c.errorM<.012)));await shot(`${type}-${identity}-stumble`);
  await evaluate('window.__riding.setPose({stumble:0});window.__riding.advance(.6)');
  for(const mode of ['mount','dismount'])for(const fraction of [.25,.5,.75,1]){
   await evaluate(`window.__riding.transition('${mode}',${fraction});window.__riding.renderFrames(2)`);const s=await snap();assert.ok(s.riders.every(r=>r.character.position.every(Number.isFinite)));
   if(fraction===.5){report.views.push(s);await shot(`${type}-${identity}-${mode}-half`);}
   if(fraction===1)assert.ok(s.riders.every(r=>r.animation.phase===(mode==='mount'?'riding':'onFoot')));
  }
  await evaluate("window.__riding.transition('mount',1);window.__riding.setView(3);window.__riding.setQuality('low');window.__riding.renderFrames(2)");assert.ok((await snap()).riders.every(r=>r.character.lod===2));
  console.log(`PASS ${type}/${identity}: low/medium, all contacts, yaw/slope, full articulation, transitions, stumble and far LOD`);
 }
 await evaluate("window.__riding.select('bicycle','player')");await ready();await evaluate('window.__riding.setView(2);window.__riding.renderFrames(2)');
 const paused=new Promise(resolve=>{const handler=e=>{const m=JSON.parse(String(e.data));if(m.method==='Fetch.requestPaused'){ws.removeEventListener('message',handler);resolve(m.params.requestId);}};ws.addEventListener('message',handler);});
 await send('Fetch.enable',{patterns:[{urlPattern:'*assets/characters/player.glb*',requestStage:'Request'}]});await evaluate('void window.__riding.reload()');const requestId=await Promise.race([paused,sleep(15000).then(()=>{throw new Error('No delayed character request');})]);
 await evaluate("window.__riding.setQuality('low')");await send('Fetch.continueRequest',{requestId});await send('Fetch.disable');await ready();await evaluate('window.__riding.renderFrames(2)');assert.equal((await snap()).riders[0].character.lod,1);report.steps.push('Quality while real HTTP character load is delayed');
 const pausedCancel=new Promise(resolve=>{const handler=e=>{const m=JSON.parse(String(e.data));if(m.method==='Fetch.requestPaused'){ws.removeEventListener('message',handler);resolve(m.params.requestId);}};ws.addEventListener('message',handler);});
 await send('Fetch.enable',{patterns:[{urlPattern:'*assets/characters/player.glb*',requestStage:'Request'}]});await evaluate('void window.__riding.reload()');const cancelId=await Promise.race([pausedCancel,sleep(15000).then(()=>{throw new Error('No delayed cancellation request');})]);
 await evaluate('window.__riding.unload()');try{await send('Fetch.continueRequest',{requestId:cancelId});}catch(e){if(!/Invalid InterceptionId|Invalid interception|Invalid requestId/i.test(e.message))throw e;}await send('Fetch.disable');await sleep(200);const cancelled=await snap();assert.equal(cancelled.state,'unloaded');assert.deepEqual(cancelled.resources,cancelled.baseResources);report.steps.push('Cancelled real HTTP character load cannot attach a stale rider');
 await evaluate('window.__riding.reload()');await ready();await evaluate('window.__riding.renderFrames(2)');
 const before=await snap();for(let i=0;i<3;i++){await evaluate('window.__riding.reload()');await ready();await evaluate('window.__riding.renderFrames(2)');await sleep(50);assert.deepEqual((await snap()).resources,before.resources,'mesh/listener/resource plateau');}
 await evaluate('window.__riding.unload()');await sleep(50);const empty=await snap();assert.deepEqual(empty.resources,empty.baseResources);report.steps.push({name:'Repeated load/mount/dispose plateau',loaded:before.resources,unloaded:empty.resources});
 expectedFailure=true;await evaluate("window.__riding.reload('/deliberately-missing/')");const failure=await snap();assert.equal(failure.state,'failed');assert.match(failure.failure,/Could not load visual asset/);await shot('load-failure');assert.deepEqual(failure.resources,empty.resources);expectedFailure=false;
 await evaluate('window.__riding.reload()');await ready();await evaluate('window.__riding.renderFrames(2)');report.steps.push('Visible load failure and successful retry');
 await evaluate('window.__riding.shutdown()');const final=await snap();for(const k of ['meshes','materials','textures','skeletons','animationGroups','transformNodes'])assert.equal(final.resources[k],0);assert.deepEqual(report.errors,[]);
 const pausedStartup=new Promise(resolve=>{const handler=e=>{const m=JSON.parse(String(e.data));if(m.method==='Fetch.requestPaused'){ws.removeEventListener('message',handler);resolve(m.params.requestId);}};ws.addEventListener('message',handler);});
 await send('Fetch.enable',{patterns:[{urlPattern:'*assets/environment/*.glb*',requestStage:'Request'}]});await send('Page.navigate',{url:URL});const startupId=await Promise.race([pausedStartup,sleep(15000).then(()=>{throw new Error('No delayed environment startup');})]);
 await evaluate('window.__riding.shutdown()');try{await send('Fetch.continueRequest',{requestId:startupId});}catch(e){if(!/Invalid InterceptionId|Invalid interception|Invalid requestId/i.test(e.message))throw e;}await send('Fetch.disable');await sleep(200);const startup=await snap();assert.equal(startup.state,'disposed');for(const k of ['meshes','materials','textures','skeletons','animationGroups','transformNodes'])assert.equal(startup.resources[k],0);report.steps.push('Shutdown during delayed startup remains disposed without late failure/attachments');
 assert.deepEqual(report.errors,[]);report.ok=true;
 console.log(`PASS riding ${report.mode}: ${report.views.length} views, ${report.steps.length} checks; fixture only, clean console`);
}catch(e){report.failure=e instanceof Error?e.message:String(e);console.error(report.failure);process.exitCode=1;if(send)try{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(resolve(RESULTS,'failure.png'),Buffer.from(r.data,'base64'));}catch{}}
finally{clearTimeout(timeout);report.finishedAt=new Date().toISOString();save();await stop();process.exit(process.exitCode??0);}

// Real server + normal app. Seed 4 selects a reproducible route; world/spawns/timing
// and controls are unchanged. Trusted CDP touch/key events drive play; the separate
// assistive activation check is explicitly labeled and uses the native click API.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../../..');
const results=resolve(root,'test-results/touch');mkdirSync(results,{recursive:true});
const dev=process.argv.includes('--dev'),mode=dev?'dev':'built',quick=false;
const report={mode,quick,dataSource:'real server; authored city/default rules; deterministic route seed 4',ok:false,checks:[],errors:[]};
const processes=[],sockets=[],pages=[];let vite,profile;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pass=(name,details=true)=>{report.checks.push({name,details});console.log(`PASS ${name}`);};
async function until(name,probe,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const value=await probe();if(value)return value;await sleep(60);}throw new Error(`Timed out: ${name}`);}
function start(command,args,env=process.env){const child=spawn(command,args,{cwd:root,env,stdio:['ignore','pipe','pipe']});const tail=[];for(const s of [child.stdout,child.stderr])s.on('data',chunk=>{tail.push(String(chunk));if(tail.length>40)tail.shift();});processes.push(child);return{child,tail};}
async function stop(child){if(child.exitCode!==null||child.signalCode!==null)return;const ended=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await Promise.race([ended,sleep(2000)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await ended;}}
async function cleanup(){for(const ws of sockets)ws.close();for(const p of [...processes].reverse())await stop(p);if(vite?.close)await vite.close();else if(vite)await new Promise(r=>vite.httpServer.close(r));if(profile)rmSync(profile,{recursive:true,force:true});}
const watchdog=setTimeout(()=>{console.error('Chase acceptance exceeded 480s');void cleanup().finally(()=>process.exit(1));},480000);
try{
  const server=start(process.execPath,['--import','tsx','--conditions=stopthatguy-source','tests/integration/chase/acceptance-server.ts']);
  await until('owned server',async()=>{if(server.child.exitCode!==null)throw new Error(server.tail.join(''));if(!server.tail.join('').includes('[acceptance]'))return false;try{return(await fetch('http://127.0.0.1:2620/health')).ok;}catch{return false;}});
  const options={configFile:resolve(root,'apps/client/vite.config.ts'),root:resolve(root,'apps/client')};
  if(dev){vite=await createServer({...options,server:{host:'127.0.0.1',port:5224,strictPort:true}});await vite.listen();}
  else vite=await preview({...options,preview:{host:'127.0.0.1',port:5224,strictPort:true}});
  const executable=process.env.CHROME_PATH??(process.env.PATH??'').split(delimiter).flatMap(d=>['google-chrome','chromium','chromium-browser'].map(n=>resolve(d,n))).find(existsSync);assert.ok(executable);
  profile=mkdtempSync(resolve(results,'.chrome-'));
  // Keep normal background-tab scheduling: observer rooms still receive sockets,
  // without forcing three software-rendered 3D canvases to redraw simultaneously.
  const chrome=start(executable,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','--disable-extensions','--use-angle=swiftshader','--enable-unsafe-swiftshader',...(process.env.CI?['--no-sandbox']:[]),'about:blank']);
  const port=await until('Chrome',()=>{if(chrome.child.exitCode!==null)throw new Error(chrome.tail.join(''));const p=resolve(profile,'DevToolsActivePort');return existsSync(p)&&readFileSync(p,'utf8').split('\n')[0];});
  report.browser=(await(await fetch(`http://127.0.0.1:${port}/json/version`)).json()).Browser;
  async function open(block=false,observer=false){
    const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
    const ws=new WebSocket(target.webSocketDebuggerUrl);sockets.push(ws);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
    const pending=new Map();let id=0;
    const send=(method,params={})=>new Promise((r,j)=>{const request=++id,timer=setTimeout(()=>{pending.delete(request);j(new Error(`CDP timeout: ${method}`));},15000);pending.set(request,m=>{clearTimeout(timer);m.error?j(new Error(m.error.message)):r(m.result);});ws.send(JSON.stringify({id:request,method,params}));});
    ws.addEventListener('message',event=>{const m=JSON.parse(String(event.data));if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);return;}const p=m.params;if(m.method==='Runtime.exceptionThrown')report.errors.push(p.exceptionDetails?.exception?.description??p.exceptionDetails?.text);if(m.method==='Runtime.consoleAPICalled'&&p.type==='error')report.errors.push(p.args.map(a=>a.value??a.description).join(' '));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result?.value;};
    await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
    if(block)await send('Network.setBlockedURLs',{urls:['*assets/characters/player.glb*']});
    await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await send('Page.navigate',{url:'http://127.0.0.1:5224/'});await send('Page.bringToFront');await until('app created',()=>evaluate('!!window.chaseApp'));
    const page={send,evaluate,snapshot:()=>evaluate('window.chaseApp.inspect()')};pages.push(page);return page;
  }
  const page=await open(),points=new Map();
  const inspect=()=>page.snapshot();
  const evaluate=page.evaluate;
  const send=page.send;
  const rect=async id=>evaluate(`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height}})()`);
  const down=async(id,button)=>{points.set(id,{...await rect(button),id,force:1});await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[...points.values()].map(({x,y,id,force})=>({x,y,id,force}))});};
  // Chrome's WebTouch path releases the specified point on touchEnd (unlike its
  // synthetic-pointer feature). A touchMove subset does not release omitted fingers.
  const up=async id=>{const point=points.get(id);if(!point)return;points.delete(id);const {x,y,force}=point;await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{x,y,id,force}]});};
  const cancel=async()=>{points.clear();await send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});};
  const tap=async button=>{await down(1,button);await up(1);};
  const key=async(key,code,vk,type='press',repeat=false)=>{
    if(type!=='up')await send('Input.dispatchKeyEvent',{type:key==='Enter'?'keyDown':'rawKeyDown',key,code,windowsVirtualKeyCode:vk,autoRepeat:repeat,...(key==='Enter'?{text:'\r'}:{})});
    if(type!=='down')await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk});
  };
  const shot=async name=>{const a=await send('Page.captureScreenshot',{format:'png'});writeFileSync(resolve(results,`${mode}-${name}.png`),Buffer.from(a.data,'base64'));};
  const neutral=async()=>assert.deepEqual((await inspect()).held,{forwardHeld:false,brakeHeld:false,sprintHeld:false,interactHeld:false});
  const player=async()=>{const s=await inspect();return s.snapshot.players.find(p=>p.id===s.view.localPlayer.id);};
  await until('assets ready',async()=>(await inspect()).assetState==='ready',60000);
  await tap('nickname');await send('Input.insertText',{text:'Touch Ana'});await key('Enter','Enter',13);
  await tap('practice');await until('practice lobby',async()=>(await inspect()).view.phase==='lobby');
  await tap('ready');await until('host ready',async()=>(await inspect()).view.lobby.canStart);await tap('start');
  await until('countdown',async()=>(await inspect()).view.phase==='countdown');assert.equal((await inspect()).touch.active,false);
  await until('chase',async()=>(await inspect()).inputActive);await shot('landscape');
  assert.equal((await inspect()).view.actions?.interact,null);
  assert.equal((await inspect()).view.actions?.canSabotage,true);
  assert.equal(await evaluate("document.getElementById('touch-interact').disabled"),true);
  assert.equal(await evaluate("document.getElementById('touch-sabotage').disabled"),false);
  const layout=await evaluate(`(()=>{const selectors=['#touch-controls button','#hud .hud-top','#hud .hud-directions','#open-menu'];return selectors.map(s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return{id:e.id||e.className,x:r.x,y:r.y,w:r.width,h:r.height}}))})()`);
  for(const b of layout[0]){assert.ok(b.w>=48&&b.h>=48,JSON.stringify(b));assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=844&&b.y+b.h<=390,JSON.stringify(b));for(const h of layout.slice(1).flat())assert.ok(b.x+b.w<=h.x||h.x+h.w<=b.x||b.y+b.h<=h.y||h.y+h.h<=b.y,`overlap ${b.id}/${h.id}`);}
  pass('real touch lobby/start, minimum targets and HUD separation',layout);
  await send('Emulation.setSafeAreaInsetsOverride',{insets:{top:16,left:24,right:20,bottom:18}});
  await sleep(150);
  for(const id of ['touch-left','touch-forward','touch-brake','touch-right','touch-sprint','touch-capture','touch-interact','touch-sabotage','open-menu']){
    const b=await rect(id);assert.ok(b.x-b.width/2>=24&&b.x+b.width/2<=824&&b.y-b.height/2>=16&&b.y+b.height/2<=372,`safe area ${id}: ${JSON.stringify(b)}`);
  }
  await shot('safe-area');await send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,left:0,right:0,bottom:0}});
  await send('Emulation.setDeviceMetricsOverride',{width:640,height:360,deviceScaleFactor:1,mobile:true});await sleep(150);
  for(const id of ['touch-left','touch-forward','touch-brake','touch-right','touch-sprint','touch-capture','touch-interact','touch-sabotage']){const b=await rect(id);assert.ok(b.width>=48&&b.height>=48&&b.x-b.width/2>=0&&b.x+b.width/2<=640&&b.y+b.height/2<=360);}
  await shot('small-landscape');await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
  pass('emulated safe-area insets and small landscape target sizes');

  await down(1,'touch-forward');await down(2,'touch-sprint');await until('sprint movement',async()=>(await player()).speedMps>4.1);
  assert.equal((await inspect()).held.forwardHeld,true);assert.equal((await inspect()).held.sprintHeld,true);
  await down(3,'touch-right');await until('touch lane action acknowledged',async()=>(await player()).lastProcessedActionId>0);await up(3);
  assert.equal((await inspect()).held.forwardHeld,true);assert.equal((await inspect()).held.sprintHeld,true);
  await up(2);assert.equal((await inspect()).held.sprintHeld,false);assert.equal((await inspect()).held.forwardHeld,true);await up(1);await neutral();
  pass('trusted multitouch forward+sprint+action, independent finger release');
  await key('ArrowUp','ArrowUp',38,'down');await down(1,'touch-forward');await up(1);assert.equal((await inspect()).held.forwardHeld,true);
  await down(1,'touch-forward');await key('ArrowUp','ArrowUp',38,'up');assert.equal((await inspect()).held.forwardHeld,true);await up(1);await neutral();
  await until('left becomes available',()=>evaluate("!document.getElementById('touch-left').disabled"));
  const id1=(await player()).lastProcessedActionId;await key('ArrowLeft','ArrowLeft',37);await until('keyboard ACK',async()=>(await player()).lastProcessedActionId>id1);
  const id2=(await player()).lastProcessedActionId;await until('right becomes available',()=>evaluate("!document.getElementById('touch-right').disabled"));await tap('touch-right');await until('next touch ACK',async()=>(await player()).lastProcessedActionId>id2);
  pass('mixed keyboard/touch holds and monotonic server-acknowledged action IDs',{id1,id2,id3:(await player()).lastProcessedActionId});
  const beforeShove=(await player()).lastProcessedActionId;
  await tap('touch-sabotage');
  const shove=await until('touch shove acknowledged and cooldown active',async()=>{
    const state=await inspect();
    const current=state.snapshot.players.find(p=>p.id===state.view.localPlayer.id);
    const untilTick=current.status.sabotageCooldownUntilTick;
    return current.lastProcessedActionId>beforeShove && untilTick>state.snapshot.match.tick && state.view.actions?.canSabotage===false
      ? { actionId:current.lastProcessedActionId,cooldownUntilTick:untilTick } : false;
  });
  assert.equal(await evaluate("document.getElementById('touch-sabotage').disabled"),true);
  pass('trusted touch shove reaches the server and cooldown disables its control',shove);

  await down(1,'touch-forward');points.set(1,{id:1,x:420,y:160,force:1});await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[...points.values()]});assert.equal((await inspect()).held.forwardHeld,true);await up(1);await neutral();
  await key('ArrowUp','ArrowUp',38,'down');await down(1,'touch-sprint');await cancel();await neutral();
  await key('ArrowUp','ArrowUp',38,'down',true);await neutral();await key('ArrowUp','ArrowUp',38,'up');
  await evaluate("window.pointerTrace=[];window.lastTouchPointer=null;for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture','pointercancel'])document.addEventListener(type,e=>window.pointerTrace.push({type,id:e.pointerId,target:e.target.id,trusted:e.isTrusted}),{capture:true});document.getElementById('touch-forward').addEventListener('gotpointercapture',e=>window.lastTouchPointer=e.pointerId,{once:true})");
  await down(1,'touch-forward');await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[...points.values()].map(({x,y,id,force})=>({x:x+1,y,id,force}))});
  await until('native pointer capture established',()=>evaluate('window.lastTouchPointer'));
  await evaluate("document.getElementById('touch-forward').releasePointerCapture(window.lastTouchPointer)");
  await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[...points.values()].map(({x,y,id,force})=>({x:x+50,y,id,force}))});
  try{await until('native lost capture clears holds',async()=>!(await inspect()).held.forwardHeld,5000);}finally{report.pointerTrace=await evaluate('window.pointerTrace');}
  await neutral();await up(1);
  pass('pointer capture outside target, cancellation and native lost-capture clear all input');
  await down(1,'touch-forward');const background=await open();await until('page hidden',()=>evaluate("document.visibilityState==='hidden'"));await neutral();
  await send('Page.bringToFront');await up(1);await neutral();await background.evaluate('window.chaseApp.shutdown()');
  pass('real background/visibility suspension requires fresh input');
  await down(1,'touch-forward');await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await until('portrait guidance',()=>evaluate("!document.getElementById('rotate-guide').hidden"));await neutral();assert.equal((await inspect()).inputActive,false);await up(1);await shot('portrait');
  await tap('open-menu');assert.equal(await evaluate('document.activeElement.id'),'resume');await shot('portrait-menu');await tap('resume');
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});await until('landscape active',async()=>(await inspect()).inputActive);await neutral();
  await down(1,'touch-forward');await down(2,'open-menu');await up(2);await up(1);await neutral();assert.equal((await inspect()).touch.active,false);
  await key('Escape','Escape',27);assert.equal(await evaluate('document.activeElement.id'),'renderCanvas');await neutral();
  pass('rotation guidance/menu, touch menu release, keyboard Escape focus restoration');
  // Explicit AT activation API check, separate from the trusted multitouch evidence above.
  await evaluate("document.getElementById('touch-forward').click()");await until('AT hold reaches server',async()=>(await player()).speedMps>1);assert.equal((await inspect()).held.forwardHeld,true);
  await evaluate("document.getElementById('touch-forward').click()");await neutral();pass('assistive activation toggles held controls through a real send tick');
  // Wait for the ordinary seeded practice route; no accelerated clock or teleported actors.
  let lastProgress=Date.now();await until('natural escape approaches',async()=>{const s=await inspect();if(Date.now()-lastProgress>30000){console.log(`Waiting for same-rule escape, tick ${s.snapshot.match.tick}`);lastProgress=Date.now();}return s.snapshot.match.tick>=5800||s.view.phase==='results';},220000);
  if((await inspect()).view.phase==='chase')await down(1,'touch-forward');
  await until('natural terminal',async()=>(await inspect()).view.phase==='results');await neutral();assert.equal((await inspect()).touch.pointers,0);assert.equal((await inspect()).touch.active,false);await up(1);await shot('result');
  await tap('rematch');await until('rematch assets ready',async()=>{const s=await inspect();return s.view.phase==='lobby'&&s.assetState==='ready';},60000);await neutral();
  await tap('ready');await until('ready again',async()=>(await inspect()).view.lobby.canStart);await tap('start');await until('second chase',async()=>(await inspect()).inputActive);
  await down(1,'touch-forward');await stop(server.child);await until('disconnected',async()=>(await inspect()).view.connection.state==='disconnected');await neutral();assert.equal((await inspect()).touch.active,false);await up(1);await shot('disconnected');
  pass('authoritative result/rematch and server disconnect release active touches');
  await evaluate('window.chaseApp.shutdown()');await evaluate('window.chaseApp.shutdown()');
  const end=await inspect();assert.equal(end.disposed,true);assert.equal(end.touch.disposed,true);assert.equal(end.touch.captures,0);assert.equal(end.diagnostics.listeners,0);assert.equal(end.city,null);await neutral();
  pass('idempotent cleanup releases pointer capture, listeners, scene and session');
  assert.deepEqual(report.errors,[]);report.ok=true;
}catch(error){report.failure=error.stack??String(error);console.error(report.failure);process.exitCode=1;
  for(const p of pages)try{report.lastState=await p.snapshot();break;}catch{}
}finally{clearTimeout(watchdog);await cleanup();writeFileSync(resolve(results,`browser-${mode}.json`),JSON.stringify(report,null,2)+'\n');}

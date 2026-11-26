// Labelled arena with explicit test world/tuning; real server and production bootstrap.
// All gameplay actions below are trusted CDP keyboard or touchscreen events.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, preview, build } from 'vite';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../../..');
const results=resolve(root,'test-results/interactions');mkdirSync(results,{recursive:true});
const lift=process.argv.includes('--lift');
const dev=process.argv.includes('--dev'),touch=process.argv.includes('--touch'),mode=(dev?'dev':'built')+(touch?'-touch':'')+(lift?'-lift':'-borrow'),quick=process.argv.includes('--quick');
const report={mode,quick,dataSource:'labelled fixture arena; real independent rooms/server rules/keyboard and touch inputs; nearby transport; production app with explicit test options',ok:false,checks:[],errors:[]};
const processes=[],sockets=[],pages=[];let vite,profile;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pass=(name,details=true)=>{report.checks.push({name,details});console.log(`PASS ${name}`);};
async function until(name,probe,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const value=await probe();if(value)return value;await sleep(60);}throw new Error(`Timed out: ${name}`);}
function start(command,args,env=process.env){const child=spawn(command,args,{cwd:root,env,stdio:['ignore','pipe','pipe']});const tail=[];for(const s of [child.stdout,child.stderr])s.on('data',chunk=>{tail.push(String(chunk));if(tail.length>40)tail.shift();});processes.push(child);return{child,tail};}
async function stop(child){if(child.exitCode!==null||child.signalCode!==null)return;const ended=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await Promise.race([ended,sleep(2000)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await ended;}}
async function cleanup(){for(const ws of sockets)ws.close();for(const p of [...processes].reverse())await stop(p);if(vite?.close)await vite.close();else if(vite)await new Promise(r=>vite.httpServer.close(r));if(profile)rmSync(profile,{recursive:true,force:true});}
const watchdog=setTimeout(()=>{console.error('Chase acceptance exceeded 480s');void cleanup().finally(()=>process.exit(1));},480000);
try{
  const server=start(process.execPath,['--import','tsx','--conditions=stopthatguy-source','tests/integration/batch6/interactions/server.ts'],{...process.env,T026_KIND:lift?'lift':'borrow'});
  await until('owned server',async()=>{if(server.child.exitCode!==null)throw new Error(server.tail.join(''));if(!server.tail.join('').includes('[interactions-acceptance]'))return false;try{return(await fetch('http://127.0.0.1:2626/health')).ok;}catch{return false;}});
  const options={configFile:resolve(root,'apps/client/vite.config.ts'),root:resolve(root,'apps/client'),cacheDir:resolve(results,'vite-cache'),resolve:{alias:{'/transport-test-entry.mjs':resolve(root,'tests/integration/batch6/interactions/entry.mjs')}},plugins:[{name:'transport-test-entry',transformIndexHtml:{order:'pre',handler:html=>html.replace('/src/bootstrap/main.ts','/transport-test-entry.mjs')}}],define:{__T026_LIFT__:JSON.stringify(lift)},build:{outDir:resolve(results,'build'),rollupOptions:{input:resolve(root,'apps/client/index.html')}}};
  if(!dev)await build(options);
  if(dev){vite=await createServer({...options,server:{host:'127.0.0.1',port:5226,strictPort:true}});await vite.listen();}
  else vite=await preview({...options,preview:{host:'127.0.0.1',port:5226,strictPort:true}});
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
    await send('Emulation.setDeviceMetricsOverride',{width:observer?640:1280,height:observer?360:720,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:'http://127.0.0.1:5226/'});await send('Page.bringToFront');await until('app created',()=>evaluate('!!window.chaseApp'));
    const page={send,evaluate,snapshot:()=>evaluate('window.chaseApp.inspect()')};pages.push(page);return page;
  }
  const key=async(p,key,code,vk,type='press',modifiers=0)=>{
    const button=p.touchGameplay&&({ArrowUp:'touch-forward',ArrowDown:'touch-brake',KeyE:'touch-interact'})[code];
    if(button){
      p.points??=new Map();
      if(type!=='up'){
        const point=await p.evaluate(`(()=>{const e=document.getElementById(${JSON.stringify(button)});if(e.disabled)throw Error('disabled touch action');const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:1,force:1}})()`);
        p.points.set(code,point);await p.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      }
      if(type!=='down'){const point=p.points.get(code);assert.ok(point);await p.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[point]});p.points.delete(code);}
      return;
    }
    if(type!=='up')await p.send('Input.dispatchKeyEvent',{type:key==='Enter'?'keyDown':'rawKeyDown',key,code,windowsVirtualKeyCode:vk,modifiers,...(key==='Enter'?{text:'\r'}:{})});
    if(type!=='down')await p.send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk,modifiers});
  };
  const enter=p=>key(p,'Enter','Enter',13),tab=p=>key(p,'Tab','Tab',9),up=(p,type)=>key(p,'ArrowUp','ArrowUp',38,type),shift=(p,type)=>key(p,'Shift','ShiftLeft',16,type);
  const tabTo=async(p,id)=>{await p.send('Page.bringToFront');for(let i=0;i<30;i++){if(await p.evaluate('document.activeElement.id')===id)return;await tab(p);}throw new Error(`Keyboard cannot reach ${id}; focused ${await p.evaluate('document.activeElement.id')}`);};
  const shot=async(p,name)=>{const image=await p.send('Page.captureScreenshot',{format:'png'});writeFileSync(resolve(results,`${mode}-${name}.png`),Buffer.from(image.data,'base64'));};
  async function choose(p,name,button){await p.send('Page.bringToFront');await until('assets ready and painted',async()=>{const s=await p.snapshot();if(s.assetState==='failed')throw new Error(s.assetError);return s.assetState==='ready'&&s.city.frames>=2;},60000);await tabTo(p,'nickname');await p.send('Input.insertText',{text:name});await enter(p);await tabTo(p,button);await enter(p);}
  const host=await open();await choose(host,'Ana','create');
  const lobby=await until('host lobby',async()=>(await host.snapshot()).view.lobby);await shot(host,'lobby');
  const guest=await open(false,true);await choose(guest,'Bruno','join');await tabTo(guest,'room-code');await guest.send('Input.insertText',{text:lobby.roomCode});await enter(guest);
  await until('two sessions',async()=>(await host.snapshot()).view.lobby?.players.length===2);
  assert.notEqual((await host.snapshot()).view.localPlayer.id,(await guest.snapshot()).view.localPlayer.id);
  await tabTo(guest,'ready');await enter(guest);await tabTo(host,'ready');await enter(host);await until('ready ACK',async()=>(await host.snapshot()).view.lobby.canStart);
  await tabTo(host,'start');await enter(host);
  await until('chase',async()=>(await host.snapshot()).view.phase==='chase');
  const localId=(await host.snapshot()).view.localPlayer.id;
  const local=async()=>(await host.snapshot()).snapshot.players.find(p=>p.id===localId);
  await tabTo(host,'renderCanvas');await host.send('Page.bringToFront');
  if(touch){
    await host.send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
    await host.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await until('touch controls visible',()=>host.evaluate("document.querySelector('#touch-forward').getBoundingClientRect().width>0"));
    host.touchGameplay=true;
  }
  const initial=await host.snapshot();assert.equal(initial.view.actions.interact,lift?'boardLift':'borrow');
  assert.match(await host.evaluate("document.querySelector('#transport-title').textContent"),lift?/Board lift/:/Borrow/);
  await shot(host,'available');
  await key(host,'e','KeyE',69);
  if(!lift){
    await until('authoritative exchange',async()=>(await host.snapshot()).transport.state==='exchanging');
    assert.equal((await local()).vehicleId,null);assert.equal((await host.snapshot()).transport.busy,true);
    // A duplicate physical E while the exchange is pending cannot become another queued action.
    const action=(await host.snapshot()).transport.highestAction;host.touchGameplay=false;await key(host,'e','KeyE',69);host.touchGameplay=touch;
    assert.equal((await host.snapshot()).transport.highestAction,action);
    await shot(host,'exchange');
  }
  await until('authoritative transport confirmed',async()=>(await local()).locomotion===(lift?'passenger':'scooter'));
  const vehicleId=(await local()).vehicleId;
  await until('independent observer agrees',async()=>{const s=(await guest.snapshot()).snapshot,v=s.vehicles.find(v=>v.id===vehicleId);return lift?v.passengerIds.includes(localId):v.ownerId===localId;});
  await until('real rider attached',async()=>{const r=(await host.snapshot()).city.actors.riders.find(r=>r.id===localId);return r?.phase==='riding'&&r.vehicleId===vehicleId;});
  assert.ok((await host.snapshot()).city.actors.riders.find(r=>r.id===localId).contacts.every(c=>c.errorM<.012));
  assert.equal((await host.snapshot()).transport.state,'confirmed');await shot(host,'confirmed');
  pass('keyboard/touch authoritative request, progress, confirmation and independent observer binding');
  const layout=await host.evaluate(`(()=>{const a=document.querySelector('#transport-feedback').getBoundingClientRect(),b=document.querySelector('#touch-controls').getBoundingClientRect();return{card:{x:a.x,y:a.y,right:a.right,bottom:a.bottom},width:innerWidth,height:innerHeight,touchTop:b.y,live:document.querySelector('#transport-announcement').getAttribute('aria-live')}})()`);
  assert.ok(layout.card.x>=0&&layout.card.right<=layout.width&&layout.card.bottom<=layout.height);assert.equal(layout.live,'polite');
  if(touch){
    await host.send('Emulation.setDeviceMetricsOverride',{width:640,height:360,deviceScaleFactor:1,mobile:true});await sleep(150);
    await shot(host,'small-landscape');
    const compact=await host.evaluate(`(()=>{const a=document.querySelector('#transport-feedback').getBoundingClientRect(),b=document.querySelector('.hud-directions').getBoundingClientRect(),t=document.querySelector('.hud-top').getBoundingClientRect();return{top:a.top,bottom:a.bottom,hudBottom:t.bottom,directionsTop:b.top}})()`);
    assert.ok(compact.top>=compact.hudBottom&&compact.bottom<=compact.directionsTop,`transport feedback overlaps HUD at 640x360: ${JSON.stringify(compact)}`);
    await host.send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});pass('transport feedback separation at 640x360');
  }
  // Menu clears local holds, resumes with focus and does not change authoritative ownership.
  await key(host,'Escape','Escape',27);await until('menu opens',()=>host.evaluate("document.querySelector('#chase-menu').open"));
  assert.equal((await host.snapshot()).inputActive,false);assert.equal((await host.snapshot()).transport.pendingAction,null);
  await key(host,'Escape','Escape',27);assert.equal(await host.evaluate('document.activeElement.id'),'renderCanvas');
  if(lift){await until('lift leaves stop',async()=>(await local()).speedMps>0);assert.equal((await host.snapshot()).view.actions.interact,null);await shot(host,'moving');pass('moving lift has no exit cue');}
  await until('safe exit cue',async()=>(await host.snapshot()).view.actions.interact===(lift?'exitLift':'dismount'));
  await key(host,'e','KeyE',69);await until('safe exit',async()=>(await local()).locomotion==='onFoot');
  await until('exit feedback',async()=>(await host.snapshot()).transport.title===(lift?'Left the lift':'Back on foot'));
  await shot(host,'exited');pass('safe exit and menu focus/input lifecycle');
  for(const p of [host,guest]){await p.evaluate('window.chaseApp.shutdown()');assert.equal((await p.snapshot()).disposed,true);assert.equal((await p.snapshot()).transport.disposed,true);}
  pass('room and app cleanup');assert.deepEqual(report.errors,[]);report.ok=true;
}catch(error){for(const [i,p] of pages.entries()){try{const s=await p.snapshot();report[`failureState${i}`]={phase:s.view.phase,transport:s.transport,local:s.view.localPlayer,actions:s.view.actions,vehicles:s.snapshot?.vehicles};}catch{}}report.failure=error.stack??String(error);console.error(report.failure);process.exitCode=1;}
finally{clearTimeout(watchdog);await cleanup();writeFileSync(resolve(results,`browser-${mode}.json`),JSON.stringify(report,null,2)+'\n');}

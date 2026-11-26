// Real normal app and authored city. CDP keyboard drives gameplay; an injected WebSocket subclass only faults transport.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, preview, build } from 'vite';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const results=resolve(root,'test-results/reconnect/browser');mkdirSync(results,{recursive:true});
const dev=process.argv.includes('--dev'),touch=process.argv.includes('--touch'),mode=(dev?'dev':'built')+(touch?'-touch':''),quick=process.argv.includes('--quick');
const combined=process.env.T028_COMBINED==='1';
const report={mode,quick,combined,dataSource:'normal client, independent real rooms, authored city/default rules; transport fault injection only',ok:false,checks:[],errors:[]};
const processes=[],sockets=[],pages=[];let vite,profile;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pass=(name,details=true)=>{report.checks.push({name,details});console.log(`PASS ${name}`);};
async function until(name,probe,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const value=await probe();if(value)return value;await sleep(60);}throw new Error(`Timed out: ${name}`);}
function start(command,args,env=process.env){const child=spawn(command,args,{cwd:root,env,stdio:['ignore','pipe','pipe']});const tail=[];for(const s of [child.stdout,child.stderr])s.on('data',chunk=>{tail.push(String(chunk));if(tail.length>40)tail.shift();});processes.push(child);return{child,tail};}
async function stop(child){if(child.exitCode!==null||child.signalCode!==null)return;const ended=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await Promise.race([ended,sleep(2000)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await ended;}}
async function cleanup(){for(const ws of sockets)ws.close();for(const p of [...processes].reverse())await stop(p);if(vite?.close)await vite.close();else if(vite)await new Promise(r=>vite.httpServer.close(r));if(profile)rmSync(profile,{recursive:true,force:true});}
const watchdog=setTimeout(()=>{console.error('Chase acceptance exceeded 480s');void cleanup().finally(()=>process.exit(1));},480000);
try{
  const server=start(process.execPath,['--import','tsx','--conditions=stopthatguy-source','tests/integration/reconnect/server.ts']);
  await until('owned server',async()=>{if(server.child.exitCode!==null)throw new Error(server.tail.join(''));if(!server.tail.join('').includes('[reconnect-acceptance]'))return false;try{return(await fetch('http://127.0.0.1:2628/health')).ok;}catch{return false;}});
  const options={configFile:resolve(root,'apps/client/vite.config.ts'),root:resolve(root,'apps/client'),define:{'import.meta.env.VITE_SERVER_URL':JSON.stringify('http://127.0.0.1:2628')},build:{outDir:resolve(results,'build')}};
  if(!dev)await build(options);
  if(dev){vite=await createServer({...options,server:{host:'127.0.0.1',port:5228,strictPort:true}});await vite.listen();}
  else vite=await preview({...options,preview:{host:'127.0.0.1',port:5228,strictPort:true}});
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
    const send=(method,params={})=>new Promise((r,j)=>{const request=++id,timer=setTimeout(()=>{pending.delete(request);j(new Error(`CDP timeout: ${method}`));},30000);pending.set(request,m=>{clearTimeout(timer);m.error?j(new Error(m.error.message)):r(m.result);});ws.send(JSON.stringify({id:request,method,params}));});
    ws.addEventListener('message',event=>{const m=JSON.parse(String(event.data));if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);return;}const p=m.params;if(m.method==='Runtime.exceptionThrown')report.errors.push(p.exceptionDetails?.exception?.description??p.exceptionDetails?.text);if(m.method==='Runtime.consoleAPICalled'&&p.type==='error'){const text=p.args.map(a=>a.value??a.description).join(' ');if(!text.includes('net::ERR_BLOCKED_BY_CLIENT'))report.errors.push(text);}});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result?.value;};
    await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.recoverySockets=[];const NativeSocket=window.WebSocket;window.WebSocket=class extends NativeSocket{constructor(...args){super(...args);window.recoverySockets.push(this)}};`});
    if(block)await send('Network.setBlockedURLs',{urls:['*assets/characters/player.glb*']});
    await send('Emulation.setDeviceMetricsOverride',{width:observer?640:1280,height:observer?360:720,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:'http://127.0.0.1:5228/'});await send('Page.bringToFront');await until('app created',()=>evaluate('!!window.chaseApp'));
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
  const shot=async(p,name)=>{const image=await p.send('Page.captureScreenshot',{format:'png'});writeFileSync(resolve(results,`${mode}${combined?'-combined':''}-${name}.png`),Buffer.from(image.data,'base64'));};
  async function choose(p,name,button){await p.send('Page.bringToFront');await until('assets ready and painted',async()=>{const s=await p.snapshot();if(s.assetState==='failed')throw new Error(s.assetError);return s.assetState==='ready'&&s.city.frames>=2;},60000);await tabTo(p,'nickname');await p.send('Input.insertText',{text:name});await enter(p);await tabTo(p,button);await enter(p);}
  const host=await open();await choose(host,'Ana','create');
  const lobby=await until('host lobby',async()=>(await host.snapshot()).view.lobby);await shot(host,'lobby');
  const guest=await open(false,true);await choose(guest,'Bruno','join');await tabTo(guest,'room-code');await guest.send('Input.insertText',{text:lobby.roomCode});await enter(guest);
  const joined=await until('two authenticated sessions have received their lobby state',async()=>{
    const [{view:hostView},{view:guestView}]=await Promise.all([host.snapshot(),guest.snapshot()]);
    if(hostView.lobby?.players.length===2 && guestView.lobby?.players.length===2
      && hostView.localPlayer && guestView.localPlayer) return [hostView.localPlayer.id,guestView.localPlayer.id];
    return false;
  });
  assert.notEqual(joined[0],joined[1]);
  await tabTo(guest,'ready');await enter(guest);await tabTo(host,'ready');await enter(host);await until('ready ACK',async()=>(await host.snapshot()).view.lobby.canStart);
  await tabTo(host,'start');await enter(host);
  await until('chase',async()=>(await host.snapshot()).view.phase==='chase');
  const localId=(await host.snapshot()).view.localPlayer.id;
  const local=async()=>(await host.snapshot()).snapshot.players.find(p=>p.id===localId);
  await tabTo(host,'renderCanvas');await host.send('Page.bringToFront');
  await up(host,'down');await until('authoritative movement',async()=>(await local()).speedMps>1);
  const before=(await local()).pose.position;
  const beforeDropFrames=combined?(await host.snapshot()).city.frames:null;
  await host.send('Network.setBlockedURLs',{urls:['*rooms/resume*']});
  await host.evaluate("window.recoverySockets.filter(s=>s.readyState===1 && s.url.includes(':2628')).forEach(s=>s.close())");
  await until('recovery UI',async()=>(await host.snapshot()).view.connection.state==='reconnecting');
  await until('observer grace state',async()=>(await guest.snapshot()).snapshot.players.find(p=>p.id===localId).connection==='disconnected');
  assert.equal((await host.snapshot()).inputActive,false);
  await shot(host,'recovering');
  await up(host,'up');await sleep(800);
  const grace=(await guest.snapshot()).snapshot.players.find(p=>p.id===localId);
  assert.equal(grace.participation,'active');assert.ok(grace.speedMps<1);
  assert.equal((await guest.snapshot()).snapshot.match.hostId,(await guest.snapshot()).view.localPlayer.id);
  if(combined){
    const hostGrace=await host.snapshot();
    assert.equal(hostGrace.assetState,'ready','dropping a socket must not reload the city');
    assert.ok(hostGrace.city.frames>=beforeDropFrames,'existing city must survive recovery');
    const statusVisible=await host.evaluate(`[...document.querySelectorAll('[role=status], [aria-live]')].some(element =>
      /reconnect|recover/i.test(element.textContent ?? '') && element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility === 'visible')`);
    assert.ok(statusVisible,'visible accessible status during recovery');
    await guest.send('Page.bringToFront');
    const graceFrames=(await guest.snapshot()).city.frames;
    const shown=await until('observe disconnected player after rendering',async()=>{
      const state=await guest.snapshot();
      return state.city.frames>graceFrames?state:false;
    },6000);
    assert.equal(shown.snapshot.players.find(p=>p.id===localId).connection,'disconnected');
    assert.ok(shown.city.actors.riders.some(rider=>rider.id===localId),'disconnected competitor stays visible');
    await host.send('Page.bringToFront');
  }
  await host.send('Network.setBlockedURLs',{urls:[]});
  await until('same session restored',async()=>(await host.snapshot()).view.connection.state==='connected');
  assert.equal((await host.snapshot()).view.localPlayer.id,localId);
  await until('city ready after recovery',async()=>(await host.snapshot()).assetState==='ready',60000);
  if(combined){
    assert.ok((await host.snapshot()).city.frames>=beforeDropFrames,'resuming must preserve the same city');
    await until('keyboard focus restored after the resumed snapshot',()=>host.evaluate("document.activeElement.id === 'renderCanvas'"),6000);
    pass('visible accessible recovery status, continuous scene, retained actor and restored keyboard focus');
  }
  await tabTo(host,'renderCanvas');await up(host,'down');await until('fresh keyboard input',async()=>(await local()).speedMps>1);await up(host,'up');
  assert.ok(Math.hypot((await local()).pose.position.x-before.x,(await local()).pose.position.z-before.z)>0);
  assert.equal((await host.snapshot()).diagnostics.pendingActions,0);await shot(host,'recovered');
  pass('same identity recovery, neutral grace, host transfer and fresh keyboard input');

  await host.send('Network.setBlockedURLs',{urls:['*rooms/resume*']});
  await host.evaluate("window.recoverySockets.filter(s=>s.readyState===1 && s.url.includes(':2628')).forEach(s=>s.close())");
  await until('second grace',async()=>(await host.snapshot()).view.connection.state==='reconnecting');
  // Let the transport deadline elapse without continuously snapshotting a software-rendered page.
  await sleep(15500);
  await host.send('Page.bringToFront');
  await until('15-second recovery expiry',async()=>['disconnected','failed'].includes((await host.snapshot()).view.connection.state),22000);
  await until('observer forfeit',async()=>(await guest.snapshot()).snapshot.players.find(p=>p.id===localId).connection==='left');
  assert.equal((await host.snapshot()).snapshot,null);assert.equal((await host.snapshot()).inputActive,false);
  assert.ok((await host.snapshot()).view.messages.some(m=>/expired|restarted/.test(m.text)));
  await until('room selection visible',()=>host.evaluate("document.querySelector('#nickname')?.getClientRects().length > 0 || !document.querySelector('#lobby')?.hidden"),60000);
  await shot(host,'expired');pass('real15-second expiry returns to room selection and forfeits seat');
  await host.send('Network.setBlockedURLs',{urls:[]});
  for(const page of [host,guest]){await page.evaluate('window.chaseApp.shutdown()');await page.evaluate('window.chaseApp.shutdown()');const s=await page.snapshot();assert.equal(s.disposed,true);assert.equal(s.diagnostics.listeners,0);assert.equal(s.diagnostics.pendingFrames,0);}
  pass('repeated normal-app disposal clears client listeners and input');
  assert.deepEqual(report.errors,[]);report.ok=true;
}catch(error){report.failure=error.stack??String(error);console.error(report.failure);process.exitCode=1;}
finally{clearTimeout(watchdog);writeFileSync(resolve(results,`${mode}${combined?'-combined':''}.json`),JSON.stringify(report,null,2)+'\n');await cleanup();}

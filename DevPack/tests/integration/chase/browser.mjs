// Real server + normal app. Seed 4 selects a reproducible route; world/spawns/timing
// and controls are unchanged. All gameplay actions below are trusted CDP keyboard events.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const results=resolve(root,'test-results/chase');mkdirSync(results,{recursive:true});
const dev=process.argv.includes('--dev'),mode=dev?'dev':'built',quick=process.argv.includes('--quick');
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
  if(dev){vite=await createServer({...options,server:{host:'127.0.0.1',port:5220,strictPort:true}});await vite.listen();}
  else vite=await preview({...options,preview:{host:'127.0.0.1',port:5220,strictPort:true}});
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
    await send('Page.navigate',{url:'http://127.0.0.1:5220/'});await send('Page.bringToFront');await until('app created',()=>evaluate('!!window.chaseApp'));
    const page={send,evaluate,snapshot:()=>evaluate('window.chaseApp.inspect()')};pages.push(page);return page;
  }
  const key=async(p,key,code,vk,type='press',modifiers=0)=>{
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
  let practice;
  if(!quick){practice=await open(false,true);await choose(practice,'Practice','practice');await until('practice lobby',async()=>(await practice.snapshot()).view.lobby);await tabTo(practice,'ready');await enter(practice);await until('practice ready',async()=>(await practice.snapshot()).view.lobby.canStart);await tabTo(practice,'start');await enter(practice);}
  await tabTo(host,'start');await enter(host);
  await until('countdown',async()=>(await host.snapshot()).view.phase==='countdown');
  await key(host,'Escape','Escape',27);assert.equal(await host.evaluate('document.activeElement.id'),'resume');
  assert.equal((await host.snapshot()).inputActive,false);await key(host,'Escape','Escape',27);
  await until('chase',async()=>{const s=await host.snapshot();if(['failed','disconnected'].includes(s.view.connection.state))throw new Error(JSON.stringify(s.view.connection));return s.view.phase==='chase';});
  pass('keyboard create/join/ready/start with two independent server sessions; countdown and intro accepted');
  const initial=await host.snapshot(),localId=initial.view.localPlayer.id;
  assert.equal(initial.snapshot.match.versions.worldVersion,'lisbon-city-2');assert.ok(initial.view.actions);assert.ok(initial.view.robber);
  await shot(host,'chase-start');
  await tabTo(host,'renderCanvas');await key(host,'Escape','Escape',27);assert.equal(await host.evaluate('document.activeElement.id'),'resume');
  await key(host,'ArrowDown','ArrowDown',40);assert.equal(await host.evaluate('document.activeElement.id'),'reduced-motion');await enter(host);assert.equal((await host.snapshot()).view.settings.reducedEffects,true);
  await key(host,'Escape','Escape',27);assert.equal(await host.evaluate('document.activeElement.id'),'renderCanvas');
  await tab(host);assert.equal((await host.snapshot()).inputActive,true); // focus policy releases held keys; the match remains active.
  await tabTo(host,'renderCanvas');pass('Escape menu, arrow navigation, Enter setting and focus restoration; standard Tab');
  const path=['city-e-bank-out','city-e-market-west-b-back','city-e-arcade-back','city-e-west-south-a-back'];
  // IDs below are checked against published snapshot/turn cues; no simulation is run in the browser.
  path[0]=initial.snapshot.players.find(p=>p.id===localId).route.edgeId;
  report.startEdge=path[0];
  if(quick){await up(host,'down');await sleep(1400);await up(host,'up');await shot(host,'movement');pass('quick movement',{before:initial.snapshot.players[0].pose,after:(await host.snapshot()).snapshot.players[0].pose});}
  else{
    let nextIndex=1,forward=false,sprinting=false,lastTurn='',seenRobber=new Set(),seenEdges=new Set(),lastLog=Date.now();
    report.interception=[];
    const end=Date.now()+250000;
    while(Date.now()<end){
      const s=await host.snapshot(),snapshot=s.snapshot;if(snapshot.match.result)break;
      const p=snapshot.players.find(p=>p.id===localId),robber=snapshot.robber,legal=snapshot.chaseCues.find(c=>c.playerId===localId)?.legalActions;
      seenEdges.add(p.route.edgeId);seenRobber.add(`${robber.route.edgeId}:${Math.floor(robber.route.distanceM)}`);
      if(p.route.edgeId===path[nextIndex]){nextIndex++;lastTurn='';await shot(host,`junction-${nextIndex-1}`);}
      const next=path[nextIndex];
      for(const side of ['left','right'])if(legal?.[side].kind==='turn'&&legal[side].toEdgeId===next&&lastTurn!==`${p.route.edgeId}:${side}`){
        await key(host,side==='left'?'ArrowLeft':'ArrowRight',side==='left'?'ArrowLeft':'ArrowRight',side==='left'?37:39);lastTurn=`${p.route.edgeId}:${side}`;
      }
      const wait=p.route.edgeId===path.at(-1)&&(robber.route.edgeId!==path.at(-1)||robber.route.distanceM<p.route.distanceM-.5);
      const approaching=p.route.edgeId===path.at(-1)&&robber.route.edgeId===path.at(-1),gap=robber.route.distanceM-p.route.distanceM;
      // Close a gap with sprint, then match on-foot pace for the full capture
      // wind-up. Holding sprint through the target can correctly cancel capture.
      const sprintWanted=!approaching||gap>1.4;
      if(sprinting!==sprintWanted){await shift(host,sprintWanted?'down':'up');sprinting=sprintWanted;}
      if(forward===wait){await up(host,wait?'up':'down');forward=!wait;}
      if(legal?.canCapture)await key(host,'f','KeyF',70);
      if(approaching){report.interception.push({tick:snapshot.match.tick,gap,playerSpeed:p.speedMps,robberSpeed:robber.speedMps,canCapture:legal?.canCapture});if(report.interception.length>100)report.interception.shift();}
      if(Date.now()-lastLog>30000){console.log(`CHASE tick=${snapshot.match.tick} player=${p.route.edgeId}@${p.route.distanceM.toFixed(1)} robber=${robber.route.edgeId}@${robber.route.distanceM.toFixed(1)}`);lastLog=Date.now();}
      await sleep(25);
    }
    await up(host,'up');await shift(host,'up');
    const terminal=await until('capture result',async()=>(await host.snapshot()).snapshot.match.result,10000);
    assert.equal(terminal.reason,'captured');assert.equal(terminal.winnerId,localId);
    const other=await until('guest terminal',async()=>(await guest.snapshot()).snapshot.match.result);assert.deepEqual(other,terminal);
    assert.ok(seenEdges.size>=4);assert.ok(seenRobber.size>100);
    assert.equal((await host.snapshot()).view.connection.error,null,'late input must not become a failed room request');
    assert.equal(await host.evaluate("document.getElementById('result-error').textContent"),'','no rematch was attempted yet');
    assert.notDeepEqual((await host.snapshot()).city.camera,initial.city.camera);
    assert.equal(await guest.evaluate("document.getElementById('capture-feedback').textContent"),'');await shot(host,'capture-result');
    pass('unmodified city legal keyboard shortcut interception + same authoritative capture result',{terminal,seenEdges:[...seenEdges],robberPositions:seenRobber.size});
    const practiceResult=await until('same-rule practice escape',async()=>(await practice.snapshot()).snapshot.match.result,60000);assert.equal(practiceResult.reason,'escaped');
    await practice.send('Page.bringToFront');await shot(practice,'practice-escape');pass('independent practice uses same server/world/default timing and reaches escape',practiceResult);
    assert.equal(await guest.evaluate("document.getElementById('rematch').hidden"),true);
    assert.equal(await guest.evaluate('document.activeElement.id'),'leave-result');
    await tabTo(host,'rematch');await enter(host);await until('rematch lobby',async()=>(await host.snapshot()).view.phase==='lobby'&&(await guest.snapshot()).view.phase==='lobby');
    await until('scene reload after rematch',async()=>(await host.snapshot()).assetState==='ready',60000);assert.equal((await host.snapshot()).city.characters,6);pass('host-only result retry returns both clients to lobby and resets scene resources');
  }
  await host.send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});await shot(host,'narrow');

  const failed=await open(true);await until('missing asset error',async()=>(await failed.snapshot()).assetState==='failed');assert.equal(await failed.evaluate('document.activeElement.id'),'retry-assets');await shot(failed,'asset-error');
  await failed.send('Network.setBlockedURLs',{urls:[]});await enter(failed);await until('retry assets',async()=>(await failed.snapshot()).assetState==='ready',60000);pass('asset loading failure, keyboard retry and successful recovery');
  const health=await(await fetch('http://127.0.0.1:2620/health')).json();
  const old=await fetch('http://127.0.0.1:2620/rooms/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nickname:'Old',mode:'practice',versions:{protocolVersion:1,configVersion:health.configVersion,worldVersion:health.worldVersion}})});assert.equal((await old.json()).code,'versionMismatch');pass('old protocol rejected');
  for(const p of [host,guest,practice].filter(Boolean)){await p.evaluate('window.chaseApp.shutdown()');const s=await p.snapshot();assert.equal(s.disposed,true);assert.equal(s.diagnostics.listeners,0);assert.equal(s.city,null);assert.equal(s.inputActive,false);assert.equal(s.snapshot,null);}
  await stop(server.child);await tabTo(failed,'nickname');await failed.send('Input.insertText',{text:'Retry'});await enter(failed);await tabTo(failed,'practice');await enter(failed);await until('server unavailable',async()=>(await failed.snapshot()).view.connection.state==='failed');await shot(failed,'server-error');pass('server failure is readable and cleanup releases sessions/listeners/scene');
  const restarted=start(process.execPath,['--import','tsx','--conditions=stopthatguy-source','tests/integration/chase/acceptance-server.ts']);
  await until('server restarted',()=>restarted.tail.join('').includes('[acceptance]'));
  for(let i=0;i<20&&!(await failed.evaluate("document.activeElement===document.querySelector('[data-retry]')"));i++)await tab(failed);
  assert.equal(await failed.evaluate("document.activeElement===document.querySelector('[data-retry]')"),true);await enter(failed);
  await until('server retry admitted',async()=>(await failed.snapshot()).view.phase==='lobby');
  await tabTo(failed,'leave');await enter(failed);await until('left retry room',async()=>(await failed.snapshot()).view.connection.state==='idle');
  pass('keyboard retry after server recovery creates a real room; explicit leave clears it');
  await failed.evaluate('window.chaseApp.shutdown()');
  assert.deepEqual(report.errors,[]);report.ok=true;
}catch(error){report.failure=error.stack??String(error);console.error(report.failure);process.exitCode=1;
  report.failureStates=[];
  for(const p of pages)try{const s=await p.snapshot();report.failureStates.push({phase:s.view.phase,connection:s.view.connection,messages:s.view.messages,assetState:s.assetState,assetError:s.assetError,tick:s.snapshot?.match.tick,diagnostics:s.diagnostics});}catch{}
}
finally{clearTimeout(watchdog);await cleanup();writeFileSync(resolve(results,`browser-${mode}${quick?'-quick':''}.json`),JSON.stringify(report,null,2)+'\n');}

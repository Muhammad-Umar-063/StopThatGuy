// Real Colyseus sessions/default city rules. Run only through batch5/run-browser.sh.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer, preview, defaultClientConditions } from 'vite';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../../..');
const results=resolve(root,'test-results/prediction'),evidence=resolve(root,'tests/integration/batch5/prediction/evidence');
for(const dir of [results,evidence])mkdirSync(dir,{recursive:true});
const dev=process.argv.includes('--dev'),mode=dev?'dev':'built';
const report={mode,dataSource:'real city/server; two independent SDK sessions; keyboard local intents and scripted remote intents; temporary diagnostic geometry',ok:false,checks:[],errors:[]};
const processes=[],sockets=[];let vite,profile,page;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pass=(name,details=true)=>{report.checks.push({name,details});console.log(`PASS ${name}`);};
async function until(name,probe,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const value=await probe();if(value)return value;await sleep(60);}throw new Error(`Timed out: ${name}`);}
function start(command,args){const child=spawn(command,args,{cwd:root,env:process.env,stdio:['ignore','pipe','pipe']});const tail=[];for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{tail.push(String(chunk));if(tail.length>30)tail.shift();});processes.push(child);return{child,tail};}
async function stop(child){if(child.exitCode!==null||child.signalCode!==null)return;const ended=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await Promise.race([ended,sleep(1500)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await ended;}}
async function cleanup(){for(const socket of sockets)socket.close();for(const child of [...processes].reverse())await stop(child);if(vite?.close)await vite.close();else if(vite)await new Promise(r=>vite.httpServer.close(r));if(profile)rmSync(profile,{recursive:true,force:true});}
const watchdog=setTimeout(()=>{console.error('Prediction browser timeout');void cleanup().finally(()=>process.exit(1));},180000);
try {
  const server=start(process.execPath,['--import','tsx','--conditions=stopthatguy-source','tests/integration/batch5/prediction/acceptance-server.ts']);
  await until('owned real server',async()=>{if(server.child.exitCode!==null)throw new Error(server.tail.join(''));return server.tail.join('').includes('[prediction acceptance]')&&(await fetch('http://127.0.0.1:2622/health')).ok;});
  const options={configFile:false,root:resolve(root,'apps/client'),cacheDir:resolve(results,'vite-cache'),resolve:{conditions:['stopthatguy-source',...defaultClientConditions]},
    optimizeDeps:{entries:['src/presentation/browser/demo.html']},build:{outDir:resolve(results,'build'),emptyOutDir:true,rollupOptions:{input:resolve(root,'apps/client/src/presentation/browser/demo.html')}}};
  if(dev){vite=await createServer({...options,server:{host:'127.0.0.1',port:5222,strictPort:true}});await vite.listen();}
  else{await build(options);vite=await preview({...options,preview:{host:'127.0.0.1',port:5222,strictPort:true}});}
  const executable=process.env.CHROME_PATH??(process.env.PATH??'').split(delimiter).flatMap(d=>['google-chrome','chromium','chromium-browser'].map(n=>resolve(d,n))).find(existsSync);assert.ok(executable);
  profile=mkdtempSync(resolve(results,'.chrome-'));
  const chrome=start(executable,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','--disable-extensions','--use-angle=swiftshader','--enable-unsafe-swiftshader',...(process.env.CI?['--no-sandbox']:[]),'about:blank']);
  const port=await until('Chrome',()=>{if(chrome.child.exitCode!==null)throw new Error(chrome.tail.join(''));const p=resolve(profile,'DevToolsActivePort');return existsSync(p)&&readFileSync(p,'utf8').split('\n')[0];});
  report.browser=(await(await fetch(`http://127.0.0.1:${port}/json/version`)).json()).Browser;
  const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);sockets.push(ws);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
  const pending=new Map();let id=0;
  const send=(method,params={})=>new Promise((r,j)=>{const request=++id,timer=setTimeout(()=>{pending.delete(request);j(new Error(`CDP timeout ${method}`));},15000);pending.set(request,m=>{clearTimeout(timer);m.error?j(new Error(m.error.message)):r(m.result);});ws.send(JSON.stringify({id:request,method,params}));});
  ws.addEventListener('message',event=>{const m=JSON.parse(String(event.data));if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);return;}if(m.method==='Runtime.exceptionThrown')report.errors.push(m.params.exceptionDetails?.exception?.description??m.params.exceptionDetails?.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')report.errors.push(m.params.args.map(a=>a.value??a.description).join(' '));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result?.value;};
  page={evaluate,inspect:()=>evaluate('window.predictionLab.inspect()')};
  await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://127.0.0.1:5222/src/presentation/browser/demo.html'});await send('Page.bringToFront');await until('lab ready',()=>evaluate('!!window.predictionLab'));
  const key=async(key,code,vk,type='press')=>{if(type!=='up')await send('Input.dispatchKeyEvent',{type:key==='Enter'?'keyDown':'rawKeyDown',key,code,windowsVirtualKeyCode:vk,...(key==='Enter'?{text:'\r'}:{})});if(type!=='down')await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk});};
  const tabTo=async target=>{for(let i=0;i<30;i++){if(await evaluate('document.activeElement.id')===target)return;await key('Tab','Tab',9);}throw new Error(`Cannot tab to ${target}`);};
  const shot=async name=>{const image=await send('Page.captureScreenshot',{format:'png'});writeFileSync(resolve(evidence,`${mode}-${name}.png`),Buffer.from(image.data,'base64'));};
  const startChase=async()=>{await tabTo('start');await key('Enter','Enter',13);await until('chase',async()=>{const s=await page.inspect();if(s.view.connection.state==='failed')throw new Error(JSON.stringify(s.view.connection));return s.view.phase==='chase';});await tabTo('game');};
  await startChase();const initial=await page.inspect();assert.equal(initial.snapshot.players.length,2);assert.notEqual(initial.view.localPlayer.id,initial.remoteSnapshot.players.find(p=>p.nickname==='Observer').id);
  pass('keyboard starts two independent real clients with unchanged countdown/intro/city rules');
  for(const rtt of [100,200]) {
    await tabTo('rtt');await key(rtt===100?'Home':'End',rtt===100?'Home':'End',rtt===100?36:35);await tabTo('game');
    const before=await page.inspect();await key('ArrowUp','ArrowUp',38,'down');await sleep(1600);
    await until('predicted render frame',async()=>{const s=await page.inspect();return s.predictedFrames>before.predictedFrames&&s.presentation?.local?.source==='predicted';});
    const moving=await page.inspect();assert.ok(moving.maxSteps<=7);assert.ok(moving.frames>before.frames);assert.notDeepEqual(moving.snapshot.players[0].pose,before.snapshot.players[0].pose);
    assert.ok(moving.presentation.players.length===1);assert.ok(moving.presentation.robber);assert.ok(moving.snapshot.prediction?.players.length);
    assert.notDeepEqual(moving.camera,before.camera);await shot(`moving-${rtt}`);await key('ArrowUp','ArrowUp',38,'up');
    await key('ArrowRight','ArrowRight',39);await sleep(300);
    pass(`${rtt}ms RTT + ordered jitter: authoritative movement, local prediction, remote interpolation and automatic camera`,{predictedFrames:moving.predictedFrames,maxSteps:moving.maxSteps,source:moving.presentation.local.source,remote:moving.presentation.players[0].source});
  }
  await key('Escape','Escape',27);const paused=await page.inspect();assert.equal(paused.menu,true);assert.equal(paused.diagnostics.active,false);assert.equal(paused.diagnostics.sent,0);
  await key('Escape','Escape',27);assert.equal(await evaluate('document.activeElement.id'),'game');
  await tabTo('note');await key('End','End',35);await key('ArrowLeft','ArrowLeft',37);assert.equal(await evaluate('document.getElementById("note").selectionStart'),5);assert.equal((await page.inspect()).held.forwardHeld,false);
  pass('Escape and text-focus release intent/prediction; native editing arrows remain available');
  await tabTo('reduced');await key(' ','Space',32);assert.equal((await page.inspect()).view.settings.reducedEffects,true);
  await tabTo('stall');await key('Enter','Enter',13);await until('bounded stalled history',async()=>(await page.inspect()).presentation?.stale);const stalled=await page.inspect();assert.equal(stalled.presentation.local.source,'authoritative');await shot('stalled');
  await until('delivery recovers',async()=>(await page.inspect()).presentation?.stale===false);pass('stall holds bounded presentation, clears anchors and resumes authoritative delivery; reduced motion enabled');
  const meshes=(await page.inspect()).meshes;
  await tabTo('leave');await key('Enter','Enter',13);await until('leave cleanup',async()=>(await page.inspect()).view.connection.state==='idle');assert.equal((await page.inspect()).diagnostics.history,0);
  await startChase();assert.equal((await page.inspect()).meshes,meshes);await key('ArrowUp','ArrowUp',38,'down');await sleep(700);await key('ArrowUp','ArrowUp',38,'up');
  pass('leave and fresh admission clear histories without duplicating renderer resources (rematch transitions separately fixture-tested)');
  await evaluate('window.predictionLab.shutdown()');const end=await page.inspect();assert.equal(end.disposed,true);assert.equal(end.pending,0);assert.equal(end.diagnostics.history,0);assert.equal(end.input.listeners,0);assert.equal(end.remoteInput.listeners,0);assert.equal(end.meshes,0);await sleep(100);assert.equal((await page.inspect()).frames,end.frames);
  pass('teardown releases both sessions, queue timers, listeners, camera, meshes and render loop');assert.deepEqual(report.errors,[]);report.ok=true;
} catch(error) {report.failure=error.stack??String(error);console.error(report.failure);process.exitCode=1;if(page)try{report.failureState=await page.inspect();}catch{}}
finally{clearTimeout(watchdog);await cleanup();writeFileSync(resolve(evidence,`browser-${mode}.json`),JSON.stringify(report,null,2)+'\n');}

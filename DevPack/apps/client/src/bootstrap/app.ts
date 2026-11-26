import { createGameEngine } from './engine.js';
import { DEFAULT_TUNING, PROTOCOL_VERSION, type GameTuning, type WorldData, type UiViewModel } from '@stopthatguy/shared';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { createNetworkAdapter } from '../network/adapter.js';
import { attachKeyboardInput, createActionIdSequence } from '../input/keyboard/index.js';
import { attachTouchInput } from '../input/touch/index.js';
import { combineInputSamples } from '../input/composite/index.js';
import { availableTouchControls, mountTouchControls } from '../ui/touch/controls.js';
import { mountLobby } from '../ui/lobby/index.js';
import { mountChaseHud } from '../ui/hud/hud.js';
import { attachMenuNavigation } from '../ui/menu/navigation.js';
import { loadCityScene, type CityScene } from '../render/city/scene.js';
import { TransportFeedbackController } from '../presentation/vehicles/feedback.js';
import { RecoverySceneState } from '../presentation/vehicles/recovery.js';
import { mountTransportFeedback } from '../ui/interactions/feedback.js';
import './app.css';

/** Real transport only. Tests observe diagnostics but cannot inject poses, results or inputs. */
export function startChaseApp(options: {world?:WorldData;tuning?:GameTuning;endpoint?:string;acceptanceLabel?:string} = {}) {
  const world=options.world??LISBON_CITY_WORLD,tuning=options.tuning??DEFAULT_TUNING;
  const find=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
  const canvas=find<HTMLCanvasElement>('renderCanvas'), lobby=find('lobby'), hud=find('hud');
  const loading=find('loading'), loadingText=find('loading-text'), retry=find<HTMLButtonElement>('retry-assets');
  const menu=find<HTMLDialogElement>('chase-menu'), result=find<HTMLDialogElement>('chase-result');
  const menuButton=find<HTMLButtonElement>('open-menu'), resume=find<HTMLButtonElement>('resume');
  const rematch=find<HTMLButtonElement>('rematch'), status=find('status');
  const touchRoot=find('touch-controls'), rotateGuide=find('rotate-guide');
  const touchUi=mountTouchControls(touchRoot);
  const transportRoot=find('transport-feedback'),transportUi=mountTransportFeedback(transportRoot);
  const transport=new TransportFeedbackController(),recovery=new RecoverySceneState();
  find('touch-interact').setAttribute('aria-describedby','touch-help transport-title transport-detail');
  const coarse=window.matchMedia('(any-pointer: coarse)'), portrait=window.matchMedia('(orientation: portrait)');
  const hasTouch=()=>navigator.maxTouchPoints>0||coarse.matches;
  document.documentElement.dataset.touch=String(hasTouch());
  const endpoint=options.endpoint || import.meta.env.VITE_SERVER_URL || `${location.protocol}//${location.hostname}:2620`;
  const adapter=createNetworkAdapter({endpoint,presentation:{world},tuning,versions:{protocolVersion:PROTOCOL_VERSION,configVersion:tuning.configVersion,worldVersion:world.worldVersion}});
  canvas.hidden=false;
  const engine=createGameEngine(canvas);
  engine.setHardwareScalingLevel(1/(Math.min(devicePixelRatio,1.5)*.75));
  const listeners=new AbortController();
  const unmountLobby=mountLobby(lobby,adapter), unmountHud=mountChaseHud(hud,adapter);
  let city:CityScene|undefined,pending:AbortController|undefined,disposed=false,assetState='loading',assetError:string|null=null;
  let previousPhase:string|null=null,leaving=false,renderedFrames=0,rematchPending=false,rematchError=false;
  let view=adapter.getView();
  let inputEnabled=false,restoreFocusAfterResume=false;
  let menuPhase:UiViewModel['phase']=null;
  const history:{tick:number;phase:string;players:unknown;robber:unknown}[]=[];
  const nextActionId=createActionIdSequence();
  const keyboard=attachKeyboardInput({window,surface:canvas,nextActionId,onChange:publishInput,onLocalIntent:()=>openMenu()});
  const touch=attachTouchInput({window,root:touchRoot,nextActionId,onChange:publishInput,onCancel:clearAllInput});
  function clearAllInput(){
    transport.cancel();
    const enabled=inputEnabled;inputEnabled=false;
    keyboard.releaseAll();touch.releaseAll();adapter.clearInput();inputEnabled=enabled;updateTransport();
  }
  function publishInput(){
    if(!inputEnabled||disposed)return;
    const sample=combineInputSamples(keyboard.sample(),touch.sample());
    const actions=sample.actions.filter(a=>a.kind!=='interact'||!transport.get().busy);
    if(adapter.sampleInput(sample.held,actions)){transport.submitted(actions);updateTransport();}
  }
  function updateTransport(){
    const model=transport.get(),visible=assetState==='ready'&&!menu.open&&!result.open&&!leaving
      &&(view.phase==='chase'||model.state==='reconnecting')
      &&(model.state!=='unavailable'||model.title!=='Transport'||model.detail==='Waiting for transport availability.');
    transportUi.update(model,hasTouch(),visible);
    if(visible)canvas.setAttribute('aria-describedby','transport-title transport-detail');else canvas.removeAttribute('aria-describedby');
    touch.setAvailable(availableTouchControls(view).filter(c=>c!=='interact'||!model.busy));
    find('touch-interact').setAttribute('aria-busy',String(model.busy));
  }
  const listen=(id:string,action:()=>void)=>find(id).addEventListener('click',action,{signal:listeners.signal});
  const disableInput=()=>{transport.cancel();inputEnabled=false;keyboard.setGameplayActive(false);touch.setGameplayActive(false);adapter.clearInput();};
  function openMenu(){if(!city||!['countdown','intro','chase'].includes(menuPhase??'')||menu.open||result.open)return;disableInput();touchRoot.hidden=true;rotateGuide.hidden=true;menu.showModal();updateTransport();resume.focus();}
  function closeMenu(){menu.close();update(view);canvas.focus();}
  function leave(){disableInput();leaving=true;menu.close();result.close();adapter.dispatch({type:'leaveRoom'});}
  listen('open-menu',openMenu);listen('resume',closeMenu);listen('leave-game',leave);listen('leave-result',leave);
  // A second finger can open Menu while the first is holding a movement button;
  // browsers do not consistently synthesize native clicks for secondary touches.
  menuButton.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch'||event.pointerType==='pen'){event.preventDefault();openMenu();}
  },{signal:listeners.signal});
  listen('rematch',()=>{if(!view.result?.canRequestRematch||rematchPending)return;rematchPending=true;rematchError=false;rematch.disabled=true;adapter.dispatch({type:'requestRematch'});});
  listen('reduced-motion',()=>adapter.dispatch({type:'changeSettings',settings:{reducedEffects:!view.settings.reducedEffects}}));
  listen('quality',()=>adapter.dispatch({type:'changeSettings',settings:{quality:view.settings.quality==='low'?'medium':'low'}}));
  const detachMenu=attachMenuNavigation(menu,closeMenu),detachResults=attachMenuNavigation(result,()=>{});
  // During countdown/intro gameplay input remains disabled, but the local menu works.
  window.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.repeat||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='Escape'&&['countdown','intro','chase'].includes(menuPhase??'')&&(event.target===canvas||event.target===menuButton||touchRoot.contains(event.target as Node))){
      event.preventDefault();openMenu();
    }
  },{signal:listeners.signal});
  window.addEventListener('blur',clearAllInput,{signal:listeners.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearAllInput();},{signal:listeners.signal});
  window.addEventListener('focusin',event=>{const target=event.target as Node;if(target!==canvas&&!touchRoot.contains(target))clearAllInput();},{signal:listeners.signal});
  menu.addEventListener('cancel',e=>{e.preventDefault();closeMenu();},{signal:listeners.signal});
  result.addEventListener('cancel',e=>e.preventDefault(),{signal:listeners.signal});
  function update(next:UiViewModel){
    if(disposed)return;
    const oldConnection=view.connection.state;
    const oldPhase=previousPhase;view=next;previousPhase=next.phase;
    if(!next.phase||next.phase==='lobby')leaving=false;
    if(oldConnection==='connected'&&next.connection.state!=='connected')clearAllInput();
    const sceneState=recovery.update(adapter.getSnapshot(),next),playing=sceneState.playing;
    menuPhase=sceneState.snapshot?.match.phase??next.phase;
    if(sceneState.recovering)restoreFocusAfterResume=true;
    else if(next.connection.state!=='connected')restoreFocusAfterResume=false;
    lobby.hidden=playing||assetState!=='ready';hud.hidden=!playing||assetState!=='ready';
    canvas.hidden=false;canvas.tabIndex=playing?0:-1;canvas.setAttribute('aria-hidden',String(!playing));menuButton.hidden=!playing||assetState!=='ready'||next.phase==='results';
    loading.hidden=assetState==='ready';
    const touchMode=hasTouch(), rotated=touchMode&&portrait.matches;
    const menuLabel=touchMode?'Menu':'Menu · Esc';if(menuButton.textContent!==menuLabel)menuButton.textContent=menuLabel;
    const controlsVisible=playing&&assetState==='ready'&&!menu.open&&!result.open&&next.phase!=='results'&&!leaving;
    touchRoot.hidden=!controlsVisible||!touchMode||rotated;
    rotateGuide.hidden=!controlsVisible||!rotated;
    inputEnabled=controlsVisible&&sceneState.inputReady&&!rotated;
    keyboard.setGameplayActive(inputEnabled);
    touch.setGameplayActive(inputEnabled&&touchMode);
    touch.setAvailable(availableTouchControls(next));touchUi.update(next);
    if(!inputEnabled)adapter.clearInput();
    const snapshot=sceneState.snapshot;city?.update(snapshot,sceneState.view);
    transport.update(snapshot,sceneState.recovering?{...next,connection:{...next.connection,state:'reconnecting'}}:next);updateTransport();
    if(sceneState.recovering){touchRoot.hidden=true;rotateGuide.hidden=true;}
    if(restoreFocusAfterResume&&sceneState.inputReady&&assetState==='ready'&&!menu.open&&!result.open&&!leaving){restoreFocusAfterResume=false;canvas.focus();}
    if(snapshot){history.push({tick:snapshot.match.tick,phase:snapshot.match.phase,players:snapshot.players,robber:snapshot.robber});if(history.length>100)history.shift();}
    find('reduced-motion').setAttribute('aria-pressed',String(next.settings.reducedEffects));
    find('quality').textContent=next.settings.quality==='low'?'Graphics: low':'Graphics: medium';
    if(!playing){menu.close();result.close();rematchPending=false;rematchError=false;find('capture-feedback').textContent='';}
    if(next.phase==='results'&&next.result&&assetState==='ready'){
      disableInput();menu.close();
      find('result-title').textContent=next.result.outcome==='capture'?`${next.result.winner?.nickname??'A player'} caught the robber!`:'The chase has ended.';
      const reasons={escaped:'The robber reached an escape route.',timeout:'Time ran out.',allCompetitorsOut:'No competitors remain.',captured:'The server confirmed the capture.'};
      find('result-description').textContent=reasons[next.result.reason];
      find('rematch-help').textContent=next.result.canRequestRematch?'Return everyone to the lobby for another chase.':'The host can return everyone to the lobby. You can also leave.';
      rematch.hidden=!next.result.canRequestRematch;
      if(rematchPending&&next.connection.error){rematchPending=false;rematchError=true;}
      find('result-error').textContent=rematchError?'The request was rejected. Try again or leave the room.':'';
      rematch.disabled=rematchPending;
      if(!result.open){result.showModal();(rematch.hidden?find('leave-result'):rematch).focus();}
    }else if(next.phase!=='results'){result.close();rematchPending=false;rematchError=false;}
    if(next.phase==='countdown'&&oldPhase!=='countdown'){find('capture-feedback').textContent='';if(assetState==='ready')canvas.focus();}
    if(next.phase==='chase'&&oldPhase!=='chase'&&sceneState.inputReady&&assetState==='ready'&&!menu.open)canvas.focus();
    if(oldPhase&&oldPhase!=='lobby'&&!playing&&assetState==='ready')void reloadCity();
    document.documentElement.dataset.phase=next.phase??'none';
  }
  const unsubscribe=adapter.subscribe(update);
  const stopEvents=adapter.subscribeEvents(event=>{
    if (!('playerId' in event) || event.playerId!==view.localPlayer?.id) return;
    if(event.type==='captureStarted')find('capture-feedback').textContent='Capture attempt started…';
    if(event.type==='captureCancelled')find('capture-feedback').textContent=`Capture stopped: ${event.reason}. Get close, face the robber and match their pace.`;
    if(event.type==='captureResolved')find('capture-feedback').textContent='Capture confirmed.';
  });
  async function reloadCity(){
    pending?.abort();city?.dispose();city=undefined;disableInput();
    const request=new AbortController();pending=request;assetState='loading';assetError=null;
    loadingText.textContent='Loading Lisbon streets, characters and transport…';retry.hidden=true;update(adapter.getView());
    try{
      const loaded=await loadCityScene(engine,world,request.signal);
      if(disposed||request.signal.aborted){loaded.dispose();return;}
      city=loaded;assetState='ready';update(adapter.getView());
      if(view.phase==='chase')canvas.focus();
      else if(!view.phase||view.phase==='lobby')lobby.querySelector<HTMLElement>('input, button')?.focus();
    }catch(error){
      if(disposed||request.signal.aborted)return;
      assetState='failed';assetError=error instanceof Error?error.message:String(error);
      loadingText.textContent='The city could not load. Check your connection, then retry loading.';retry.hidden=false;update(adapter.getView());retry.focus();
    }finally{if(pending===request)pending=undefined;}
  }
  listen('retry-assets',()=>{void reloadCity();});
  listen('leave-loading',leave);
  // Sample held intent independently of graphics FPS; transport still caps sends at 30 Hz.
  const inputPump=setInterval(()=>{
    publishInput();
  },1000/30);
  const render=()=>{
    if(disposed||!city)return;
    city.render(Math.min(.1,engine.getDeltaTime()/1000),adapter.samplePresentation(performance.now()));renderedFrames++;
    document.documentElement.dataset.renderer='running';
    status.textContent=options.acceptanceLabel??`Lisbon · online chase · protocol v${PROTOCOL_VERSION}`;
  };
  engine.runRenderLoop(render);
  window.addEventListener('resize',()=>engine.resize(),{signal:listeners.signal});
  const deviceChanged=()=>{disableInput();document.documentElement.dataset.touch=String(hasTouch());update(adapter.getView());};
  coarse.addEventListener('change',deviceChanged,{signal:listeners.signal});
  portrait.addEventListener('change',deviceChanged,{signal:listeners.signal});
  async function shutdown(){
    if(disposed)return;disposed=true;clearInterval(inputPump);pending?.abort();listeners.abort();unsubscribe();stopEvents();detachMenu();detachResults();
    disableInput();keyboard.dispose();touch.dispose();touchUi.dispose();touchRoot.hidden=true;rotateGuide.hidden=true;unmountLobby();unmountHud();transportUi.dispose();transport.dispose();recovery.reset();menu.close();result.close();engine.stopRenderLoop(render);city?.dispose();city=undefined;engine.dispose();await adapter.dispose();
  }
  window.addEventListener('pagehide',()=>{void shutdown();},{signal:listeners.signal});
  void reloadCity();
  return {shutdown,inspect:()=>({view:adapter.getView(),snapshot:adapter.getSnapshot(),history:[...history],assetState,assetError,
    renderedFrames,transport:transport.inspect(),presentation:adapter.presentationDiagnostics(),city:city?.inspect()??null,inputActive:inputEnabled,touch:touch.inspect(),
    held:combineInputSamples({held:keyboard.held(),actions:[]},{held:touch.held(),actions:[]}).held,diagnostics:adapter.diagnostics(),disposed})};
}

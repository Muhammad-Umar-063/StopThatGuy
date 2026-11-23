/// <reference lib="dom" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInputFrame, NEUTRAL_HELD_CONTROLS } from '@stopthatguy/shared';
import { FIXTURE_CHASE_VIEW } from '@stopthatguy/test-support';
import { createActionIdSequence, createKeyboardIntentState } from '../keyboard/index.js';
import { createTouchState, TOUCH_CONTROLS } from './state.js';
import { combineInputSamples } from '../composite/index.js';
import { availableTouchControls } from '../../ui/touch/controls.js';

test('touch and keyboard use identical held/edge intents accepted at the server boundary', () => {
  for (const control of Object.keys(TOUCH_CONTROLS) as (keyof typeof TOUCH_CONTROLS)[]) {
    const keyboard=createKeyboardIntentState(createActionIdSequence()),touch=createTouchState(createActionIdSequence());
    keyboard.press(control,TOUCH_CONTROLS[control],false);touch.press(1,control);
    const sample=touch.sample();assert.deepEqual(sample,keyboard.takeSample());
    assert.equal(parseInputFrame({sequence:1,clientTimeMs:null,...sample.held,actions:sample.actions}).ok,true);
    touch.release(1);keyboard.release(control);assert.deepEqual(touch.sample(),keyboard.takeSample());
  }
});
test('multitouch supports forward, sprint and action; duplicate fingers require final release', () => {
  const touch=createTouchState(createActionIdSequence());
  touch.press(1,'forward');touch.press(2,'sprint');touch.press(3,'interact');touch.press(4,'interact');
  assert.deepEqual(touch.sample(),{held:{...NEUTRAL_HELD_CONTROLS,forwardHeld:true,sprintHeld:true,interactHeld:true},actions:[{id:1,kind:'interact'}]});
  touch.release(3);assert.equal(touch.held().interactHeld,true);touch.release(4);assert.equal(touch.held().interactHeld,false);
  assert.equal(touch.held().forwardHeld,true);assert.equal(touch.held().sprintHeld,true);
  touch.releaseAll();assert.deepEqual(touch.sample(),{held:NEUTRAL_HELD_CONTROLS,actions:[]});
  touch.press(5,'capture');assert.equal(touch.sample().actions[0]?.id,2);
});
test('composite holds survive other-device release and actions have unique monotonic shared IDs', () => {
  const ids=createActionIdSequence(40),keyboard=createKeyboardIntentState(ids),touch=createTouchState(ids);
  keyboard.press('up',TOUCH_CONTROLS.forward,false);touch.press(1,'forward');touch.press(2,'sprint');
  touch.release(1);assert.equal(combineInputSamples(keyboard.takeSample(),touch.sample()).held.forwardHeld,true);
  keyboard.release('up');assert.equal(combineInputSamples(keyboard.takeSample(),touch.sample()).held.sprintHeld,true);
  keyboard.press('f',TOUCH_CONTROLS.capture,false);touch.press(3,'interact');
  const a=touch.sample(),b=keyboard.takeSample();assert.deepEqual(combineInputSamples(b,a).actions,[{id:41,kind:'interact'},{id:42,kind:'capture'}]);
  touch.releaseAll();keyboard.releaseAll();touch.press(4,'right');assert.equal(touch.sample().actions[0]?.id,43);
  assert.throws(()=>combineInputSamples(a,a),/unique action-ID/);
});
test('same-sample opposing directions cancel across sources; cancellation drops unsampled actions', () => {
  const ids=createActionIdSequence(),keyboard=createKeyboardIntentState(ids),touch=createTouchState(ids);
  keyboard.press('left',TOUCH_CONTROLS.left,false);touch.press(1,'right');
  assert.deepEqual(combineInputSamples(keyboard.takeSample(),touch.sample()).actions,[]);
  touch.press(2,'capture');touch.releaseAll();assert.deepEqual(touch.sample().actions,[]);
});
test('touch availability fails closed for phases/departure/disconnect and follows accepted action cues', () => {
  const view=structuredClone(FIXTURE_CHASE_VIEW);
  assert.ok(availableTouchControls(view).includes('forward'));
  for(const phase of ['lobby','countdown','intro','results','closed',null] as const)assert.deepEqual(availableTouchControls({...view,phase}),[]);
  assert.deepEqual(availableTouchControls({...view,connection:{state:'disconnected',error:null}}),[]);
  assert.deepEqual(availableTouchControls({...view,localPlayer:{...view.localPlayer!,stunned:true}}),[]);
  assert.deepEqual(availableTouchControls({...view,localPlayer:{...view.localPlayer!,participation:'forfeit'}}),[]);
  assert.deepEqual(availableTouchControls({...view,actions:null}),['forward','brake']);
  assert.deepEqual(availableTouchControls({...view,actions:{left:'none',right:'turn',turnLabel:null,canSprint:false,canCapture:true,canSabotage:false,interact:null}}),['forward','brake','right','capture']);
});

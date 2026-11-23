# T023 riding presentation

This module animates the original T015 skins against T019's articulated world-space
anchors. It is a rendering component, demonstrated with **fixture state**, not a
vehicle authority implementation. D owns future normal-app/scene assembly after
reviewed manual integration of T021/T022/T023. T026 owns the complete interaction
presentation. Do not call attach from an interact key or infer success from animation.

```ts
const { RiderAnimation, advancePedalPhase } = await import('./animation/riding.js');
const rider = new RiderAnimation(existingCharacter); // borrowed assets
rider.attach(vehicle, acceptedSeatId, reconnecting);  // true skips the transfer
// Once per VEHICLE, before all its riders:
phase = advancePedalPhase(phase, presentedVehicle.speedMps, dt);
vehicle.update(dt, { ...presentedVehicle, pedalAngleRadians: phase }, distance);
rider.update(dt, {
  onFoot: lastFootPresentation,
  vehicle: presentedVehicle,
  cameraDistanceM: distance,
  stumble: acceptedVisualStumbleIntensity,
});
// Accepted dismount: supply its presented on-foot destination during updates.
rider.detach();
// Before destroying/replacing the vehicle, teleporting or rematching:
rider.reset();
rider.dispose(); // leaves the borrowed character and vehicle alive
```

`loadRidingCharacter(scene, identity, options)` composes the existing lazy character
API and returns `{character, animation, dispose}`. This wrapper owns its character;
its dispose releases both. Existing AbortSignal/timeout/failed-load behavior is
preserved, including cancellation at completion. After resolution, the caller owns
lifetime: dispose obsolete completions, release a rider before its vehicle, and
update quality on completed loads to the latest selection. No animation observers,
timers or input listeners are installed. A controller is unusable after disposal or
external character disposal. Reset immediately restores the last supplied foot pose
and its ground contact shadow. Scene disposal still cleans the character/asset owners.

`RidingFrame` is local presentation data, not a shared/wire schema. The caller updates
the vehicle exactly once, then riders with the same yaw/pitch/roll. Preserve the last
on-foot pose as the mount source; supply an accepted foot destination for dismount.
Keep the borrowed vehicle alive through the transfer or reset immediately first.
Repeated same-seat attachments are idempotent; reversing mount/dismount retains blend
weight; replacing a vehicle/seat resets the obsolete binding. `dt` is 0..0.25 seconds.
On-foot cadence uses the existing actual-speed clips. `stumble` is a supplied 0..1
visual intensity, not a stun timer/ejection/result. Frozen input records are untouched.

Two-bone IK retains the imported glTF X reflection and Babylon left-handed Y-up,
+Z-forward coordinates. Seat/hand/foot locations come exclusively from `anchorToRef`
and the selected definition. The only rig offsets are anatomical: hips 120 mm above
the seat, ankle 82 mm above the sole, rotated palm surface relative to the wrist.
Steering turns the chest and shifts the torso toward the handles; slope/roll follows
the vehicle frame. Limb length never changes. Contact diagnostics allocate only in
`inspect`; solver storage is reused. The character ground blob is hidden while
transferring/riding, leaving the vehicle blob. Existing character LOD hysteresis stays.

The .75-second mount and .65-second dismount are **abbreviated procedural transfer
blends**, with lifted feet and smoothly introduced IK poles/orientations. They are
not finished step-over or door-entry clips. Hands have a rounded palm, not articulated
finger grips. Mild stumble is an additive balance gesture with locked riding contacts;
there is no fall/ejection or arrest/victory clip. Cosmetic pedaling uses 2.8 m/revolution
and freezes at rest; wheel radius/spin remains the existing vehicle renderer's job.
None of this changes collision, route pose, ownership, speed, capture or results.

A source-level pelvis cloth surface closes the former visible saddle gap without
altering the skeleton/rest transforms or five exported locomotion clips. Character
source/GLBs/manifest reproduce normally. The approved T023-PEDAL-001 repair adds two
bicycle contact frames that counterrotate under the crank: the existing cylindrical
pedal geometry stays unchanged, but sole points no longer rotate underneath it.
Scooter/lift GLBs are byte-identical; no external art, dependency or catalog changes.

## Isolated review and acceptance

From assigned T023 DevPack, use the batch5 process lock for every Chrome command:

```sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/run-browser.sh node tests/integration/batch5/riding/browser.mjs --dev
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/run-browser.sh node tests/integration/batch5/riding/browser.mjs
```

The owned Vite config serves `/src/render/animation/preview.html` on strict port5223;
it does not modify the normal app/bootstrap or persist a server URL override.
`tests/batch5-riding.test.ts` imports the actual GLB suite and is executed by the
existing ordinary `npm test`/`npm run check` root glob. D must register the two
commands above in the central browser script at integration; they run directly here.
Evidence is in ignored `test-results/riding/{dev,built}`. Controlled WebGL frames,
scene costs and screenshots are rendering evidence, not a device FPS benchmark.

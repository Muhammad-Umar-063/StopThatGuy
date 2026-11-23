> Batch5 closed: T021–T024 accepted at `3eb758c813fe392bad3d1fd7cff32541bddd4244`. All leases released. Earlier pending/blocked notes below are historical; see integration/BATCH_5.md for combined acceptance and limits.

# Batch 5 integration seams — D, 23 November 2026

These are assembly boundaries, not evidence of cross-task completion. Each module
stays in its owner's checkout until reviewed, committed and manually integrated.

- D/T024: keyboard and touch share `createActionIdSequence()`. Composite sampling
  ORs held fields and orders unique edge IDs before existing `adapter.sampleInput`.
  Touch consumes accepted `UiViewModel.actions` and lifecycle only; no new wire
  messages, gameplay rules or keyboard-internal edits. Clear each source on global
  suspension, while an individual device release preserves the other's held intent.
- B/T022: keep `getSnapshot()` and HUD/server cues authoritative. Publish a separate
  presentation sampling API for local predicted and remote interpolated poses, plus
  reset/dispose semantics. D will call it from app/scene only after integration.
  Never derive private movement memory from an ACK; checkpoint proposals need review.
- C/T023: publish a rendering-only rider/vehicle presentation API, based on accepted
  character/vehicle definitions, with explicit attach/detach/reset/dispose. Use labeled
  fixtures until vehicle state exists. Do not edit app.ts or city/scene.ts.
- A/T021: publish authoritative vehicle/interaction semantics and exact contract/tuning
  proposals before changes. Coordinate checkpoint memory with B through D. No client
  declared capture, ownership, mounting result or winner.
- D owns root browser script registration. Workers supply their executed commands,
  fixtures/real-server distinction and exact remaining hooks in their handoffs.

Deferred combined acceptance: integrate A, then compatible reviewed B/C dependencies;
wire presentation/rider APIs in D-owned app/scene; exercise vehicle touch availability,
prediction reconciliation and rider cleanup with real sessions; rerun combined gates.
No sibling code copying, automatic Git operations or premature done status.

## Approved T022 checkpoint seam

See immutable T022/decisions/REQ-001.json in the batch5 mailbox. B owns the listed
pregranted producer/decoder/presentation paths. Snapshot tick is post-step; only
actually sampled input sequences acquire first-applied ticks, while effective held
refreshes each step. Acknowledged edge IDs and sequence ACKs remain distinct.
The send-time anchor is speculative, with both250ms and8-step caps (7 full30Hz
steps at250ms), never server-clock authority. Missing context/checkpoints disables
prediction. D consumes a separate typed presentation API after integration; HUD and
getSnapshot stay authoritative. Protocol2 and existing command/input shapes remain.

## Approved T021 vehicle and world seam

T021/decisions/REQ-002.json supersedes the original schema1-extension proposal.
A alone writes the eight newly recorded world/validator/assertion paths, including
WORLD_SCHEMA_VERSION-only versions.ts. World schema2/city-2 and provisional-5 migrate
explicit consent metadata; protocol2 remains. Legacy schema1 loads only without the
marker, and cannot supply borrow sources. Existing borrowPoint/LegalActions types
carry exchange availability/progress; no new NPC renderer is claimed. Parked owned
bicycles/scooters may retain deep-copied turn/lane geometry while resetting rider
input/stamina/capture history. Mounted prediction stays disabled; lift has separate
fixed-route state. D updates its city README and performs combined wiring only after
reviewed manual integration. B's final decoder/tick/layering requirements are recorded
in T022/decisions/REQ-001-ADDENDUM-001.json; no extra B paths or protocol change.

## Pending T021 browser registration

T021 is in_review. D verified saved final check artifacts (472 tests, no failures/skips,
smoke6frames/s>=5), compiled three-SDK room3/3, and authored-city normal-app keyboard
dev/built3/3 each with no errors. Focused29/29 and source room3/3 are reported in the
handoff. D inspected artifacts/screenshot and file ownership, without rerunning gates.
Borrow/lift SDK arenas remain labeled fixtures; no assembled rider/prediction/touch claim.

After reviewed manual integration of the runner, D will add
`test:vehicle-authority:browser` to root scripts, preserving the existing static
`test:vehicles:browser` gate and every other gate. Proposed combined command:

```sh
node tests/integration/batch5/vehicles/browser.mjs --dev && node tests/integration/batch5/vehicles/browser.mjs
```

Append that script to `test:browser` only when the integrated runner exists. Execute
both through the shared process lock. A reports strict ports2621/5221, a dedicated
ignored build output and define-only endpoint override; normal artifacts/.env remain
unchanged. Verify these properties, keyboard evidence, screenshots and cleanup at
handoff. Root scripts are not edited against absent sibling modules. This is queued
registration, not completed cross-task riding/prediction/touch acceptance.

## Approved T023 pedal contact correction

T023-PEDAL-001 repairs committed T019 sole contact through independent axle contact
pivots counterrotated beneath the bicycle crank. Existing cylindrical geometry,
VehiclePresentation.pedalAngleRadians, anchorToRef and anchor/asset IDs stay stable;
phase0 contacts stay identical. This is contact hierarchy and visual metadata only,
not a gameplay/world/protocol change. C owns the ten exact additional files recorded
in board/plan/ACTIVE; scooter/lift GLB leases permit only identical exporter rewrites.
The narrowed proposal explicitly excludes model.mjs. Source/runtime/derived output
must integrate together after full-cycle real support checks; no uncommitted copying.

## T022 final API and pending browser registration

T022 is blocked on unchanged required smoke2<5 after470 passing tests; owned real-server
lab dev/built7/7 and existing client/quick-chase browser evidence pass. D verified saved
artifacts and source fingerprints, not rerun gates. Full source instructions are in
T022 `apps/client/src/presentation/README.md`; normal app/city binding is still disabled.

After required gate resolution, review and manual integration, D will supply accepted
world/tuning through adapter `presentation: { world }` or `enablePresentation(world)`
before admission. Continue shared-owner `sampleInput`; each render frame consumes
`samplePresentation(performance.now())` poses and feeds local displayed route/pose to
the existing automatic camera. Keep getSnapshot/getView authoritative for HUD, action
availability, animation mode, ownership, capture and results. `clearInput()` suspends
intent/prediction; `suspendPresentation()` is presentation-only. `dispose()` releases
state; `enablePresentation(null)` disables the provider. Diagnostics are acceptance-only.
Revalidate city-2/provisional-5 after reviewed T021 integration; mounted prediction stays
disabled. No copying sibling uncommitted code or premature assembled acceptance.

When the runner is integrated, D will add `test:prediction:browser` to root scripts,
preserving all existing gates and appending it to `test:browser`:

```sh
node tests/integration/batch5/prediction/browser.mjs --dev && node tests/integration/batch5/prediction/browser.mjs
```

Use the batch5 process lock. Runner uses server2622/strict Vite5222, dedicated ignored
build/cache and two real SDK sessions; keyboard local inputs and scripted remote inputs
with100/200ms delay. Temporary diagnostic geometry is explicit. Quick chase coverage
omits full capture/practice; rematch/mode checks include labeled fixtures. Six-client
bandwidth profiling and physical-device performance remain unverified.

## Provisional T023 rider API and pending browser registration

C's final handoff is in_review after455 passing tests and the unchanged check retry.
D verified saved dev42views/9checks, lifecycle5checks, built42views/11checks and character
regressions, current runtime hashes and protected scooter/lift GLB hashes. Dense actual
skin/support metrics are documented in C's EVIDENCE; screenshots inspected. Initial
smoke failure and unresolved timing variation are retained. Fixture-only and abbreviated
transfer limits remain. Reviewed manual integration must precede D app/scene wiring.

`apps/client/src/render/animation/riding.ts` exports `RiderAnimation(character)` with
`attach(vehicle, seatId, immediate=false)`, `detach(immediate=false)`, `reset()`,
`update(dt, { onFoot, vehicle, cameraDistanceM, stumble? })`, `inspect()` and `dispose()`.
This borrowed controller owns no assets. `loadRidingCharacter` composes the existing
lazy character loader and owns its character load/disposal. Confirm final signatures
and ownership from the accepted handoff before assembly.

`advancePedalPhase(phase, signedSpeed, dt)` supplies cosmetic cadence. D updates each
VehicleVisual once, then every rider with that same VehiclePresentation. Accepted
server state controls attach/detach and seat identity. Retain the last on-foot pose
for mounting and supply the accepted on-foot destination when dismounting. Reset
riders before vehicle disposal/rematch. Displayed motion may consume B's reviewed
presentation poses, while modes/ownership remain server-derived. No wire/authority
change or assembled mounted-prediction claim is implied.

After acceptance and reviewed manual integration, D will register `test:riding:browser`,
retaining all existing gates and appending it to root `test:browser`:

```sh
node tests/integration/batch5/riding/browser.mjs --dev && node tests/integration/batch5/riding/browser.mjs
```

Runner uses isolated strict5223 and the shared batch5 process lock. The existing root
glob discovers `tests/batch5-riding.test.ts`; C must supply executed final evidence.
A busy lock grants no future reservation. No code is copied between worktrees.

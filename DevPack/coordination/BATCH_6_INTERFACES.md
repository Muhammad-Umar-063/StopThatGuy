# Batch 6 integration boundaries

The accepted batch5 main baseline is required before launch. Four modules can be developed concurrently; final assembly and acceptance are serial. Never copy sibling uncommitted files.

## Pregranted ownership

BATCH_6_PLAN.json is the exact path/checkout map. No overlapping file or prefix leases. D owns canonical coordination, board and decisions in MAIN, and only its assigned code in T028. D's coordinator role does not grant other workers' code. Any new shared contract/version/world/export path requires an exact recorded exclusive lease and compatibility review. Existing dependency versions remain pinned.

A owns simulation state/step/simulation and gameplay tuning. D owns departure, trusted simulation exports, server checkpoint/reset, room transport and input validation. B owns bootstrap and city actors. C owns city scene, prop content/catalog and validation. Keep scene/actor API stable unless B/C record an agreed seam before edits.

## Disconnect and sabotage seam — agree early

Preserve docs/NETWORKING.md: an unintentional disconnect has 15 seconds of grace, the same player remains visible/vulnerable, receives no new actions, cancels capture/borrowing, decelerates under neutral input, and retains transport during grace. Resume must authenticate the same session, restore an authoritative full snapshot and clear stale input/prediction buffers. Explicit leave is immediate; grace expiry forfeits and safely releases transport. Do not equate disconnected with immediately forfeited.

D publishes the minimal trusted lifecycle API and sequence/checkpoint reset rules at launch; A reviews and implements the owned step/state hooks. D changes only its departure/export/transport paths. B adjusts its actor visibility policy for grace: render disconnected competitors too, remove only left players, and preserve slots and mounted rendering. These are cooperating changes to different files, not permission for double editing. If a new status or wire field is required, D records a compatibility-reviewed contract lease before anyone edits it. Use existing records where sufficient.

A's stun/protection checks must cancel or prevent invalid capture/sabotage and fence prediction when authoritative movement becomes incompatible. D owns checkpoint server and reviews that invalidation seam. A must not silently repurpose public sequence/ACK semantics. Unit fixtures can verify proposed boundaries; final real-client reconnect/sabotage checks require integrated code. No transport ownership or award can be inferred from cosmetic state.

## Client and art seam

B builds clear authoritative transport prompts and outcomes on accepted T021/T023/T024 APIs. B owns app.ts/app.css/index.html and actors.ts; do not replace touch/keyboard action-ID or presentation ownership rules. C wires props in scene.ts, with authored collision unchanged and all gameplay blockers readable on low quality. C owns assets/catalog.json, scoped licenses and prop manifest; preserve original assets/provenance. Procedural/original content is acceptable. Shared world edits are reserved. C's scene API stays compatible with B's bootstrap.

D owns root scripts and package-lock metadata; preserve all batch5 and legacy browser gates. No new version or library is preapproved. Existing root tests/batch6-*.test.ts wrapper glob can register worker tests without competing script edits. Workers send their exact browser command to D for registration.

## Approval and test discipline

Verify actual chat registration before routine messages. User-pasted launch prompts authorize routine project messages and replies between these four chats. If unavailable, each task writes only its own requests/status; D alone writes decisions and main tracking. Exact pregrants require no duplicate approval. New approvals name requester, checkout, paths, reason and compatibility plan. Files cannot wake idle chats; no automatic delivery is promised.

Use the shared live browser lock; never reserve future slots or kill another task's processes. Development uses assigned ports; fixed legacy browser ports still require serialization. A fixture pass is not final online or physical-device acceptance. All workers leave code uncommitted and report in_review with evidence, not done. Only a later authorized reviewed integration closes the batch.

## T028 launch seam — 24 November, implementation contract for A/B review

No wire field/version changes. D owns `packages/simulation/src/results/departure.ts`
and its existing root export, providing trusted `disconnectPlayer(state, playerId)`
and `resumePlayer(state, playerId, actionFloor)` alongside `forfeitPlayer`.
Disconnect sets existing `connection: disconnected`, clears capture/borrowing and
buffered turn, retains current vehicle/seat, speed, turn/lane-shift geometry and
participation. Resume sets connected, resets input sequence ACK to zero, and keeps
`lastProcessedActionId` at least the highest accepted action ID (including queued
edges deliberately discarded on drop). This action floor survives rematch too;
only the input sequence restarts after the existing version-checked resume command.
D resets its per-player prediction reader and suppresses checkpoints until a fresh
post-resume step. Client drops held controls, edge queue and prediction history;
no pre-resume socket or snapshot may restore them. No client-set identity/status.

**A/T025 requested owned hooks:** in `packages/simulation/src/step.ts`, retain
vehicle/seat for active disconnected players; only left/inactive players release.
Existing movement should receive neutral input while disconnected and coast to a
stop. Reject all initiating actions; disconnected active players remain eligible
sabotage targets. Clear any sabotage/private queued intent at the trusted lifecycle
boundary if A adds such memory (coordinate exact hook with D). Keep ACK semantics
above. Verify grace transport + vulnerable target with focused simulation tests.
Do not edit D departure/export/checkpoint files.

**B/T026 requested owned hooks:** in `apps/client/src/render/city/actors.ts`, draw
connected AND disconnected competitors using stable slots/vehicle anchors; remove
only left competitors. In owned bootstrap, clear composite keyboard/touch held
state on transition away from connected, and require fresh physical input after
recovery. Existing connection view `reconnecting` and warning messages carry
recovery/restart UI; D owns adapter state. No shared UI schema needed.

These are requested assembly hooks, not integrated behavior. Independent authority
review is in progress. Workers acknowledge on verified launch. No cross-worktree
code copying or runtime integration is authorized.

During T028 browser verification, the accepted bootstrap reloads the city when
connection leaves connected, obscuring its existing recovery status. B should
preserve the scene during reconnect, expose the notice, and restore keyboard
focus on verified recovery. T028 owns only the network state and messages.
For assembly, run mounted/passenger grace checks with
`T028_COMBINED=1 node --import tsx --conditions=stopthatguy-source --test apps/server/src/rooms/test/vehicles.test.mjs`.
D registered `npm run test:reconnect:browser` (dev and built). A/B/C exact runner
commands remain pending verified worker launch and evidence.

## T025 REQ-001 compatibility decision — 26 November

Approved provisional-6 and existing sabotage fields/events after independent review.
The extra exact T025 lease is `tests/batch5-vehicles.test.ts`, only for the pinned
config release assertion. The decision is recorded in the T025 mailbox.
D owns the local prediction fence for affected shove events and authoritative
cooldown/status transitions. No dependency or wire-shape change.

REQ-002 additionally leases only two existing sabotage assertions to A in its own
checkout: `tests/integration/chase/cues.test.ts` for an eligible player and
`packages/simulation/test/simulation.test.ts` for an eligible custom-kernel
player. Pre-chase/inactive denial and other assertions remain. The vehicle gate
may use the shared version constant provided T025 independently pins provisional-6.

After integration, run the normal browser gate in strict assembly mode:

```bash
T028_COMBINED=1 bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh npm run test:reconnect:browser
```

This adds visible accessible recovery, continuous scene, disconnected actor and
automatic focus assertions to the previously verified real-client flow. The
accepted base reproduced the scene reload before T026.

## T026 outcome and fixture boundary — 26 November

Cumulative action acknowledgement clears a pending indicator. It cannot identify
which individual interaction succeeded or failed. Use authoritative ownership,
seat and borrow records for outcomes. If acknowledgement arrives without a
confirmed change, report that ambiguity. A competing owner is observed state.
Explicit command rejections and transport errors still come from the adapter.
Menu/focus cancellation cannot retract a request the server already accepted.

During reconnect, T026 may retain the last accepted snapshot for scene continuity.
Input stays disabled and focus returns to gameplay only once the adapter is
connected with a complete local player record. Presentation cannot grant a seat
or choose a transport result.

Optional world, tuning and endpoint arguments in the owned app bootstrap are for
explicit callers such as T026's labelled, real-server fixture entry under its
existing test lease. Keep the production entry on normal defaults. Fixture gates
supplement the required authored-city bike gate and do not certify T028 recovery.
No additional file lease, wire field, or production URL option.

## T025 browser gate queued for root registration

T025 supplied the exact dev/built runner. Run it from the owning checkout now
and register it in the assembled checkout as `test:sabotage:browser` once the
reviewed runner is present. Append it to the existing browser gate chain.
Use the batch-6 browser lock.

```bash
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh bash -c 'node tests/integration/batch6/sabotage/browser.mjs --dev && node tests/integration/batch6/sabotage/browser.mjs'
```

T025 reported standalone multi-tick mounted and lift grace retention with
neutral input and target vulnerability. This evidence does not exercise the
T028 recovery socket or T026 presentation. D verified both authored dev and
built browser reports, four passing checks per mode. The worker project check,
built-server socket run and handoff are verified. T025 is in review.

## T027 browser gate queued for root registration

Register the reviewed dev/built runner as `test:city-props:browser` in the
assembled checkout, then append the alias to the browser gate chain. Retain
all existing gates. The current owner can run it with the shared lock:

```bash
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh bash -c 'node tests/integration/batch6/props/browser.mjs --dev && node tests/integration/batch6/props/browser.mjs'
```

T027 retains the scene API and adds `inspect().props` diagnostics. Focused
placement and lifecycle tests passed. Final authored-scene dev and built reports
each pass 16 views with no errors. The full worker project check and both
legacy real-server chase reports pass. T027 is in review.

## T026 browser gate queued for root registration

T026 supplied `node tests/integration/batch6/interactions/browser.mjs --dev`
and the equivalent built command without `--dev`. The `--touch` and `--lift`
options select real-server fixture inputs and arena. Queue the final verified
matrix under `test:transport-feedback:browser` in the assembled root. Keep the
existing authored-city bicycle gates and all other browser gates. Run commands
with the batch-6 lock. D verified all six fixture modes and the separate
authored-city vehicle, chase, touch and project gates. T026 is in review.

T026 reports nine passing focused tests, including retained recovery rendering,
ACK uncertainty, borrow cancellation in local UI and authoritative rider
bindings. Real T028 recovery remains a separate assembled gate.


## Batch-6 integration preflight — 26 November

T025, T026 and T027 have verified handoffs and browser evidence. All four
worktrees are uncommitted from the same base, with disjoint changed paths.
Preserve the existing main checkout edits. No staging or checkout integration
was performed.

T028's root scripts register the exact reviewed T025/T026/T027 runners. The
`test:batch6:browser` aggregate requires all reviewed runner paths and enables
the strict T028 browser assertions. The established `test:browser` chain keeps
all legacy runners and regular reconnect. After approved assembly, run the
wrapped project check, strict server vehicle tests, established browser suite,
and wrapped `npm run test:batch6:browser`. Inspect recovery screenshots before
closing T028. Do not mark tasks done before combined acceptance.

## Accepted integration — 26 November

The assembled code `640083b2d7f9e29d5490942c7b52adcf3c7edba7` passed the project check, strict source and
compiled transport recovery, and all browser gates. The root browser chain
includes the batch-6 aggregate while preserving the legacy stages. See
integration/BATCH_6.md for evidence, including the corrected touch assertion.

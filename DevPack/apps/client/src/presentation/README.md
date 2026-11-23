# T022 grounded presentation

`createNetworkAdapter({ endpoint, versions, tuning, presentation: { world } })`
enables the provider with **explicit accepted** `WorldData` and `GameTuning`.
Alternatively call `enablePresentation(world)` before admission; passing `null`
disposes the provider. Missing context disables prediction; normal bootstrap now supplies the accepted city.
There is no implicit city, fixture, mounted mode, or client-authoritative outcome.

## D's integration seam (after reviewed manual integration)

- Continue calling `sampleInput(held, actions)` from the existing input owner. The
  adapter records actual sample/send times separately from its ACK-pruned queue.
- Each render frame, call `samplePresentation(performance.now())`. Render its
  `local.pose`, remote `players`, `robber` and `vehicles`. Use `local.route` with
  the existing automatic camera; the camera remains the sole camera owner.
- Keep `getSnapshot()` / `getView()` as the source for HUD, interactions, animation
  modes, ownership, capture and results. Presentation returns fresh pose copies.
- Call `clearInput()` when menus/text focus/touch cancellation acquire input.
  It clears transport intent and suspends local prediction. `suspendPresentation()`
  is the presentation-only fence. Blur/hidden/disconnect/rejections and authoritative
  transitions are already handled. `dispose()` releases provider and adapter state.
- `presentationDiagnostics()` exposes bounded ledger/history counts, generation,
  active/checkpoint flags and disposal state for acceptance/debugging.

Batch5 integration binds accepted city-2/provisional-5. Mounted/vehicle/passenger
prediction remains disabled; remote vehicle poses may interpolate safely.

## Checkpoint and timing contract

D approved REQ-001 and ADDENDUM-001 in the live T022 mailbox. Optional
`ServerSnapshot.prediction` v1 is output-only, protocol2 unchanged. It contains
same-tick/player/ACK-bound movement memory and the **first completed step** that
actually sampled the coalesced input sequence. Repeated sequences retain that
step but refresh effective held input after timeout neutralization. No positive
ACK may have appliedTick0. Unsupported/oversized memory is omitted, never truncated.

The ACK's send timestamp is retained in a separate ledger. Its speculative
post-step time is `sentAt + (snapshotTick - appliedTick + 1) * fixedDeltaMs`.
This is a bounded local time mapping, **not server clock synchronization**. Replay
uses local held-change times and actual carrying-frame edge times, not one guessed
tick per sequence. Sequence and action ACKs prune independently; unsent valid
batched edges survive until carried. Replay is limited to min(8, floor(250/dt))
full steps: **7 at30Hz**, with no hidden-memory defaults or partial rule steps.

Known v1 is structurally checked, then validated against the supplied world's
lane bounds, connector geometry, current pose, target route and tuning. Malformed
metadata fails existing invalidRequest handling. Absent or valid numeric unknown
versions disable prediction. The complete frozen T020 decoder regression proves
the six-player/64-point envelope fits its unchanged size/tree/depth limits.

## Bounds and transitions

- Held changes128, send ledger64, pending edges64, remote snapshots32.
- Remotes interpolate100ms behind receipt-aligned server ticks; extrapolate at
  most100ms, then hold. Stale is reported after250ms. Same-tick state changes replace
  authority without refreshing time. Reordered old ticks cannot rewind state.
- Remote poses follow authored road coordinates and collider sweeps. Unknown
  connectors, route/mode/ownership transitions or out-of-route extrapolation hold
  authority. Small local corrections decay over100ms only on the same route and
  pass a collision sweep at every application; large errors/reduced motion snap.
- Missing checkpoints/anchors, buffer pressure, timing faults, focus clear,
  capture/mount/arrest/phase/mode/session changes fence old local intent. Missing
  entries can collect **new** input anchors but cannot predict until a valid
  checkpoint arrives. Full session reset permits a fresh sequence namespace.
- Pure prediction exports cannot reach server introspection. Only
  `@stopthatguy/simulation/prediction/server` reads private simulation memory.

## Acceptance and limitations

Ordinary gates execute `tests/batch5-prediction.test.ts` and
`apps/client/src/network/prediction.test.ts`. They cover exact kernel restoration,
100/200ms simulated RTT with jitter/reordering/stalls at30/60/144Hz, action batching,
wall/route safety, same-tick departure, overflow and transition/reset behavior.
Fixture mutations are confined to explicitly labelled rule tests.

Owned real-server lab (default city/rules, two independent SDK sessions) uses
keyboard local input and scripted remote-client input. Its temporary diagnostic
geometry is not final art. Every browser run must use the live batch5 lock:

```sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/run-browser.sh node tests/integration/batch5/prediction/browser.mjs --dev
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/run-browser.sh node tests/integration/batch5/prediction/browser.mjs
```

Each runner starts/stops only its own server2622, strict Vite5222 and Chrome.
The built lab has its own build entry under ignored test-results; no shared Vite
configuration changes. Its isolated Vite cache avoids changing normal-app dev
optimization state. D should register these exact commands in root browser gates.
Screenshots/reports are in `tests/integration/batch5/prediction/evidence/`.
This isolated lab does not establish normal-app assembly. The integration suite
adds real-game rider/vehicle checks; mounted prediction, six-client latency
profiling and physical-device performance remain unverified.

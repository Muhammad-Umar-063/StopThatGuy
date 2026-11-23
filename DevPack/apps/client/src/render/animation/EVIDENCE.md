# T023 verification — 23 November 2026

Implementation is fixture-only. No accepted T021/T022 live integration is claimed.
Final unchanged `npm run check` retry passed, including normal-app smoke at nine
frames in one second (minimum five). The initial run failed that same gate at two
frames; both runs are preserved under `test-results/riding/check/` (`check.log` and
`smoke-initial/`, then `check-retry.log` and `smoke-retry/`). The reason for the
variation is unresolved. No threshold/configuration was changed to obtain a pass.

## Actual deformation and lifecycle

The ordinary root `tests/batch5-riding.test.ts` executes six detailed tests using the
official lazy GLB loader, NullEngine and CPU-deformed real skins. Combined focused
riding/character/vehicle suites passed 17/17. The full project check subsequently
executed **455 tests, no failures/skips**, including the added seat-surface assertion.
The final full-check retry passed typecheck, build, all 455 tests, data validation
and smoke, also exercising cancellation between character and wrapper completion.

- 1,440 deformed poses cover both skins, all three LODs, all five vehicle seat
  definitions, yaw0/+90°, pitch±0.3, roll±0.2, steering−0.6/0/+0.6 and eight pedal
  phases over a complete revolution. Maximum actual palm/sole surface gap:
  **0.003483667 m**; no tested sole inversion/penetration. Actual pelvis underside
  lies on its seat plane. Joint reach tests independently cover additional slopes.
- Bicycle support regression samples65 phases including0,π/2,π,3π/2,2π in eachLOD
  and three yaw/pitch/roll transforms. Rays hit the actual cylindrical pedal meshes;
  contact frames stay upright and phase0 positions remain unchanged.
- Mount interruption/reversal, idempotent attach/reset/dispose, invalid seat/input,
  cadence partition/reverse/rest, restored foot sprint/LOD/shadow behavior, delayed
  cancellation,404/retry and repeated mesh/material/listener plateaus are exercised.
- Independent `review_riding_lifecycle` found and rechecked fixes for an IK boundary
  snap and late preview-startup state overwrite. Final active-stumble boundary
  diagnostics:4.86µm mount /5.11µm dismount maximum joint displacement; no remaining
  blocker in the targeted authority/lifecycle review. This is not a second feature
  implementation or a claim of complete gameplay interaction review.

## Real browser evidence

Chrome154.0.8037.92 / ANGLE Vulkan SwiftShader, real WebGL; controlled frames are
used for reproducible screenshots, **not an FPS benchmark**. Provisional review
camera on the committed FIRST_STREET_WORLD street, one rider per bicycle/scooter,
three riders per lift. No six-player or Android/low-end-device performance claim.

Dev: `test-results/riding/dev/browser.json` —42 recorded views /9 checks passed,
clean console. Final dev lifecycle supplement:
`test-results/riding/dev-lifecycle/browser.json` —5 checks passed, including real
HTTP interception/cancellation and shutdown while the environment load is delayed.
Built: `test-results/riding/built/browser.json` —42 views /11 checks passed, clean
console, with the final runtime SHA256 values matching the current files.
The existing `npm run test:characters:browser` regression also passed in both dev
and built modes: seven views and 18 motion/input/lifecycle checks each, clean console.
Its final source hashes match the regenerated pelvis source. Manual inspection of
`test-results/characters/built/motion-sprint-7-0.png` confirms normal on-foot shape;
`test-results/riding/built/scooter-robber-medium-side.png` confirms seated contact.
Each runner stops its own Vite/Chrome processes; all browser runs use batch5's lock.
The first dev attempt incorrectly applied the low triangle target to medium shadow
submissions; corrected the fixture assertion to the specified **low** budget.
No project performance threshold was changed.

Representative screenshots (both low and medium variants exist):
- `test-results/riding/dev/bicycle-player-low-side.png`
- `test-results/riding/dev/scooter-robber-medium-side.png`
- `test-results/riding/dev/lift-player-medium-chase.png`
- `test-results/riding/dev/lift-robber-medium-side.png`
- `test-results/riding/dev/bicycle-robber-yaw-slope-full-steer-half-cycle.png`
- `test-results/riding/dev/bicycle-player-mount-half.png`

Manual inspection checked body scale, palms, soles, saddle contact, slope/steering,
passenger clearance and the abbreviated lifted transfer path. Hand shapes remain
simple rounded palms without finger articulation. Mount/dismount are abbreviated
procedural transfer blends, not finished step-over or door-entry animations.

| Measured fixture cost | Low | Medium |
|---|---:|---:|
| Render resolution |960×600|1280×800|
| Scene draw calls, recorded views |27–36|60–69|
| Submitted triangles incl. street/shadow passes |107,248–122,670|408,780–444,406|
| Character image textures / vehicle image textures |0 /0|0 /0|
| Per-rig bone palette |72×1 RGBA float,1,152bytes|same|

Street inventory: five256² and one512² image atlases, three512×128 sign canvases,
shared256² BRDF LUT; medium adds a1024² shadow map. These dimensions are observed,
not a measurement of total GPU memory. Vehicle native buffers: bicycle448,096B,
scooter393,360B, lift483,248B (allLODs resident). Character native vertex/index bytes:
player844,248B, robber903,736B (allLODs resident). Character triangles LOD0/1/2:
player13,344/4,624/1,972; robber14,288/4,856/2,092. The added pelvis surface stays
within existing character tests/budgets. No compression/LFS/dependency changes.

Repeated low bicycle/player reload plateau:69meshes/26materials/11textures/
1skeleton/5animationGroups/35transformNodes/10disposeObservers. Unload restores
street baseline47/22/10/0/0/1/4 respectively. Full shutdown leaves zero scene
meshes/materials/textures/skeletons/animationGroups/transformNodes. These are scene
resource inventories, not heap/driver-memory measurements.

## Provenance and integration

Existing original project assets and licenses only. Pelvis correction is in the
owned character source; rest skeleton and five exported locomotion clips are
unchanged. Source exporters reproduce the GLBs/manifests. No new GLB animation is
claimed for procedural riding. T023-PEDAL-001 exact lease covers the contact-frame
repair; scooter/lift SHA256 values exactly match the decision's protected baselines.
All assetIDs, clearance references and authoritative world data remain unchanged.
D owns root browser registration and normal-app integration; see animation README.

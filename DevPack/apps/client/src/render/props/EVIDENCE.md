# T027 verification — 26 November 2026

Final dev/built prop captures, full project check and unchanged real-server chase
regressions passed. T027 is ready for review; no physical-device claim.

## Asset and authority checks

Original reproducible GLB: 665,088 bytes, 16,952 triangles across all resident
LOD meshes, one material, zero image textures. Native source vertex/index buffers
sum to 651,792 bytes before runtime spatial-batch duplication. This is not total
GPU/driver/process memory. No compression, package or Git LFS change.

| Part | Medium LOD0 triangles | Low LOD1 triangles |
|---|---:|---:|
| Bench | 1,888 | 1,224 |
| Bin | 1,100 | 124 |
| Bollard | 416 | 160 |
| Planter | 1,344 | 432 |
| Café table/chairs | 1,856 | 1,080 |
| Static adult | 2,944 | 992 |
| Foot sign | 1,916 | 1,172 |
| Plinth segment | 172 | 132 |

The ordinary `tests/batch6-props.test.ts` wrapper executes seven focused tests:
byte reproducibility/geometry; immutable world and corridor clearance; actual GLB
conversion/instance transforms/quality; abort/failure/disposal plateaus; actual
floor-support vertices against rays into the accepted rendered pavement. Both
LOD resolutions are exercised, including hills: 3,011 actual support samples,
maximum measured gap 0.000001107 m. Modified asset workflow tests
also pass individual/combined provenance and complete catalog/file coverage.

Independent `review_props_boundary` identified offset-height and bench-support
issues. Corrected placement heights at actual x/z, normalized real support bases,
and aligned furniture to pavement normals. The reviewer rechecked these changes
and found no remaining authority, API or lifecycle blocker. A final preview review
also found and rechecked bounded shader-readiness cancellation and terminal reload
fixes. A sixth ordinary test verifies abort/disposal/timeout settlement and temporary
observer cleanup; the browser runner checks terminal reload too. Actual screenshot
inspection then found mirrored A PÉ lettering; corrected the sign face and added
a seventh test that ray-probes the real GLB glyph grid from its viewing side at
both LODs. The first passing browser reports are retained under
`before-sign-legibility-fix/`; final captures must use the corrected hash. Exact original and
current world records are unchanged; all eight building blockers/four foot signs
remain at low. Static adults remain cosmetic, capped at two low/six medium.

## Browser evidence

Final dev and built: `test-results/props/{dev,built}/browser.json`, each 16 views /
five lifecycle checks, clean console, current runtime hashes matched. Full
`npm run check` passed typecheck/build, all ordinary tests and manifest validation;
all 519 tests passed with zero failures/skips; smoke recorded 11 callbacks over 1084.3 ms = 10.14 FPS (unchanged minimum five).
Logs and smoke artifacts: `test-results/props/acceptance/`. This smoke observation
is not hardware performance acceptance. The unchanged real-server dev and built chase each passed all nine checks, including
two-client capture agreement, same-rule practice escape, rematch, asset/server retry
and cleanup. Reports: `test-results/chase/browser-{dev,built}.json`. The complete
wrapped acceptance chain exited 0. Inspected normal multiplayer screenshots
`test-results/chase/{dev,built}-chase-start.png` with actual HUD/actors and pavement props. No new-batch assembly is implied. Chrome 154.0.8037.92 / ANGLE Vulkan SwiftShader.
Controlled actual WebGL frames are screenshots/budget evidence, not an FPS benchmark.

| Whole-city fixture, one visible player | Low | Medium |
|---|---:|---:|
| Actual render resolution | 768×480 | 960×600 |
| Actual per-frame draw calls | 21–110 | 23–113 |
| Submitted triangles | 22,700–145,076 | 44,860–182,704 |
| Maximum selected cosmetic adults | 2 | 6 |
| Prop image textures | 0 | 0 |

All eight blocker treatments/four foot signs are retained in both settings. These
are whole-scene submitted counts, not total asset triangles. Medium and low share
the existing city lighting; this task adds no shadow map. Textures remain the
existing environment/BRDF and character bone palettes, recorded with dimensions in
each report. No change to character/vehicle/building GLBs or their source data.

Three whole-city reloads plateau at 793 meshes, 46 materials, 14 textures,
231 transform nodes, seven skeletons, 35 animation groups and 47 scene-dispose
observers. A failed kit load disposes the whole scene; successful retry restores
the plateau. Cancelling a real HTTP kit load leaves zero scenes, and Reload after
shutdown stays disposed. These scene inventories do not measure driver/heap memory.

Manually inspected final dev bank low/medium, arcade entrance low, steps entrance
and downhill views, plus built steps/hill medium, for furniture scale, support contact, sign orientation,
contrast and unobstructed player/route/camera views. Representative files:

- `test-results/props/dev/low-0-bank-promenade.png`
- `test-results/props/dev/medium-0-bank-promenade.png`
- `test-results/props/dev/low-2-arcade-entrance.png`
- `test-results/props/dev/low-4-steps-entrance.png`
- `test-results/props/dev/low-6-steps-downhill.png`
- `test-results/props/built/medium-4-steps-entrance.png`
- `test-results/props/built/medium-7-hill-road.png`

Initial harness failures are retained: wrong entry (`attempt-wrong-entry/`),
unready shaders (`attempt-unready-shaders/`) and cumulative rather than per-frame
engine draw count (`attempt-counter/`). Corrected readiness/frame capture and used
installed Babylon SceneInstrumentation; no project threshold was relaxed. The
first 16-view passing run predates the sign reflection fix and is preserved in
`before-sign-legibility-fix/`. Busy exit75 attempts launched no browser.

The prop preview uses the actual accepted city scene and automatic camera with
labeled fixture poses. It cannot prove final online T025/T026/T028 assembly.
Static bystander silhouettes do not complete animated crowd art. Foot signs
present existing route permissions, not live legal-action prompts. No authored
moving blocker exists in this baseline; none has been invented by decoration.

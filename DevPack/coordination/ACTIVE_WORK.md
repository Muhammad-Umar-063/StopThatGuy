> Batch5 closed: T021–T024 accepted at `3eb758c813fe392bad3d1fd7cff32541bddd4244`. All leases released. Earlier pending/blocked notes below are historical; see integration/BATCH_5.md for combined acceptance and limits.

# Batch 5 — D coordinates; T021/T023 in_review; T022/T024 blocked

Accepted code: `512a520e8ae33bbce4f3afd8244742b788d3833f`; T001–T020 done. T020 acceptance: integration/T020.md.
Setup is complete; D/T024 is sole coordinator. Main and all four clean task trees
verified at setup HEAD `931c3165d146c9fd61a17170d4e49e4a3516a1ee`, containing accepted
T020. D/A/B/C fresh launches verified 23 November.

Exact paths below are PREGRANTED only in the named task checkout. Use them without
asking twice. Shared contract/config/version changes still need D's compatibility
review before implementation. BATCH_5_PLAN.json is the machine-readable matching map.

## T021 — Chat A — in_review

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T021/DevPack`
Branch: `task/T021-vehicles`

- `packages/simulation/src/vehicles/`
- `packages/simulation/src/interactions/`
- `packages/simulation/src/state.ts`
- `packages/simulation/src/step.ts`
- `packages/simulation/src/simulation.ts`
- `packages/simulation/src/results/departure.ts`
- `packages/simulation/src/movement/road.ts`
- `packages/simulation/src/movement/kernel.ts`
- `packages/shared/src/config.ts`
- `packages/simulation/test/vehicles.test.ts`
- `packages/simulation/test/interactions.test.ts`
- `apps/server/src/rooms/test/vehicles.test.mjs`
- `tests/batch5-vehicles.test.ts`
- `tests/integration/batch5/vehicles/`
- `coordination/handoffs/T021.md`

Additional exclusive T021-REQ-002 leases (scope restricted by decision below):
- `packages/shared/src/world.ts`
- `packages/shared/src/versions.ts`
- `packages/world/src/lisbon-city.ts`
- `packages/world/test/city.test.ts`
- `packages/world/CITY_LAYOUT.md`
- `tests/city-world.test.ts`
- `tests/integration/chase/browser.mjs`
- `packages/test-support/src/validation/world.ts`

## T022 — Chat B — blocked

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T022/DevPack`
Branch: `task/T022-prediction`

- `apps/client/src/presentation/`
- `apps/client/src/network/adapter.ts`
- `apps/client/src/network/decode.ts`
- `apps/client/src/network/prediction.test.ts`
- `apps/server/src/adapters/match-simulation.ts`
- `packages/shared/src/prediction.ts`
- `packages/shared/src/presentation.ts`
- `packages/shared/src/index.ts`
- `packages/simulation/src/prediction/`
- `packages/simulation/src/index.ts`
- `packages/simulation/src/movement/index.ts`
- `packages/simulation/package.json`
- `apps/client/package.json`
- `package-lock.json`
- `tests/batch5-prediction.test.ts`
- `tests/integration/batch5/prediction/`
- `coordination/handoffs/T022.md`

## T023 — Chat C — in_review

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T023/DevPack`
Branch: `task/T023-riding-animation`

- `apps/client/src/render/animation/`
- `apps/client/src/render/characters/animation.ts`
- `apps/client/src/render/characters/character.ts`
- `apps/client/src/render/characters/characters.test.mjs`
- `apps/client/src/render/characters/README.md`
- `apps/client/src/render/characters/EVIDENCE.md`
- `assets-source/characters/`
- `apps/client/public/assets/characters/`
- `assets/manifest-characters.json`
- `tests/batch5-riding.test.ts`
- `tests/integration/batch5/riding/`
- `coordination/handoffs/T023.md`

Additional exclusive T023-PEDAL-001 leases (scope restricted by decision below):
- `assets-source/vehicles/definition.mjs`
- `apps/client/src/render/vehicles/vehicle.ts`
- `apps/client/src/render/vehicles/definitions.ts`
- `apps/client/src/render/vehicles/vehicles.test.mjs`
- `assets-source/vehicles/export-report.json`
- `apps/client/public/assets/vehicles/bicycle.glb`
- `apps/client/src/render/vehicles/definitions.generated.json`
- `assets/manifest-vehicles.json`
- `apps/client/public/assets/vehicles/scooter.glb`
- `apps/client/public/assets/vehicles/lift.glb`

## T024 — Chat D — blocked

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T024/DevPack`
Branch: `task/T024-touch-controls`

- `apps/client/src/input/touch/`
- `apps/client/src/input/composite/`
- `apps/client/src/ui/touch/`
- `apps/client/src/bootstrap/app.ts`
- `apps/client/src/bootstrap/app.css`
- `apps/client/src/bootstrap/README.md`
- `apps/client/index.html`
- `apps/client/src/render/city/scene.ts`
- `apps/client/src/render/city/README.md`
- `package.json`
- `tests/batch5-touch.test.ts`
- `tests/integration/batch5/touch/`
- `coordination/handoffs/T024.md`

## Scope boundaries

A's config/kernel/step/departure scope covers vehicle authority and required capture
compatibility only; tune/version through D. B's server/shared/index/decoder/manifest
scope covers a reviewed minimal prediction checkpoint and existing simulation
workspace dependency/export wiring only; no unrelated event/entity or version edits.
C's character/source/manifest scope covers actual riding/interaction animation and
source-consistent exports, preserving foot assets and licenses. D's bootstrap/scene
scope is touch plus reviewed cross-task hooks, not copying uncommitted B/C modules.
D owns root test registration, MAIN board/claims/decisions/registry. B owns lockfile
and client manifest; any additional use requires recorded exclusive transfer.

Unlisted shared entities/events/versions/world data remain reserved. D grants exact
requester/checkout/paths and records compatibility review first. D may approve routine
scope-preserving requests without a user relay. OS access/costs/destruction/product
expansion/Git authorization are separate. No self-approval or conflicting leases.

Coordination: BATCH_5.md. Mailboxes: .worktrees/coordination/batch5/Txxx. Single-writer
status/requests belong to each worker; decisions and canonical tracking belong to D.
Direct routine messages/replies are authorized by launch prompts when tools work.
Files do not wake idle chats. No advance browser reservations; use shared process flock.

Workers leave changes uncommitted and report in_review after focused and mandatory
checks. Combined wiring waits for reviewed authorized integration; done requires
actual accepted main commit. Root's setup authorization is not future Git permission.

D registration: local chat `01a1ea31-eab3-7e02-a75c-948fa0e4986c`; actual assigned cwd/branch verified.
All four reservations use base `931c3165d146c9fd61a17170d4e49e4a3516a1ee`; original reservations preserved; reviewed additions below.
At D startup, A/B/C reads showed prior-batch turns. Fresh A/B/C launches verified below.
Integration seam decisions: BATCH_5_INTERFACES.md.

## T024-DESIGN-001 — exact documentation/audit lease

Owner D/T024; checkout `/home/umar/Downloads/StopThatGuy/.worktrees/T024/DevPack` only.
Recorded before edit after independent input-state review. No other owner overlaps.
- `DESIGN.md`: document existing-token touch/composite variant, no rebrand.
- `apps/client/src/bootstrap/premium-ui.json`: include touch audit sources and actual
  registered commands; preserve previous gates. No manifest/dependency or wire changes.

## T024 acceptance closeout — 23 November 2026

Touch implementation remains uncommitted. Typecheck/build/453 tests/validation pass;
dev+built touch10/10 each, keyboard10/10 and chase9/9 each pass. Independent review
clear; strict premium audit0 findings; ownership/diff checks pass. Mandatory smoke
fails at1FPS initially and2FPS on final check plus isolated retry (minimum5 unchanged).
Rendering performance cause unresolved: T024 is blocked, not in_review/done.
Handoff: T024 worktree `coordination/handoffs/T024.md`; screenshots/logs in its
`test-results/touch/`. Physical Android and screen readers remain unverified.
At T024 handoff, A/B/C turns were still T017/T018/T019 with ready mailboxes. New launches recorded below.
Their reservations stay intact; no new-task message delivery claimed. D remains
sole coordinator; combined prediction/rider/vehicle assembly waits for reviewed
committed integration per BATCH_5_INTERFACES.md. No Git writes authorized/performed.

## Fresh worker registrations — 23 November 2026

- A/T021: local `01a1e9fa-a445-7d90-8f1d-1c33e5e389e5`; fresh user launcher verified; assigned branch/root/HEAD931c3165 clean; accepted T020 ancestry confirmed; in_progress.
- B/T022: local `01a1ea37-4368-7100-8cd9-6ad2f299df5d`; fresh user launcher and clean launch verified; assigned branch/root/HEAD931c3165 confirmed; owned presentation/test work now untracked and preserved; in_progress.
- Original pregrants remain exclusive; reviewed additional T021 leases are recorded above and below. Registration alone is not wire/config/world approval. C fresh launch subsequently verified below.

## T022-REQ-001 — prediction compatibility decision

Approved with conditions after independent review, only in B/T022 checkout and exact
pregranted paths above; no new lease. Protocol2 optional predictionv1 is additive.
Post-step checkpoints bind actual sampled sequence/first-applied tick; timeout may
change effective held without changing sequence. Replay is bounded speculative timing,
with separate actionACKs and generation fences, never client authority. Full immutable
decision: `.worktrees/coordination/batch5/T022/decisions/REQ-001.json`. D app/scene
wiring and vehicle prediction remain deferred until reviewed committed integration.

## T021-REQ-002 — vehicle tuning and world migration decision

Approved with conditions after independent review, owner Chat A/T021, exclusively in
`/home/umar/Downloads/StopThatGuy/.worktrees/T021/DevPack`. The eight additional exact
paths listed above match board and plan. `versions.ts` is WORLD_SCHEMA_VERSION and
its comment only; chase browser file is world-version assertion only. No other owner
holds those paths. Immutable decision: `.worktrees/coordination/batch5/T021/decisions/REQ-002.json`;
REQ-001 is superseded. Schema2/city-2/provisional-5 approved; protocol2 unchanged.
Both validator and simulation setup must accept legacy schema1 only without markers.
Borrowing needs explicit supported schema2 consent metadata; no NPC visual completion
claim. Approved tuning and grade formula, input/capture reset rules, deep-copied parked
vehicle connector retention and required tests are in the decision. Mounted prediction
stays disabled. D city README version update waits for authorized integration.

T022 final review clarification is immutable `T022/decisions/REQ-001-ADDENDUM-001.json`:
positive matched ACK/appliedTick bounds, malformed versus unsupported version handling,
maximum legacy-decoder envelope and safe module layering. No new B lease; A owns only
the schema part of versions.ts. At approval both workers remained in_progress; no Git write or
cross-task integration approved.

## T023 fresh registration — 23 November 2026

C/T023 local chat `01a1e9fc-6fb5-7000-9099-74cf86ed3055` verified from its fresh direct
user launch, assigned root/branch and clean HEAD931c3165. Accepted T015/T019/T020
ancestry checked in both main and T023. Status in_progress; exact existing paths
above unchanged and exclusive, no new shared lease. C publishes a rendering-only
supplied-state rider API and labeled owned fixtures; D app/scene and browser
registration hooks wait for reviewed integration. All four actual chats now registered.

## T023-PEDAL-001 — bicycle contact-pivot dependency correction

Owner Chat C/T023, exclusively `/home/umar/Downloads/StopThatGuy/.worktrees/T023/DevPack`.
The ten exact additional paths listed above match board/plan and the immutable mailbox
decision `T023/decisions/T023-PEDAL-001.json`. Reviewed T019 cylinders are rotationally
symmetric: no model.mjs or silhouette change. Correct only axle contact pivots and
counterrotation, preserving public visual API/names and phase0 support. Eight requested
source/runtime/test/derived files plus two byte-identical scooter/lift GLB write leases
cover the existing exporter; recorded SHA256 values must remain unchanged for those
outputs. No exporter, catalog, world, contract, gameplay or dependency edits. Full-cycle
actual support/orientation, reproducibility and WebGL acceptance required. Approval is
not completed acceptance or integration; C remains in_progress.

## T021 acceptance handoff — 23 November 2026

T021 is in_review, awaiting user review, manual commit and integration; HEAD931c3165
and integration_commit null. D inspected saved acceptance artifacts:472 passing tests,
zero failures/skips, typecheck/build/validation/smoke6frames/s>=5, compiled real-room3/3,
and authored-city normal-app keyboard dev/built3/3 each with no errors. Mounted screenshot
inspected; rider animation is explicitly unclaimed. D verified24 changed files all
within exact grants, no staging and clean diff whitespace; schema-only versions.ts
and world-assertion-only chase runner scopes preserved. A reports focused29/29, source
room3/3 and closed independent authority review. This is artifact/ownership verification,
not a D rerun or final integration approval. Handoff is in T021 worktree. Existing
leases remain held until reviewed integration; do not reuse or copy uncommitted code.
Root browser registration and city README update stay queued; combined B/C/D acceptance
and physical-device evidence remain outstanding. T022/T023 continue in_progress.

## Shared smoke symptom — 23 November 2026

D inspected B's `T022/DevPack/test-results/prediction/check.log`: typecheck/build,
466/466 tests (zero fail/skip) and validation pass, then required smoke fails at2frames
in1s against unchanged minimum5. T022 remains in_progress during its own browser/
regression checks and review fixes; it cannot enter in_review with this failing gate.
T024 independently failed1/2/2 across its recorded attempts. T021 passed6 in its final
check with the same Chrome154.0.8037.92 SwiftShader mode. These are a shared symptom,
not proof of a machine-only or baseline defect; root cause remains unresolved.

No threshold, renderer-start bypass, bootstrap or smoke-script changes approved.
Retain original failure evidence and record subsequent final-code checks distinctly.
Avoid competing diagnostic browser runs while workers hold the lock, repeated blind
retries, or stopping another owner's processes. Current board wrapper metadata now
points to batch5; verified batch4 and batch5 wrappers already use the same live
`.worktrees/coordination/browser.lock`. No advance reservations or lock-code edits.

## T022 final handoff — 23 November 2026

T022 is blocked, not in_review/done. D verified saved final check counts470/470 with
zero fail/skip and successful typecheck/build/validation; smoke again2<5, unresolved.
Original failed check remains. D verified25 source fingerprints,35 changed/new files
inside exact grants, unchanged HEAD931c3165/no staging, limited workspace dependency
and export diffs, and whitespace. Focused22/22, lab dev/built7/7 with no errors, existing
client browser and quick chase dev/built logs pass. Diagnostic screenshot inspected;
normal-game presentation remains disabled. Independent review closure is reported.
Handoff and durable commands/reports/fingerprints are in T022 worktree. This is artifact
verification, not a D gate rerun or integration approval. All B leases remain held.

Provider API and exact browser registration are queued in BATCH_5_INTERFACES. Full
capture/practice, combined city-2/provisional-5, mounted prediction, six-client profiling
and physical hardware are not claimed. Resolve mandatory smoke before in_review;
reviewed manual commit/integration is still required before combined app/scene wiring.

## T023 smoke follow-up — 23 November 2026

D verified T023 `test-results/riding/check/check.log`:455 tests pass with no failure/
skip; typecheck/build/validation, health and renderer startup pass; required smoke2<5
fails. C remains in_progress while built browser and one final unchanged check finish.
Dev42views/9checks, cancellation/startup5checks, dense1440 CPUskin poses and resolved
review findings are C's progress reports pending final artifact verification.

Three task checkouts now show the2FPS symptom; T021 passed6. Cause remains unresolved.
D requested independent read-only smoke-measurement/startup review. No new file lease,
threshold alteration, renderer bypass or competing browser diagnostic is approved.

Shared smoke diagnostic preparation (not an acceptance run): independent read-only
review confirmed the renderer marker follows actual scene.render. Existing smoke
counts RAF callbacks through a deadline-crossing callback but omits elapsed time;
its nominal2frames/1s message is not a precise measured2FPS. The failing assertion
also prevents page/browser details from reaching result.json. No cause or warm-up
fix is established. D prepared ignored `test-results/touch/smoke-diagnostic.ts`,
retaining the original first-window5-frame verdict while separately recording actual
elapsed/RAF intervals, app/city frame counters, visibility/focus, errors and later/
foreground windows. Shared scripts and production app are untouched. One locked
launch returned busy75 before starting browsers; no diagnostic result yet, no polling
or future reservation. Continue only at a later available phase boundary.

## T023 final handoff — 23 November 2026

T023 is in_review after final unchanged required check passed455/455, no failures/skips,
typecheck/build/validation and the existing smoke minimum (9 reported callbacks).
Initial2<5 failure is preserved; variation unresolved and no hardwareFPS claim. D
verified final dev/built/lifecycle and character browser reports, current fingerprints,
29 changed/new files inside exclusive grants, protected scooter/lift hashes, excluded
model.mjs scope, unchanged HEAD/no staging and whitespace. Representative seated/slope
screenshots inspected. C documents dense1440 actual-skinned poses/max3.484mm gaps and
resolved independent lifecycle review. Fixture-only and abbreviated-transfer limits
remain; live assembly untested. All leases stay held, integration_commit null.

Shared diagnostic now executed in D's ignored artifact directory after C released the
lock. First window counted5 callbacks over2132.1ms; later4/2830.6ms and2/1133.2ms;
foreground3/1867ms. App/city counters advanced with every callback; visibility stayed
visible, focus changed false→true, errors empty. No foreground or stable later-window
recovery demonstrated. This diagnostic preserved the original verdict and therefore
reported pass, but is NOT mandatory-check or5FPS evidence. T024 remains blocked.
No shared smoke or app edits; cause unresolved. Exact data is in T024
`test-results/touch/smoke-diagnostic/diagnostic.json` plus log/source metadata.

## Root integration takeover — 23 November 2026

Latest user instruction authorizes local commits/merges and next setup; no push.
A/B/C/D verified idle. Their scopes are now frozen for root serial integration.
Root exclusively owns combined app/scene wiring, smoke diagnosis/correction, test
registration and canonical records until handoff. T022/T024 smoke blockers remain
open; feature snapshots do not mark tasks done. Independent second review active.

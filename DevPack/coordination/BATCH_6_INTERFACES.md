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

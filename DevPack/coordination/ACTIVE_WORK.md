# Batch 5 — T021–T024 ready, not launched

Accepted code: `512a520e8ae33bbce4f3afd8244742b788d3833f`; T001–T020 done. T020 acceptance: integration/T020.md.
Root owns setup until this operation finishes, then D/T024 is sole coordinator.
All task trees contain accepted code and will be fast-forwarded to the documentation
setup commit before launch. Old worktrees/branches are preserved. No feature started.

Exact paths below are PREGRANTED only in the named task checkout. Use them without
asking twice. Shared contract/config/version changes still need D's compatibility
review before implementation. BATCH_5_PLAN.json is the machine-readable matching map.

## T021 — Chat A — ready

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

## T022 — Chat B — ready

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

## T023 — Chat C — ready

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

## T024 — Chat D — ready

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

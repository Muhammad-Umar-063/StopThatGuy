# Batch 6 — integrated and verified

Accepted batch5 code: `fa4058824e45a10ec6958df00ec314b513be5f06`. T001–T024 done; see integration/BATCH_5.md.

Batch 6 is closed at verified code `640083b2d7f9e29d5490942c7b52adcf3c7edba7`. The paths below are historical ownership. See integration/BATCH_6.md for acceptance evidence.

All four task reservations verified read-only on 2026-11-24: clean actual base/HEAD `a51725ae28903fa45543b3357e2d2fd54d6cc1a9`, with accepted T021–T024 ancestry. D chat `01a1ea31-eab3-7e02-a75c-948fa0e4986c`, host `local`, assigned cwd/branch below. A/B/C prior chat IDs remain candidates until their batch6 launch.


## T025 — Chat A — done

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T025/DevPack`
Branch: `task/T025-sabotage`
Verified local chat: `01a1e9fa-a445-7d90-8f1d-1c33e5e389e5` (fresh launch 26 November).

- `packages/simulation/src/sabotage/`
- `packages/simulation/src/state.ts`
- `packages/simulation/src/step.ts`
- `packages/simulation/src/simulation.ts`
- `packages/shared/src/config.ts`
- `packages/simulation/test/sabotage.test.ts`
- `apps/server/src/rooms/test/sabotage.test.mjs`
- `tests/batch6-sabotage.test.ts`
- `tests/integration/batch6/sabotage/`
- `coordination/handoffs/T025.md`
- `tests/batch5-vehicles.test.ts` (exclusive T025, config assertion only; keep a fixed provisional-6 assertion in T025 tests)
- `tests/integration/chase/cues.test.ts` (exclusive T025, eligible chase sabotage assertion only)
- `packages/simulation/test/simulation.test.ts` (exclusive T025, eligible custom-kernel sabotage assertion only)

## T026 — Chat B — done

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T026/DevPack`
Branch: `task/T026-transport-feedback`
Verified local chat: `01a1ea37-4368-7100-8cd9-6ad2f299df5d` (fresh launch 26 November).

- `apps/client/src/ui/interactions/`
- `apps/client/src/presentation/vehicles/`
- `apps/client/src/bootstrap/app.ts`
- `apps/client/src/bootstrap/app.css`
- `apps/client/src/bootstrap/README.md`
- `apps/client/src/bootstrap/premium-ui.json`
- `apps/client/index.html`
- `apps/client/src/render/city/actors.ts`
- `tests/batch6-interactions.test.ts`
- `tests/integration/batch6/interactions/`
- `coordination/handoffs/T026.md`

## T027 — Chat C — done

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T027/DevPack`
Branch: `task/T027-city-props`
Verified local chat: `01a1e9fc-6fb5-7000-9099-74cf86ed3055` (fresh launch 26 November).

- `apps/client/src/render/props/`
- `apps/client/public/assets/props/`
- `assets-source/props/`
- `assets/manifest-props.json`
- `apps/client/src/render/assets/catalog.ts`
- `apps/client/src/render/city/scene.ts`
- `apps/client/src/render/city/README.md`
- `scripts/validate-data.ts`
- `scripts/assets/workflow.test.ts`
- `tests/batch6-props.test.ts`
- `tests/integration/batch6/props/`
- `coordination/handoffs/T027.md`
- `assets/catalog.json`
- `assets/licenses/props/`

## T028 — Chat D — done

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T028/DevPack`
Branch: `task/T028-reconnect`

- `apps/server/src/adapters/match-simulation.ts`
- `apps/server/src/bootstrap/main.ts`
- `apps/client/src/network/`
- `packages/simulation/src/results/departure.ts`
- `package.json`
- `package-lock.json`
- `apps/client/package.json`
- `apps/server/package.json`
- `tests/batch6-reconnect.test.ts`
- `tests/integration/reconnect/`
- `coordination/handoffs/T028.md`
- `apps/server/src/rooms/game-room.ts`
- `apps/server/src/rooms/index.ts`
- `apps/server/src/rooms/room-directory.ts`
- `apps/server/src/rooms/README.md`
- `apps/server/src/rooms/test/bootstrap.test.mjs`
- `apps/server/src/rooms/test/capture.test.mjs`
- `apps/server/src/rooms/test/input.test.mjs`
- `apps/server/src/rooms/test/lifecycle.test.mjs`
- `apps/server/src/rooms/test/vehicles.test.mjs`
- `apps/server/src/rooms/test/reconnect.test.mjs`
- `apps/server/src/rooms/test/cleanup.test.mjs`
- `packages/simulation/src/index.ts`
- `apps/server/src/validation/player-input.ts`
- `packages/simulation/src/prediction/server.ts`

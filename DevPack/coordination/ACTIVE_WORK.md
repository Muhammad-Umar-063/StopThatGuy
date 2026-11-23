# Batch 6 — ready; no new chat has been launched

Accepted batch5 code: `fa4058824e45a10ec6958df00ec314b513be5f06`. T001–T024 done; see integration/BATCH_5.md.

D/T028 becomes the sole coordinator after verified launch. These exact scopes are pregranted only in the named checkout; contract changes still need compatibility review. Read BATCH_6_INTERFACES.md.


## T025 — Chat A — ready

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T025/DevPack`
Branch: `task/T025-sabotage`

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

## T026 — Chat B — ready

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T026/DevPack`
Branch: `task/T026-transport-feedback`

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

## T027 — Chat C — ready

Checkout: `/home/umar/Downloads/StopThatGuy/.worktrees/T027/DevPack`
Branch: `task/T027-city-props`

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

## T028 — Chat D — ready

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

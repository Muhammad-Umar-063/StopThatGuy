# Stop That Guy! — development pack

Working title. Version 1.0 · 16 November 2026.

This workspace contains the 3D multiplayer browser chase game, specifications, task board and collaboration records. T020 connects the real server, authored Lisbon routes, keyboard controls, camera, characters, HUD and capture/escape results into a playable test build. City scenery is provisional; vehicle authority, prediction, riding animation and Android touch controls are the next tasks. Nothing is deployed. User-requested launch prompts live in `coordination/prompts/`; current setup is `coordination/BATCH_6_SETUP.md`.

## Local development

Verified on Linux with Node.js 24.22.0 and npm 11.19.1. `package.json` requires Node.js ≥ 22.12 (Vite 8 and Colyseus 0.18 minimum); only Node 24 has been tested. The smoke check also needs Google Chrome, Chromium or Microsoft Edge (or `CHROME_PATH`). Run every command from this folder (the workspace root).

```bash
npm ci                 # install exactly what package-lock.json pins
PORT=2620 npm run dev:server  # matches the normal client endpoint; http://localhost:2620/health
npm run dev:client     # Vite dev server: http://localhost:5173/ (run in a second terminal)
```

Enter a nickname, choose Practice or Create Room, ready up and start. For multiplayer, join the room code from another tab. Arrows move/turn, Shift sprints, F attempts capture, E mounts/interacts with available transport and Escape opens the menu. Android landscape has equivalent touch controls. See `apps/client/src/bootstrap/README.md`. For parallel development use the matching task launchers in `coordination/BATCH_6_SETUP.md`, which pair each client and server port.

Workspaces: `apps/client` (Vite + Babylon.js), `apps/server` (Colyseus), `packages/shared` (contracts, config and validation, imported by both apps), `packages/simulation` (the fixed-step authoritative simulation, which is pure TypeScript) plus `packages/world` (the authored street graph), and `packages/test-support` (deterministic test fixtures, for development only). In dev, typecheck and tests, workspace packages are used directly from their TypeScript source through the `stopthatguy-source` export condition, so no prior build is needed. Production builds use the compiled `packages/*/dist`; `npm run build` compiles shared, world, simulation, then the apps.

| Command | Purpose |
|---|---|
| `npm run check` | **The required check:** `typecheck`, `build`, `test`, `validate`, `smoke`, in that order. Run it before every handoff; CI runs the same command. |
| `npm run test:browser` | Full keyboard/lobby/network/HUD, asset/camera/environment/character/vehicle and actual online chase, touch, vehicle authority, prediction and riding acceptance; needs installed Chrome. CI runs this after the required check. |
| `npm run typecheck` | `tsc --noEmit` for every workspace plus `scripts/` and `tests/` |
| `npm test` | Contract validation, fixture consistency and simulation tests (Node test runner via tsx). The compiled-package test is skipped until `npm run build` has run. |
| `npm run build` | `packages/shared/dist`, `packages/world/dist`, `packages/simulation/dist`, then the client bundle → `apps/client/dist/` and the server JavaScript → `apps/server/dist/` |
| `npm run validate` | World-data and asset-manifest validation (`scripts/validate-data.ts`); add `-- file.json` to check extra world files |
| `npm run smoke` | Built server `/health` plus the built client rendered in headless Chrome, with no console errors (`scripts/smoke.ts`); needs `npm run build` first |
| `npm run start:server` | Run the built server (after `npm run build`) |
| `npm run preview:client` | Serve the built client at http://localhost:4173/ |

Configuration: the server reads `PORT` (library default 2567); the normal app defaults to server port 2620, so use the explicit command above. Set `VITE_SERVER_URL` at dev/build time for a different endpoint; changing a preview server environment does not rewrite built code. To override it, copy `apps/server/.env.example` to `apps/server/.env`; `.env` files are Git-ignored. Vite uses port 5173 and picks the next free port if that one is taken; check its terminal output for the actual URL.

During parallel work, run every Chrome gate (including check smoke) through `bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh <command>` to avoid competing browser runs.

Expected warnings: npm 11 reports that the install scripts for `esbuild` and `msgpackr-extract` are not approved. Neither is needed: esbuild's platform binary installs as an optional package, and msgpackr falls back to its JavaScript implementation. The Vite build also warns that the Babylon.js chunk exceeds 500 kB; bundle budgets are tracked by later performance tasks.

## Start here

1. Extract this folder and use its contents as the root of the game repository. Keep `AGENTS.md`, `CLAUDE.md`, and `README.md` at that root.
2. Read [AGENTS.md](AGENTS.md), [the product brief](docs/PRODUCT.md), and [decisions](docs/DECISIONS.md).
3. Read [parallel working rules](docs/PARALLEL_WORK.md) before opening concurrent coding chats.
4. Use [the task backlog](tasks/BACKLOG.md) to select work. T001 is the first implementation task. T001–T004 establish the interfaces; the first four-task parallel batch is T005–T008.
5. Track actual task state in [board.json](tasks/board.json). The backlog contains definitions; the board contains status. A coordinator owns board edits.
6. Follow [token-efficiency rules](docs/TOKEN_EFFICIENCY.md): the pack is reference material, not a mandatory full read on every task. Give each chat access to the same committed specification and its task's relevant files. Ordinary browser chats do not automatically share repository state, files, or changes.

## Current scope

Full 3D, third-person browser game; fictional robbery in a condensed Lisbon neighborhood based on Baixa and Alfama; 2–6 human players and one AI robber; one-player practice through the same simulation. Smooth natural proportions, not blocky characters. Arrow-key road movement with contextual lane changes/turns; automatic chase camera. Desktop keyboard-only gameplay and menus; Android landscape touch equivalent. Low-end performance is a measured target, not a verified claim.

## File index

| File | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) | Instructions for coding agents |
| [CLAUDE.md](CLAUDE.md) | Claude entry point; imports the same rules |
| [PRODUCT.md](docs/PRODUCT.md) | Scope, user experience, and completion criteria |
| [DECISIONS.md](docs/DECISIONS.md) | Confirmed direction, defaults, unresolved details |
| [CONTROLS.md](docs/CONTROLS.md) | Arrow keys, junctions, camera, touch and focus rules |
| [GAMEPLAY.md](docs/GAMEPLAY.md) | Match states, thief, vehicles, sabotage, crime, results |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Repository structure and system responsibilities |
| [CONTRACTS.md](docs/CONTRACTS.md) | Shared data, commands, simulation and UI interfaces |
| [NETWORKING.md](docs/NETWORKING.md) | Authority, prediction, reconnect and abuse handling |
| [CITY.md](docs/CITY.md) | Lisbon map design and route rules |
| [GRAPHICS.md](docs/GRAPHICS.md) | Art direction, camera presentation, quality budgets |
| [ASSETS.md](docs/ASSETS.md) | Models, animation, licenses, import and optimization |
| [TESTING.md](docs/TESTING.md) | Functional, multiplayer, device and release checks |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Environments, configuration and deployment requirements |
| [TOKEN_EFFICIENCY.md](docs/TOKEN_EFFICIENCY.md) | Selective reading, focused edits and concise handoffs |
| [PARALLEL_WORK.md](docs/PARALLEL_WORK.md) | 3–4 chats, ownership, dependencies and merging |
| [CHANGE_PROCESS.md](docs/CHANGE_PROCESS.md) | Turn new requests into tasks and execute them |
| [BACKLOG.md](tasks/BACKLOG.md) | 48 implementation tasks with dependencies and acceptance |
| [board.json](tasks/board.json) | Machine-readable task status and dependencies |
| [ACTIVE_WORK.md](coordination/ACTIVE_WORK.md) | Active claims, branches and integration gate |
| [HANDOFF_TEMPLATE.md](coordination/HANDOFF_TEMPLATE.md) | Short completion record; not an implementation prompt |
| [CHANGELOG.md](CHANGELOG.md) | Actual completed changes |
| [REFERENCES.md](docs/REFERENCES.md) | Official technical and city references |

## Implementation milestones

- T001–T004: foundations and shared interfaces.
- T005–T020: controls, one finished street, city blockout and first online chase.
- T021–T028: transport, rivalry, touch controls and resilience.
- T029–T040: crime, police, results, polish and multiplayer testing.
- T041–T048: hardening, device acceptance and release.

Forty-eight tasks are reviewable work packages, not forty-eight prompts or equal-duration units. Revisions create new tasks; they do not silently expand completed tasks. The earlier 6–10 week estimate is provisional; Android support and actual asset availability must be reassessed after the first visual/device test.

## Current work

T001–T024 are integrated and accepted. T025–T028 are prepared for parallel implementation; start D/T028 first. Use the launch prompts in coordination/prompts/ and the exact worktree assignments in coordination/BATCH_6.md. Agents leave changes uncommitted; the user pushes after separately authorized integration. See tasks/board.json for live status and coordination/integration/BATCH_5.md for evidence and limits.

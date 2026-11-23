# Batch 6 setup — 24 November 2026

T021–T024 are accepted; see integration/BATCH_5.md. Four independent worktrees are prepared from that baseline, with separate locked dependency installations. No package versions changed. See BATCH_6_PLAN.json for exact branch/path/port assignments and BATCH_6_INTERFACES.md for the approved coordination boundaries.

Start Chat D/T028 first, then A/T025, B/T026 and C/T027. Each full launch prompt lives in canonical MAIN coordination/prompts/Txxx.md. Paste its contents OR tell the corresponding Codex chat to read and execute that absolute file; do not paste both. Setup does not create/start chats. Existing chat IDs are candidates only until actual launch registration.

The same VS Code window contains Main plus T025–T028. A folder shown in VS Code does not bind a chat to it; prompts require the exact task cwd and branch. Old worktrees/branches are preserved. Workers leave changes uncommitted. User pushes main after separately authorized integration.

For interactive testing, replace T025 with the desired task and run these in two terminals:

```sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/T025/dev-server.sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/T025/dev-client.sh
```

Open http://127.0.0.1:5225/ (5226/5227/5228 for B/C/D). These start the accepted game; next-task features are not implemented by setup. Server ports are2625–2628. Launchers set a matching VITE_SERVER_URL only for that process. Server .env contains only assigned PORT; no persistent client .env overrides. Standard acceptance builds retain their usual endpoint.

Use the common live-process browser lock for every browser/check-smoke gate:

```sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh npm run check
```

Busy exit75 means another gate is running. Continue non-browser work and retry later. No future reservation or killing another worker's processes. Legacy fixed-port runners still need serialization.

Verification: offline npm ci and npm ls --all passed in all four trees; esbuild0.28.2 executes. Workspace package links resolve inside each own checkout; no lockfile changes. All16 assigned ports available at setup. Exact/prefix leases have no overlaps, and launchers pass bash syntax checks. Main plus four workspace folders exist. New trees are clean and contain accepted batch5 ancestry. Setup commit is fast-forwarded into each task branch; code baseline remains unchanged. Install/dependency logs: /tmp/stopthatguy-T025-install.log and -dependencies.log (likewise T026–T028). Expected npm esbuild/msgpackr install-script warnings remain; no script-policy changes. No feature worker has been launched.

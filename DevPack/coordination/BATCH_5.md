> Batch5 closed: T021–T024 accepted at `3eb758c813fe392bad3d1fd7cff32541bddd4244`. All leases released. Earlier pending/blocked notes below are historical; see integration/BATCH_5.md for combined acceptance and limits.

# Batch 5 — T021–T024

Setup verified ready; see BATCH_5_SETUP.
All four tasks depend on accepted T020. Start D/T024 first for coordination, then
A/B/C may work in parallel. Each task has its own worktree and dependencies.
Code baseline: `512a520e8ae33bbce4f3afd8244742b788d3833f`. Main holds newer setup records; read main directly.
D/T024 launched 23 November; touch implementation is complete but blocked on the
unchanged smoke FPS gate. B/T022 is also blocked on its final smoke check; cause remains
unresolved. A/T021 and C/T023 are in_review after acceptance. All fresh launches are verified. No automatic future commits or GitHub push are authorized.

| Chat | Task | Branch | Server / Vite |
|---|---|---|---|
| A | T021 vehicle authority | task/T021-vehicles | 2621 / 5221 |
| B | T022 prediction | task/T022-prediction | 2622 / 5222 |
| C | T023 riding animation | task/T023-riding-animation | 2623 / 5223 |
| D | T024 touch + coordination | task/T024-touch-controls | 2624 / 5224 |

## Ownership and interfaces

BATCH_5_PLAN.json lists exact pregranted paths, duplicated into ACTIVE_WORK and board.
Root verified no intersecting file/prefix leases. A owns core simulation/vehicle
movement and capture-departure compatibility; B owns presentation/network/checkpoint
boundaries; C owns character/riding animation; D owns app/city wiring and touch.
Shared contracts not listed stay reserved until an exact reviewed grant. Configuration,
protocol and snapshot changes need D's compatibility review, even inside a prelease.
B's package/lock scope is only existing simulation workspace dependency/exports;
D owns root scripts. No package versions, heavy physics or scope expansion approved.

D publishes integration boundaries before workers need them. Prediction must account
for private movement memory, not guess it from an ACK. A/B coordinate any kernel or
checkpoint change. C uses honest fixtures until accepted vehicle state is integrated.
D owns bootstrap/scene wiring, so B/C must not edit those files. Task modules can
be developed concurrently; final combined vehicle/prediction/rider/touch checks are
sequential after reviewed integration. Do not copy another tree's uncommitted files.
A passing isolated harness is not proof of final live integration.

## Communication and routine approvals

User launch prompts authorize messages AND replies among these four chats. Verify
identity/assignment before messaging. If tools are unavailable use single-writer
mailboxes: `.worktrees/coordination/batch5/Txxx/status.json`, `requests/REQ-001.json`
and D-owned `decisions/REQ-001.json`. Only each worker writes its status/requests;
only D writes decisions and canonical main tracking. Record exact owner/path/checkout,
purpose, compatibility plan and grant before editing. Requests/decisions are immutable;
amend with a new ID. D can approve routine nonoverlapping work without user relays.
Already-recorded grants need no duplicate approval. Files do not wake stopped chats;
resume D if needed. OS/network access, destructive actions, costs and Git authorization
remain separate. Do not promise automatic permission handling when tools are absent.

## Verification and ports

All Chrome gates, including npm run check smoke, use the shared process lock:
`bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/run-browser.sh <command>`.
It shares `.worktrees/coordination/browser.lock` with batch4; no future reservations.
Busy exit 75 means do independent work and retry later, never kill another process.
Fixed-port legacy runners must remain serialized. Keyboard ports 5421–5424 and asset
ports5521–5524 are assigned by task. Do not assume every runner honors these variables.

Per-task interactive launchers set matching client/server ports without client .env
files. Plain builds retain T020's2620 acceptance endpoint. Existing chase runner uses
2620/5220; do not change its endpoint accidentally. For production on a task-specific
server set VITE_SERVER_URL at build time explicitly, then rebuild normally before
acceptance gates. Server apps/server/.env contains only that task's assigned PORT.

New root tests/batch5-*.test.ts use an existing ordinary test glob; server/simulation
unit globs also exist. D registers new browser commands, retaining all existing gates.
No skipped acceptance concealed as success. Workers leave changes uncommitted and
report in_review with evidence; only verified integration permits done.

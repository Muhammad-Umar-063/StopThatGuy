# Batch 6 — T025–T028

Accepted code: `fa4058824e45a10ec6958df00ec314b513be5f06`. T021–T024 passed combined integration; see integration/BATCH_5.md. Start D/T028 first, then A/B/C. No task has been launched by setup. Four separate worktrees permit concurrent module work; final cross-task acceptance is serial.

| Chat | Task | Branch | Server / Vite |
|---|---|---|---|
| A | T025 Authoritative sabotage and protection | `task/T025-sabotage` | 2625 / 5225 |
| B | T026 Transport interaction presentation | `task/T026-transport-feedback` | 2626 / 5226 |
| C | T027 City prop kit and obstacle presentation | `task/T027-city-props` | 2627 / 5227 |
| D | T028 Reconnect, forfeit and room cleanup | `task/T028-reconnect` | 2628 / 5228 |

Read BATCH_6_PLAN.json for exact pregranted paths, BATCH_6_INTERFACES.md for the reconnect/sabotage/actor seams and BATCH_6_SETUP.md for launchers. No overlapping scopes. D owns canonical main coordination and root scripts; no implicit ownership of worker code. Contract/version/world changes remain reserved pending exact reviewed grants.

Routine project messages/replies are authorized by user-pasted prompts. Register actual task identities; fallback mailboxes are single-writer. Exact pregrants need no repeat approval. Files do not wake chats. D can record routine scope-preserving approvals without user relays; tool-level permissions, costs, destructive actions and Git writes remain separate.

Every browser/check-smoke gate uses the shared live-process lock at .worktrees/coordination/batch6/run-browser.sh, sharing browser.lock with older batches. No future reservation. Busy exit75 means independent work then retry. Do not kill other tasks' processes. Separate interactive dev ports do not remove fixed acceptance-port collisions.

Workers leave code uncommitted and report in_review. Root's completed integration/setup permission does not authorize worker commits or automatic merges. User pushes GitHub. Preserve older worktrees, branches, handoffs and failed evidence.
